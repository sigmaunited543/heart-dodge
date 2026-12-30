"""Heart Dodge 5.0 cooperative WebSocket server (Python 3.10+).
Run: python server.py --host 0.0.0.0 --port 8080
This prototype is authoritative for shared monster combat, not the local inventory.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import math
import random
import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from aiohttp import web, WSMsgType

ROOT = Path(__file__).resolve().parent
DATA = json.loads((ROOT / "server_data.json").read_text(encoding="utf-8"))
CLASSES, RARITIES, WEAPONS, TYPES, RACES = (DATA[k] for k in ("CLASSES", "RARITIES", "WEAPONS", "WEAPON_TYPES", "RACES"))
WIDTH, HEIGHT, STRIDE, RADIUS = (DATA[k] for k in ("MAIN_W", "ZH", "STRIDE", "COAST_R"))
DOCKS, ISLANDS, ZONES, SPAWN, BOUNDS = (DATA[k] for k in ("DOCKS", "ISLANDS", "ZONES", "SPAWN", "WORLD_BOUNDS"))
ROOM_NAMES = {"dawn": "Рассвет", "twilight": "Сумерки"}
MAX_PLAYERS = 32
TICK = 0.05


def clamp(n, low, high):
    return min(high, max(low, n))


def number(value, default=0.0):
    return float(value) if type(value) in (float, int) and math.isfinite(value) else default


def integer(value, low, high, default=0):
    return int(clamp(number(value, default), low, high))


def distance(a, b):
    return math.hypot(a["x"] - b["x"], a["y"] - b["y"])


def angle_to(a, b):
    return math.atan2(b["y"] - a["y"], b["x"] - a["x"])


def angle_diff(a, b):
    return math.atan2(math.sin(a - b), math.cos(a - b))


def mainland(x, y):
    if not (0 <= x <= WIDTH and 0 <= y <= HEIGHT):
        return False
    return math.hypot(x-clamp(x, RADIUS, WIDTH-RADIUS), y-clamp(y, RADIUS, HEIGHT-RADIUS)) <= RADIUS


def island_at(x, y):
    return next((i for i in ISLANDS if ((x-i["x"])/i["rx"])**2+((y-i["y"])/i["ry"])**2 <= 1), None)


def surface(x, y):
    if mainland(x, y):
        return "mainland"
    island = island_at(x, y)
    return island["id"] if island else "sea"


def zone_at(x, y):
    if mainland(x, y):
        return int(clamp(x//STRIDE, 0, 3))
    island = island_at(x, y)
    return island["zone"] if island else -1


def land(x, y):
    return surface(x, y) != "sea"


def safe(x, y):
    z = zone_at(x, y)
    return mainland(x, y) and (math.hypot(x-(z*STRIDE+400), y-600)<280 or any(math.hypot(x-d["x"], y-d["y"])<155 for d in DOCKS))


def walkable(x, y, sailing=False):
    if sailing:
        return BOUNDS["left"]+30 < x < BOUNDS["right"]-30 and BOUNDS["top"]+30 < y < BOUNDS["bottom"]-30 and all(not land(a,b) for a,b in ((x-18,y),(x+18,y),(x,y-18),(x,y+18)))
    if not all(land(a,b) for a,b in ((x-12,y),(x+12,y),(x,y-12),(x,y+12))):
        return False
    return not any(z*STRIDE+288 < x < z*STRIDE+512 and 343 < y < 512 for z in range(4))


def move(e, angle, speed, dt):
    dx,dy=math.cos(angle)*speed*dt,math.sin(angle)*speed*dt
    if walkable(e["x"]+dx,e["y"]): e["x"]+=dx
    if walkable(e["x"],e["y"]+dy): e["y"]+=dy


def segment_hit(x,y,nx,ny,e,radius):
    dx,dy=nx-x,ny-y
    den=dx*dx+dy*dy
    t=clamp(((e["x"]-x)*dx+(e["y"]-y)*dy)/den,0,1) if den else 0
    return t if math.hypot(x+dx*t-e["x"],y+dy*t-e["y"]) <= radius else None


@dataclass
class Player:
    ws: web.WebSocketResponse
    id: str
    name: str
    profile: dict
    last_state: float = field(default_factory=time.monotonic)
    last_attack: float = 0
    last_chat: float = 0
    last_hurt: float = 0
    skill_times: list = field(default_factory=lambda: [0]*5)
    queue: list = field(default_factory=list)
    next_spawn: float = 0


def parse_village(v):
    if not isinstance(v,dict):return None
    x,y=number(v.get("x"),-9999),number(v.get("y"),-9999)
    if not mainland(x,y) or safe(x,y):return None
    lvl=integer(v.get("level"),1,5,1)
    raw=v.get("buildings",{})
    raw=raw if isinstance(raw,dict) else {}
    buildings={k:integer(raw.get(k),0,lvl) for k in ("houses","well","farm","workshop","tavern","barracks")}
    name="".join(c for c in str(v.get("name","Альянс")) if c.isprintable())[:28]
    return {"name":name or "Альянс","x":x,"y":y,"level":lvl,"pop":integer(v.get("pop"),1,29,3),"army":integer(v.get("army"),0,14),"buildings":buildings}


def parse_profile(raw, old=None, transition=False, elapsed=.1):
    raw = raw if isinstance(raw,dict) else {}
    old = old or {}
    race=raw.get("race",old.get("race","human"))
    if not isinstance(race,str) or race not in RACES: race="human"
    lv=integer(raw.get("level"),1,100,old.get("level",1))
    w=integer(raw.get("weapon"),0,len(WEAPONS)-1,old.get("weapon",0))
    if WEAPONS[w]["level"]>lv: w=0
    ship=integer(raw.get("ship"),0,3,old.get("ship",0))
    sailing=bool(raw.get("sailing")) and ship>0
    x,y=number(raw.get("x"),old.get("x",400)),number(raw.get("y"),old.get("y",600))
    if old and not transition:
        # Basic movement sanity only; this project intentionally uses local character saves.
        speed=DATA["SHIPS"][ship]["speed"] if sailing else RACES[race]["speed"]
        budget=speed*min(1.0,max(.05,elapsed))+48
        if math.hypot(x-old["x"],y-old["y"])>budget or sailing!=old.get("sailing",False):
            x,y,sailing=old["x"],old["y"],old.get("sailing",False)
    if not walkable(x,y,sailing):
        if old: x,y,sailing=old["x"],old["y"],old.get("sailing",False)
        else: x,y,sailing=400,600,False
    kills=raw.get("kills",[])
    relics=raw.get("relics",[])
    return dict(x=x,y=y,race=race,level=lv,weapon=w,armor=integer(raw.get("armor"),0,6),
                face=1 if number(raw.get("face"),1)>=0 else -1,angle=number(raw.get("angle")),phase=number(raw.get("phase"))%10000,
                ship=ship,sailing=sailing,inside=bool(raw.get("inside")),blocking=bool(raw.get("blocking")),
                guard=bool(raw.get("guard")),rage=bool(raw.get("rage")),village=parse_village(raw.get("village")),
                kills=[integer(kills[i],0,100000) if isinstance(kills,list) and i<len(kills) else 0 for i in range(4)],
                relics=[k for k in relics[:3] if type(k) is int and k in (1,2,3)] if isinstance(relics,list) else [])


class Room:
    def __init__(self,id):
        self.id=id
        self.players: dict[str,Player]={}
        self.enemies: dict[str,dict]={}
        self.shots: list[dict]=[]
        self.clock=0.38
        self.world_time=0.
        self.seq=0

    def active(self):
        return [v for v in self.players.values() if not v.profile["inside"] and not v.profile["sailing"] and not safe(v.profile["x"],v.profile["y"])]

    def new_enemy(self,x,y,cls,r,lv,guardian=False):
        self.seq+=1
        rd=RARITIES[r]
        hp=round(rd["hp"]*(1+(lv-1)*.025))
        e=dict(id=f"{self.id}-{self.seq}",x=x,y=y,homeX=x,homeY=y,zone=zone_at(x,y),
               island=(island_at(x,y) or {}).get("id"),cls=cls,r=r,lv=lv,max=hp,hp=hp,
               dmg=round((rd["damage"]+(lv-1)*.27)*(1.12 if guardian else 1)),radius=24 if cls=="boss" else 17,
               face=1,wind=0.,cd=.7,spawn=.7,stun=0.,guard=0.,guardian=guardian,angle=0.,tx=x,ty=y,
               aggro=False,returning=False,phase=0.,anim=0.,flash=0.,idle=random.random()*6,alert=0.,target=None,contributors=set())
        self.enemies[e["id"]]=e
        return e

    def guardian_ready(self,p,z):
        return z>0 and z not in p["relics"] and p["level"]>=ZONES[z]["min"] and p["kills"][z]>=5 and (z<3 or all(k in p["relics"] for k in (1,2)))

    def spawn(self,player,guardian=False):
        p=player.profile
        z=zone_at(p["x"],p["y"])
        if z<0:return False
        for _ in range(32):
            a=random.random()*math.tau;d=random.uniform(SPAWN["near"],SPAWN["far"])
            x,y=p["x"]+math.cos(a)*d,p["y"]+math.sin(a)*d
            if surface(x,y)!=surface(p["x"],p["y"]) or not walkable(x,y) or safe(x,y) or any(math.hypot(x-e["x"],y-e["y"])<75 for e in self.enemies.values()):continue
            localz=zone_at(x,y)
            if guardian and localz!=z:continue
            island=island_at(x,y)
            pool=[["slime","raider","wolf"],["wolf","archer","raider","wraith"],["guard","archer","mage","raider"],["mage","wraith","guard","wolf"]][localz]
            cls=random.choice(["pirate","pirate","pirateArcher"] if island else pool)
            rarity=0
            roll=random.random();boost=localz*.04+(0.05 if self.clock<.21 or self.clock>.79 else 0)
            if roll<.004+boost*.18 and localz>=2:rarity=4
            elif roll<.025+boost*.4 and localz>=1:rarity=3
            elif roll<.105+boost*.8:rarity=2
            elif roll<.33+boost:rarity=1
            if localz==0 and p["level"]<3:rarity=0
            elif localz==0 and p["level"]<5:rarity=min(rarity,1)
            if guardian:cls,rarity=({1:("guard",2),2:("mage",3),3:("boss",4)}[z])
            lv=int(clamp(max(ZONES[localz]["min"],p["level"]+random.randint(-2,2)),1,100))
            self.new_enemy(x,y,cls,rarity,lv,guardian)
            return True
        return False

    def hit(self,e,player,damage,bypass=False,stun=0):
        if e["hp"]<=0 or e["spawn"]>0:return
        e["contributors"].add(player.id)
        e["hp"]-=max(1,round(damage*(.35 if not bypass and e["guard"]>0 else 1)))
        e["aggro"]=True;e["returning"]=False;e["target"]=player.id;e["stun"]=max(e["stun"],stun);e["flash"]=.2
        if e["hp"]<=0:
            # Award each nearby contributor once, never a free payout to all players in the room.
            for pid in e["contributors"]:
                other=self.players.get(pid)
                if not other or distance(other.profile,e)>950 or other.profile["inside"] or other.profile["sailing"]:continue
                eligible=e["guardian"] and self.guardian_ready(other.profile,e["zone"])
                packet={k:e[k] for k in ("x","y","zone","island","r","lv","cls")}
                packet["guardian"]=eligible
                other.queue.append({"type":"reward","enemy":packet})
            self.enemies.pop(e["id"],None)

    def damage_player(self,player,damage):
        now=time.monotonic()
        if now-player.last_hurt<.48:return
        player.last_hurt=now
        player.queue.append({"type":"hurt","damage":max(1,round(damage))})

    def shoot(self,source,angle,speed,radius,damage,kind,color,range_,owner):
        self.shots.append(dict(x=source["x"]+math.cos(angle)*12,y=source["y"]+math.sin(angle)*12,
                               vx=math.cos(angle)*speed,vy=math.sin(angle)*speed,radius=radius,dmg=damage,
                               kind=kind,color=color,life=range_/speed,owner=owner))

    def attack(self,player,angle):
        p=player.profile
        if p["inside"] or p["sailing"]:return
        w=WEAPONS[p["weapon"]];typ=TYPES[w["type"]];now=time.monotonic()
        if now-player.last_attack<typ["cd"]*.92:return
        player.last_attack=now
        p["angle"]=angle
        damage=round((w["dmg"]+(p["level"]-1)*1.75)*RACES[p["race"]]["damage"]*(1.5 if p["rage"] else 1))
        if "speed" in typ:
            self.shoot(p,angle,typ["speed"],8 if typ["mode"]=="orb" else 4,damage,typ["mode"],w["color"],max(1,w["range"]-12),player.id)
        else:
            for e in list(self.enemies.values()):
                d=distance(p,e)
                if surface(p["x"],p["y"])!=surface(e["x"],e["y"]):continue
                if d<=w["range"]+e["radius"] and abs(angle_diff(angle_to(p,e),angle))<=typ["arc"]+math.asin(min(.9,e["radius"]/max(1,d))):
                    self.hit(e,player,damage,stun=.55 if typ["mode"]=="slam" else 0)

    def skill(self,player,index):
        p=player.profile
        if p["inside"] or p["sailing"] or not 0<=index<5 or p["level"]<DATA["LEVELS"][index]:return
        sk=RACES[p["race"]]["skills"][index]
        now=time.monotonic()
        if now-player.skill_times[index]<sk[3]*.95:return
        player.skill_times[index]=now
        kind,mult=sk[2],sk[4]
        if kind in ("heal","guard","rage"):return
        w=WEAPONS[p["weapon"]];damage=(w["dmg"]+(p["level"]-1)*1.75)*RACES[p["race"]]["damage"]*mult
        radius={"bolt":320,"dash":100,"nova":210,"snare":145,"cleave":105}.get(kind,100)
        targets=[e for e in self.enemies.values() if e["hp"]>0 and e["spawn"]<=0 and distance(e,p)<radius and surface(e["x"],e["y"])==surface(p["x"],p["y"])]
        targets.sort(key=lambda e:distance(e,p))
        for e in targets[:1] if kind=="bolt" else targets:self.hit(e,player,damage,True,3 if kind=="snare" else 0)

    def tick_enemy(self,e,active,dt):
        for k in ("spawn","cd","guard","alert","anim","flash"):e[k]=max(0,e[k]-dt)
        if e["spawn"]>0:return
        c=CLASSES[e["cls"]];home=math.hypot(e["x"]-e["homeX"],e["y"]-e["homeY"])
        candidates=[p for p in active if surface(p.profile["x"],p.profile["y"])==surface(e["homeX"],e["homeY"])]
        target=self.players.get(e["target"])
        if target not in candidates or (target and distance(e,target.profile)>SPAWN["leash"]+80):target=None
        if e["aggro"] and (not target or home>SPAWN["leash"]):
            e.update(aggro=False,returning=True,wind=0.,guard=0.,target=None)
        if not e["aggro"]:
            if e["returning"]:
                if home>9:
                    move(e,math.atan2(e["homeY"]-e["y"],e["homeX"]-e["x"]),c["speed"]*.86,dt);return
                e["returning"]=False
            target=min(candidates,key=lambda p:distance(e,p.profile),default=None)
            if not target or distance(e,target.profile)>SPAWN["aggro"][c["kind"]]:return
            e.update(aggro=True,target=target.id,alert=.75,cd=max(e["cd"],.35))
        if not target:return
        p=target.profile;d=distance(e,p);a=angle_to(e,p);e["face"]=1 if math.cos(a)>=0 else -1
        if e["stun"]>0:e["stun"]=max(0,e["stun"]-dt);return
        if e["wind"]>0:
            e["wind"]-=dt
            if e["wind"]<=0:
                e["wind"]=0;e["anim"]=.36;a=e["angle"];kind=c["kind"]
                if kind=="leap":
                    for _ in range(10):
                        nx,ny=e["x"]+math.cos(a)*10,e["y"]+math.sin(a)*10
                        if safe(nx,ny):break
                        move(e,a,100,0.1)
                    if distance(e,p)<39:self.damage_player(target,e["dmg"])
                elif kind in ("melee","guard"):
                    for other in active:
                        if distance(e,other.profile)<c["range"]+20 and abs(angle_diff(angle_to(e,other.profile),a))<1.05:self.damage_player(other,e["dmg"])
                    if kind=="guard":e["guard"]=.9
                elif kind=="ranged":self.shoot(e,a,270,4,e["dmg"],"arrow","#ebc48b",729,"enemy")
                elif kind=="magic":
                    for k in (-1,0,1):self.shoot(e,a+k*.27,170,7,e["dmg"],"orb","#d6a5e8",459,"enemy")
                elif e.get("pattern")=="radial":
                    for k in range(12):self.shoot(e,a+k*math.tau/12,190,7,e["dmg"],"orb","#f098bf",513,"enemy")
                else:
                    for other in active:
                        if math.hypot(other.profile["x"]-e["tx"],other.profile["y"]-e["ty"])<76:self.damage_player(other,e["dmg"])
                e["cd"]=2.4 if kind=="magic" else 1.5
            return
        speed=c["speed"]*(1+min(.2,e["lv"]*.002))
        if d>c["range"]*.87:
            if not safe(e["x"]+math.cos(a)*speed*dt,e["y"]+math.sin(a)*speed*dt):move(e,a,speed,dt)
        elif c["kind"] in ("magic","ranged") and d<95:move(e,a+math.pi,speed*.55,dt)
        if d<c["range"] and e["cd"]<=0:
            e.update(wind=1.05 if c["kind"]=="boss" else .85 if c["kind"]=="magic" else .58,angle=a,tx=p["x"],ty=p["y"])
            if c["kind"]=="boss":e["pattern"]=random.choice(("radial","area"))

    def tick_shots(self,active,dt):
        alive=[]
        for q in self.shots:
            step=min(dt,q["life"])
            if step<=0:continue
            x,y=q["x"],q["y"];nx,ny=x+q["vx"]*step,y+q["vy"]*step
            if not land(nx,ny) or (q["owner"]=="enemy" and safe(nx,ny)):continue
            if q["owner"]=="enemy":
                hits=[(t,p) for p in active if (t:=segment_hit(x,y,nx,ny,p.profile,q["radius"]+13)) is not None]
                if hits:self.damage_player(min(hits,key=lambda h:h[0])[1],q["dmg"]);continue
            else:
                source=self.players.get(q["owner"])
                if not source:continue
                hits=[(t,e) for e in self.enemies.values() if e["hp"]>0 and e["spawn"]<=0 and (t:=segment_hit(x,y,nx,ny,e,q["radius"]+e["radius"])) is not None]
                if hits:
                    target=min(hits,key=lambda h:h[0])[1]
                    if q["kind"]=="orb":
                        for e in list(self.enemies.values()):
                            if distance(e,target)<49:self.hit(e,source,q["dmg"])
                    else:self.hit(target,source,q["dmg"])
                    continue
            q.update(x=nx,y=ny,life=q["life"]-step)
            if q["life"]>0:alive.append(q)
        self.shots=alive[-300:]

    def tick(self,dt):
        self.clock=(self.clock+dt/180)%1
        self.world_time+=dt
        active=self.active()
        self.enemies={k:e for k,e in self.enemies.items() if any(distance(e,p.profile)<SPAWN["despawn"]+100 for p in active)}
        now=time.monotonic()
        for player in active:
            if player.next_spawn>now or len(self.enemies)>=120:continue
            p=player.profile;z=zone_at(p["x"],p["y"]);local=[e for e in self.enemies.values() if distance(e,p)<650]
            cap=SPAWN["night"] if self.clock<.21 or self.clock>.79 else SPAWN["day"]
            if mainland(p["x"],p["y"]) and self.guardian_ready(p,z) and not any(e["guardian"] and e["zone"]==z for e in local):self.spawn(player,True)
            for _ in range(min(SPAWN["burst"],max(0,cap-sum(not e["guardian"] for e in local)))):
                if len(self.enemies)<120:self.spawn(player)
            player.next_spawn=now+SPAWN["interval"]
        for e in list(self.enemies.values()):self.tick_enemy(e,active,dt)
        self.tick_shots(active,dt)

    def snapshot(self,p):
        prof=p.profile
        def public(e):return {k:v for k,v in e.items() if k not in ("contributors","target")}
        def other(r):
            d={"id":r.id,"name":r.name,**{k:v for k,v in r.profile.items() if k not in ("kills","relics","village")}}
            w=WEAPONS[r.profile["weapon"]];typ=TYPES[w["type"]];life=typ["duration"]-(time.monotonic()-r.last_attack)
            if life>0:d["attack"]={"type":w["type"],"angle":r.profile["angle"],"life":life,"max":typ["duration"]}
            return d
        return {"type":"snapshot","count":len(self.players),"time":self.clock,"season":int(self.world_time//360)%4,
                "players":[other(r) for r in self.players.values() if r.id!=p.id and distance(prof,r.profile)<1700],
                "villages":[r.profile["village"] for r in self.players.values() if r.id!=p.id and r.profile.get("village") and distance(prof,r.profile["village"])<1200],
                "enemies":[public(e) for e in self.enemies.values() if distance(e,prof)<1100],
                "shots":[q for q in self.shots if distance(q,prof)<1100]}


ROOMS_KEY=web.AppKey("rooms",dict)
TASK_KEY=web.AppKey("simulation",asyncio.Task)

async def simulation(app):
    frame=0
    while True:
        t=time.monotonic()
        sends=[]
        for room in app[ROOMS_KEY].values():
            room.tick(TICK)
            for p in list(room.players.values()):
                packets=p.queue[:32];p.queue.clear()
                if frame%2==0:packets.append(room.snapshot(p))
                if packets:sends.append(send_packets(p,packets))
        if sends:await asyncio.gather(*sends,return_exceptions=True)
        frame+=1
        await asyncio.sleep(max(0,TICK-(time.monotonic()-t)))


async def send_packets(p,packets):
    try:
        for packet in packets:
            if not p.ws.closed:await asyncio.wait_for(p.ws.send_json(packet),.35)
    except (asyncio.TimeoutError,ConnectionError,RuntimeError):
        await p.ws.close()


async def websocket(request):
    ws=web.WebSocketResponse(heartbeat=25,max_msg_size=32768,autoping=True)
    await ws.prepare(request)
    player=None;room=None
    try:
        first=await asyncio.wait_for(ws.receive(),8)
        if first.type!=WSMsgType.TEXT:return ws
        try:data=json.loads(first.data)
        except (ValueError,TypeError):return ws
        if not isinstance(data,dict) or data.get("type")!="join" or data.get("version")!=5 or data.get("room") not in ROOM_NAMES:
            await ws.send_json({"type":"error","message":"Нужна версия игры 5.0 и существующая комната."});return ws
        room=request.app[ROOMS_KEY][data["room"]]
        if len(room.players)>=MAX_PLAYERS:
            await ws.send_json({"type":"error","message":"Комната заполнена."});return ws
        name="".join(c for c in str(data.get("name","Странник")) if c.isprintable()).strip()[:24] or "Странник"
        player=Player(ws,uuid.uuid4().hex[:12],name,parse_profile(data.get("profile")))
        room.players[player.id]=player
        await ws.send_json({"type":"welcome","id":player.id,"room":room.id})
        messages=0;window=time.monotonic()
        async for message in ws:
            if message.type!=WSMsgType.TEXT:
                if message.type in (WSMsgType.CLOSE,WSMsgType.ERROR):break
                continue
            now=time.monotonic()
            if now-window>=1:window=now;messages=0
            messages+=1
            if messages>45:continue
            try:
                d=json.loads(message.data)
                if not isinstance(d,dict):continue
                kind=d.get("type")
                if kind in ("state","attack","skill"):
                    raw=d.get("profile")
                    transition=kind=="state" and d.get("transition") is True
                    idx=integer(d.get("index"),-1,4,-1)
                    if kind=="skill" and isinstance(raw,dict) and idx>=0 and RACES[player.profile["race"]]["skills"][idx][2]=="dash":
                        transition=math.hypot(number(raw.get("x"))-player.profile["x"],number(raw.get("y"))-player.profile["y"])<=160
                    player.profile=parse_profile(raw,player.profile,transition,now-player.last_state)
                    player.last_state=now
                if kind=="attack":room.attack(player,number(d.get("angle")))
                elif kind=="skill":room.skill(player,integer(d.get("index"),-1,4,-1))
                elif kind=="chat" and now-player.last_chat>=1:
                    text="".join(c for c in str(d.get("text","")) if c.isprintable()).strip()[:160]
                    if text:
                        player.last_chat=now
                        for q in room.players.values():q.queue.append({"type":"chat","name":player.name,"text":text})
            except (ValueError,TypeError,KeyError,OverflowError):continue
    except (asyncio.TimeoutError,ConnectionError):pass
    finally:
        if room and player:room.players.pop(player.id,None)
        await ws.close()
    return ws


async def status(request):
    return web.json_response({"version":5,"rooms":[{"id":r.id,"name":ROOM_NAMES[r.id],"players":len(r.players),"capacity":MAX_PLAYERS} for r in request.app[ROOMS_KEY].values()]},headers={"Access-Control-Allow-Origin":"*"})


async def index(request):
    return web.FileResponse(ROOT/"index.html")


async def webapp_index(request):
    return web.FileResponse(ROOT/"webapp"/"index.html")


async def startup(app):app[TASK_KEY]=asyncio.create_task(simulation(app))
async def shutdown(app):
    app[TASK_KEY].cancel()
    await asyncio.gather(app[TASK_KEY],return_exceptions=True)
    for r in app[ROOMS_KEY].values():
        await asyncio.gather(*(p.ws.close() for p in list(r.players.values())),return_exceptions=True)


def create_app():
    app=web.Application(client_max_size=32768)
    app[ROOMS_KEY]={k:Room(k) for k in ROOM_NAMES}
    app.router.add_get("/",index)
    app.router.add_get("/ws",websocket)
    app.router.add_get("/api/status",status)
    app.router.add_get("/webapp/",webapp_index)
    app.router.add_static("/webapp",ROOT/"webapp",show_index=False,follow_symlinks=False)
    app.on_startup.append(startup);app.on_cleanup.append(shutdown)
    return app


if __name__=="__main__":
    parser=argparse.ArgumentParser(description="Heart Dodge co-op server")
    parser.add_argument("--host",default="127.0.0.1")
    parser.add_argument("--port",default=8080,type=int)
    args=parser.parse_args()
    web.run_app(create_app(),host=args.host,port=args.port)
