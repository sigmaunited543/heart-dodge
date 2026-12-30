"""Heart Dodge 6.0 authoritative cooperative WebSocket server (Python 3.10+).
Run: python server.py --host 0.0.0.0 --port 8080
SQLite-backed authenticated progression; client sends intentions only.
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
from config import DATA,CONFIG
CLASSES, RARITIES, WEAPONS, TYPES, RACES = (DATA[k] for k in ("CLASSES", "RARITIES", "WEAPONS", "WEAPON_TYPES", "RACES"))
WIDTH, HEIGHT, STRIDE, RADIUS = (DATA[k] for k in ("MAIN_W", "ZH", "STRIDE", "COAST_R"))
DOCKS, ISLANDS, ZONES, SPAWN, BOUNDS = (DATA[k] for k in ("DOCKS", "ISLANDS", "ZONES", "SPAWN", "WORLD_BOUNDS"))
ROOM_NAMES = {"dawn": "Рассвет", "twilight": "Сумерки", "arena":"Арена 1v1"}
MAX_PLAYERS = CONFIG["max_players"]
TICK = 0.05


from server_geometry import *
from config import CONFIG, DATA
from accounts import Store, season
import progression as prog
import os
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
    dx: float = 0
    dy: float = 0
    stamina: float = 100
    guard_until: float = 0
    rage_until: float = 0
    save_clock: float = 0
    arena: bool = False
    original: dict | None = None
    block: bool = False
    tokens: float = field(default_factory=lambda: CONFIG["ws_burst"])
    token_time: float = field(default_factory=time.monotonic)



class Room:
    def __init__(self,id,store):
        self.id=id
        self.store=store
        self.arena_state="waiting"
        self.start_at=0
        self.finished_at=0
        self.players: dict[str,Player]={}
        self.enemies: dict[str,dict]={}
        self.shots: list[dict]=[]
        self.clock=0.38
        self.world_time=0.
        self.seq=0

    def persist(self,player):
        self.store.save(player.id,player.original if player.arena else player.profile)

    def move_player(self,player,dt):
        p=player.profile;now=time.monotonic()
        dx,dy=(player.dx,player.dy) if now-player.last_state<.4 else (0,0)
        if player.arena and self.arena_state!="fighting":dx=dy=0
        p["blocking"]=bool(player.block and player.stamina>0 and now-player.last_state<.4 and not p["sailing"])
        p["guard"]=now<player.guard_until;p["rage"]=now<player.rage_until
        player.stamina=clamp(player.stamina+dt*(-15 if p["blocking"] else 23),0,100)
        speed=DATA["SHIPS"][p["ship"]]["speed"] if p["sailing"] else (178 if player.arena else RACES[p["race"]]["speed"]*(1+.035*p["perks"].get("agility",0)))*(.56 if p["blocking"] else 1)
        ox,oy=p["x"],p["y"]
        if dx or dy:
            if dx:p["face"]=1 if dx>0 else -1
            if walkable(p["x"]+dx*speed*dt,p["y"],p["sailing"]):p["x"]+=dx*speed*dt
            if walkable(p["x"],p["y"]+dy*speed*dt,p["sailing"]):p["y"]+=dy*speed*dt
            if player.arena:p["x"]=clamp(p["x"],1150,1590);p["y"]=clamp(p["y"],850,1190)
            p["phase"]=(p["phase"]+math.hypot(p["x"]-ox,p["y"]-oy)*.16)%10000
            if not player.arena:p["tutorial"]=max(p["tutorial"],1)
        else:p["phase"]=0
        if player.arena:return
        z=zone_at(p["x"],p["y"])
        if z>=0:p["zone"]=z
        prog.tick_progress(p,dt)
        if p["sailing"] and any(math.hypot(p["x"]-x,p["y"]-y)<r for x,y,r in ((4400,-1150,480),(7600,5200,520),(-1500,3650,350))):
            p["shipHP"]-=dt*2.7
            if p["shipHP"]<=0:
                d=next((d for d in DOCKS if d["id"]==p["lastDock"]),DOCKS[0]);p.update(x=d["x"],y=d["y"],sailing=False,shipHP=DATA["SHIPS"][p["ship"]]["hp"]*.35);self.persist(player)
        player.save_clock+=dt
        if player.save_clock>=CONFIG["save_seconds"]:player.save_clock=0;self.persist(player)

    def prepare_arena(self,player):
        import copy
        player.original=player.profile
        player.profile=copy.deepcopy(player.original)
        player.arena=True
        player.profile.update(x=1260 if not self.players else 1480,y=1020,hp=100,level=1,weapon=0,armor=0,sailing=False,ship=0,zone=0)
        player.stamina=100

    def tick_arena(self):
        now=time.monotonic()
        if len(self.players)!=2:
            if self.arena_state!="finished":self.arena_state="waiting"
            return
        if self.arena_state=="waiting":
            self.arena_state="countdown";self.start_at=now+3
            for i,p in enumerate(self.players.values()):p.profile.update(x=1260+i*220,y=1020,hp=100);p.stamina=100
        elif self.arena_state=="countdown" and now>=self.start_at:self.arena_state="fighting"
        elif self.arena_state=="finished" and now>=self.finished_at+8:
            self.arena_state="waiting"

    def finish_arena(self,winner,loser):
        if self.arena_state!="fighting":return
        self.arena_state="finished";self.finished_at=time.monotonic()
        ranked=self.store.result(winner.id,loser.id)
        for p,msg in ((winner,"Победа / Victory"),(loser,"Поражение / Defeat")):
            p.queue.append({"type":"notice","message":msg+("" if ranked else " · unranked rematch")});p.dx=p.dy=0

    def arena_attack(self,player,angle):
        if self.arena_state!="fighting" or player.profile["blocking"] or player.stamina<6 or time.monotonic()-player.last_attack<.50:return
        other=next((r for r in self.players.values() if r is not player),None)
        if not other:return
        player.last_attack=time.monotonic();player.stamina-=6;player.profile["angle"]=angle
        if distance(player.profile,other.profile)<80 and abs(angle_diff(angle_to(player.profile,other.profile),angle))<1.25:
            dmg=14
            if other.profile["blocking"] and other.stamina>=13:other.stamina-=13;dmg=4
            other.profile["hp"]=max(0,other.profile["hp"]-dmg);other.queue.append({"type":"hurt","damage":dmg})
            if not other.profile["hp"]:self.finish_arena(player,other)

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
                gold,xp=prog.reward(other.profile,e,eligible)
                self.persist(other)
                other.queue.append({"type":"reward","enemy":packet,"gold":gold,"xp":xp})
            self.enemies.pop(e["id"],None)

    def damage_player(self,player,damage):
        now=time.monotonic()
        if now-player.last_hurt<.48:return
        player.last_hurt=now
        p=player.profile
        reduced=damage*(1-DATA["ARMORS"][p["armor"]]["def"])*(0.45 if now<player.guard_until else 1)
        reduced*=1-min(.27,p["perks"].get("fortitude",0)*.05+p["perks"].get("evasion",0)*.04)
        if p["blocking"] and player.stamina>=13:player.stamina-=13;reduced*=.2
        amt=max(1,round(reduced));p["hp"]=max(0,p["hp"]-amt)
        player.queue.append({"type":"hurt","damage":amt})
        if p["hp"]<=0:
            lost=p["gold"]//5;p["gold"]-=lost;z=max(0,p["zone"]);p.update(x=z*STRIDE+400,y=600,hp=prog.max_hp(p),sailing=False)
            player.dx=player.dy=0;player.stamina=100;player.guard_until=player.rage_until=0
            player.queue.append({"type":"notice","message":f"Возвращение к кузнице. Потеряно {lost}."})
        self.persist(player)

    def shoot(self,source,angle,speed,radius,damage,kind,color,range_,owner):
        self.shots.append(dict(x=source["x"]+math.cos(angle)*12,y=source["y"]+math.sin(angle)*12,
                               vx=math.cos(angle)*speed,vy=math.sin(angle)*speed,radius=radius,dmg=damage,
                               kind=kind,color=color,life=range_/speed,owner=owner))

    def attack(self,player,angle):
        p=player.profile
        if self.id=="arena":return self.arena_attack(player,angle)
        if p["inside"] or p["sailing"] or player.stamina<6 or p["blocking"]:return
        w=WEAPONS[p["weapon"]];typ=TYPES[w["type"]];now=time.monotonic()
        if now-player.last_attack<typ["cd"]*.92:return
        player.last_attack=now;player.stamina-=6
        p["angle"]=angle;p["tutorial"]=max(p["tutorial"],2)
        damage=round((w["dmg"]+(p["level"]-1)*1.75)*RACES[p["race"]]["damage"]*(1.5 if p["rage"] else 1)*(1+.06*p["perks"].get("might",0)+(.07*p["perks"].get("precision",0) if "speed" in typ else 0)+(.07*p["perks"].get("arcana",0) if w["type"]=="staff" else 0)))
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
        if self.id=="arena" or player.stamina<12 or p["inside"] or p["sailing"] or not 0<=index<5 or p["level"]<DATA["LEVELS"][index]:return
        sk=RACES[p["race"]]["skills"][index]
        now=time.monotonic()
        if now-player.skill_times[index]<sk[3]*(1-.06*p["perks"].get("focus",0)):return
        player.skill_times[index]=now;player.stamina-=12
        kind,mult=sk[2],sk[4]
        if kind=="heal":
            p["hp"]=min(prog.max_hp(p),p["hp"]+math.ceil(prog.max_hp(p)*mult*(1+.1*p["perks"].get("renewal",0))));self.persist(player);return
        if kind=="guard":player.guard_until=now+mult;return
        if kind=="rage":player.rage_until=now+mult;return
        if kind=="dash":
            for _ in range(12):move(p,p["angle"],90,.1)
        w=WEAPONS[p["weapon"]];damage=(w["dmg"]+(p["level"]-1)*1.75)*RACES[p["race"]]["damage"]*mult
        radius={"bolt":320,"dash":100,"nova":210,"snare":145,"cleave":105}.get(kind,100)
        targets=[e for e in self.enemies.values() if e["hp"]>0 and e["spawn"]<=0 and distance(e,p)<radius and surface(e["x"],e["y"])==surface(p["x"],p["y"])]
        targets.sort(key=lambda e:distance(e,p))
        for e in targets[:1] if kind=="bolt" else targets:self.hit(e,player,damage,True,3 if kind=="snare" else 0)

    def tick_enemy(self,e,active,dt):
        for k in ("spawn","cd","guard","alert","anim","flash"):e[k]=max(0,e[k]-dt)
        if e["spawn"]>0:return
        if e.get("islandBoss"):e["bossPhase"]=1+int(e["hp"]<e["max"]*.65)+int(e["hp"]<e["max"]*.3)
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
                    for k in range(12+4*(e.get("bossPhase",1)-1)):self.shoot(e,a+k*math.tau/(12+4*(e.get("bossPhase",1)-1)),190,7,e["dmg"],"orb","#f098bf",513,"enemy")
                elif e.get("pattern")=="line":
                    for other in active:
                        ox=other.profile["x"]-e["x"];oy=other.profile["y"]-e["y"]
                        if 0<ox*math.cos(a)+oy*math.sin(a)<310 and abs(-ox*math.sin(a)+oy*math.cos(a))<31:self.damage_player(other,e["dmg"]+4)
                else:
                    for other in active:
                        if math.hypot(other.profile["x"]-e["tx"],other.profile["y"]-e["ty"])<76:self.damage_player(other,e["dmg"])
                e["cd"]=(2.4 if kind=="magic" else 1.5)/(1+.25*(e.get("bossPhase",1)-1))
            return
        speed=c["speed"]*(1+min(.2,e["lv"]*.002))
        if d>c["range"]*.87:
            if not safe(e["x"]+math.cos(a)*speed*dt,e["y"]+math.sin(a)*speed*dt):move(e,a,speed,dt)
        elif c["kind"] in ("magic","ranged") and d<95:move(e,a+math.pi,speed*.55,dt)
        if d<c["range"] and e["cd"]<=0:
            e.update(wind=1.05 if c["kind"]=="boss" else .85 if c["kind"]=="magic" else .58,angle=a,tx=p["x"],ty=p["y"])
            if c["kind"]=="boss":e["pattern"]=("line" if e["cls"]=="frostBoss" and (e.get("bossPhase",1)==1 or random.random()<.65) else "radial" if e["cls"]=="tideBoss" and e.get("bossPhase",1)==1 else "area" if e["cls"]=="emberBoss" and e.get("bossPhase",1)==1 else random.choice(("radial","area")))

    def tick_shots(self,active,dt):
        alive=[]
        for q in self.shots:
            step=min(dt,q["life"])
            if step<=0:continue
            x,y=q["x"],q["y"];nx,ny=x+q["vx"]*step,y+q["vy"]*step
            if not walkable(nx,ny) or (q["owner"]=="enemy" and safe(nx,ny)):continue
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
        for player in self.players.values():self.move_player(player,dt)
        if self.id=="arena":
            self.tick_arena();return
        active=self.active()
        self.enemies={k:e for k,e in self.enemies.items() if any(distance(e,p.profile)<SPAWN["despawn"]+100 for p in active)}
        now=time.monotonic()
        for player in active:
            if player.next_spawn>now or len(self.enemies)>=120:continue
            p=player.profile;z=zone_at(p["x"],p["y"]);local=[e for e in self.enemies.values() if distance(e,p)<650]
            cap=SPAWN["night"] if self.clock<.21 or self.clock>.79 else SPAWN["day"]
            island=island_at(p["x"],p["y"])
            if island and p["islandKills"].get(island["id"],0)>=3 and island["id"] not in p["bosses"] and not any(e.get("islandBoss") and e["island"]==island["id"] for e in self.enemies.values()):
                cls=("tideBoss","emberBoss","frostBoss")[ISLANDS.index(island)%3]
                e=self.new_enemy(island["x"],island["y"],cls,2 if z<2 else 3,max(1,ZONES[z]["min"],p["level"]));e["islandBoss"]=True;e["bossPhase"]=1;e["max"]=e["hp"]=round(e["hp"]*1.7)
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
            d={"id":r.id,"name":r.name,**{k:r.profile[k] for k in ("x","y","race","level","weapon","armor","face","angle","phase","sailing","ship","shipSkin","inside","blocking","guard","rage")}}
            w=WEAPONS[r.profile["weapon"]];typ=TYPES[w["type"]];life=typ["duration"]-(time.monotonic()-r.last_attack)
            if life>0:d["attack"]={"type":w["type"],"angle":r.profile["angle"],"life":life,"max":typ["duration"]}
            return d
        return {"type":"snapshot","self":prof,"stamina":p.stamina,"maxHP":100 if p.arena else prog.max_hp(prof),"arena":self.arena_state if p.arena else None,"rating":self.store.rating(p.id) if p.arena else None,"count":len(self.players),"time":self.clock,"season":int(self.world_time//360)%4,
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


STORE_KEY=web.AppKey("store",Store)
IPS_KEY=web.AppKey("ips",dict)
AUTH_KEY=web.AppKey("auths",dict)

async def websocket(request):
    ip=request.remote or "unknown";ips=request.app[IPS_KEY]
    if ips.get(ip,0)>=CONFIG["max_ip"]:return web.Response(status=429,text="Connection limit")
    now=time.monotonic();auths=request.app[AUTH_KEY]
    if len(auths)>4096:
        for k in list(auths):
            if now-auths[k][0]>60:del auths[k]
        if len(auths)>4096:return web.Response(status=429)
    when,n=auths.get(ip,(now,0))
    if now-when>60:when,n=now,0
    if n>=30:return web.Response(status=429,text="Login limit")
    auths[ip]=(when,n+1);ips[ip]=ips.get(ip,0)+1
    ws=web.WebSocketResponse(timeout=1,heartbeat=25,max_msg_size=8192,autoping=True)
    player=None;room=None;limited=False;store=request.app[STORE_KEY]
    try:
        await ws.prepare(request)
        first=await asyncio.wait_for(ws.receive(),8)
        if first.type!=WSMsgType.TEXT:return ws
        data=json.loads(first.data)
        if not isinstance(data,dict) or data.get("type")!="join" or data.get("version")!=6 or data.get("room") not in ROOM_NAMES:
            await ws.send_json({"type":"error","message":"Нужна версия 6.0 и существующая комната."});return ws
        room=request.app[ROOMS_KEY][data["room"]]
        if len(room.players)>=(2 if room.id=="arena" else MAX_PLAYERS):
            await ws.send_json({"type":"error","message":"Комната заполнена."});return ws
        try:ident,name,profile,token=store.login(data)
        except (ValueError,TypeError,KeyError,OverflowError):
            await ws.send_json({"type":"error","message":"Ошибка авторизации. Проверь токен или заново открой Telegram."});return ws
        if any(ident in r.players for r in request.app[ROOMS_KEY].values()):
            await ws.send_json({"type":"error","message":"Аккаунт уже подключён."});return ws
        profile.update(face=1,angle=0,phase=0,inside=False,blocking=False,guard=False,rage=False)
        prog.tasks(profile)
        player=Player(ws,ident,name,profile)
        if room.id=="arena":room.prepare_arena(player)
        room.players[ident]=player
        await ws.send_json({"type":"welcome","id":ident,"room":room.id,"profile":player.profile,"token":token,"maxHP":100 if player.arena else prog.max_hp(profile),"config":{"blueprintGold":CONFIG["blueprint_gold"],"treasuryLimit":CONFIG["treasury_daily_limit"]}})
        async for message in ws:
            if message.type!=WSMsgType.TEXT:
                if message.type in (WSMsgType.CLOSE,WSMsgType.ERROR):break
                continue
            now=time.monotonic()
            player.tokens=min(CONFIG["ws_burst"],player.tokens+(now-player.token_time)*CONFIG["ws_rate"]);player.token_time=now
            if player.tokens<1:
                limited=True;break
            player.tokens-=1
            try:
                d=json.loads(message.data)
                if not isinstance(d,dict):continue
                kind=d.get("type")
                if kind=="input":
                    dx=number(d.get("dx"));dy=number(d.get("dy"));length=max(1,math.hypot(dx,dy))
                    player.dx=dx/length;player.dy=dy/length;player.block=d.get("block") is True
                    player.last_state=now;player.profile["angle"]=number(d.get("angle"))%math.tau
                elif kind=="attack":room.attack(player,number(d.get("angle"))%math.tau)
                elif kind=="skill":room.skill(player,integer(d.get("index"),-1,4,-1))
                elif kind=="action":
                    req=d.get("req");op=d.get("op")
                    try:
                        if op=="social":
                            player.queue.append({"type":"social","req":req,"offers":store.market(room.id),"treasury":store.treasury(room.id),"leaderboard":store.leaderboard(),"rating":store.rating(ident)});continue
                        if player.arena:raise ValueError("Действия недоступны на арене")
                        if op in ("offer","accept","cancel","deposit","withdraw"):
                            online={k:v for r in request.app[ROOMS_KEY].values() for k,v in r.players.items()}
                            store.economic(room.id,ident,name,player.profile,d,online)
                            player.queue.append({"type":"social","offers":store.market(room.id),"treasury":store.treasury(room.id),"leaderboard":store.leaderboard(),"rating":store.rating(ident)})
                        else:prog.act(room,player,d)
                        room.persist(player)
                        player.queue.append({"type":"action_result","ok":True,"req":req,"profile":player.profile,"maxHP":prog.max_hp(player.profile)})
                    except (ValueError,TypeError,KeyError,OverflowError) as e:
                        player.queue.append({"type":"action_result","ok":False,"req":req,"message":str(e)[:120]})
                elif kind=="chat" and now-player.last_chat>=1:
                    line="".join(c for c in str(d.get("text","")) if c.isprintable()).strip()[:160]
                    if line:
                        player.last_chat=now
                        for q in room.players.values():q.queue.append({"type":"chat","name":player.name,"text":line})
            except (ValueError,TypeError,KeyError,OverflowError):continue
    except (asyncio.TimeoutError,ConnectionError,ValueError,TypeError):pass
    finally:
        if room and player:
            if player.arena and room.arena_state=="fighting":
                other=next((r for r in room.players.values() if r is not player),None)
                if other:room.finish_arena(other,player)
            room.persist(player);room.players.pop(player.id,None)
            if player.arena:room.arena_state="waiting"
        ips[ip]-=1
        if ips[ip]<=0:ips.pop(ip,None)
        await ws.close(code=1008 if limited else 1000,message=b"Rate limit" if limited else b"")
    return ws

async def status(request):
    return web.json_response({"version":6,"season":season(),"rooms":[{"id":r.id,"name":ROOM_NAMES[r.id],"players":len(r.players),"capacity":2 if r.id=="arena" else MAX_PLAYERS} for r in request.app[ROOMS_KEY].values()]},headers={"Access-Control-Allow-Origin":"*"})

async def leaderboard(request):
    return web.json_response({"season":season(),"players":request.app[STORE_KEY].leaderboard()})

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


def create_app(db_path=None):
    app=web.Application(client_max_size=32768)
    app[STORE_KEY]=Store(db_path or os.getenv("HEART_DB",str(ROOT/"heart.sqlite3")))
    app[IPS_KEY]={};app[AUTH_KEY]={}
    app[ROOMS_KEY]={k:Room(k,app[STORE_KEY]) for k in ROOM_NAMES}
    app.router.add_get("/",index)
    app.router.add_get("/ws",websocket)
    app.router.add_get("/api/status",status)
    app.router.add_get("/api/leaderboard",leaderboard)
    app.router.add_get("/webapp/",webapp_index)
    app.router.add_static("/webapp",ROOT/"webapp",show_index=False,follow_symlinks=False)
    app.on_startup.append(startup);app.on_shutdown.append(shutdown)
    async def close_store(app):app[STORE_KEY].db.close()
    app.on_cleanup.append(close_store)
    return app


if __name__=="__main__":
    parser=argparse.ArgumentParser(description="Heart Dodge co-op server")
    parser.add_argument("--host",default="127.0.0.1")
    parser.add_argument("--port",default=8080,type=int)
    args=parser.parse_args()
    web.run_app(create_app(),host=args.host,port=args.port)
