"""Server-owned RPG progression. Actions take intent, never a client profile."""
from datetime import datetime,timezone
import math
from config import DATA,CONFIG
from accounts import grant,pay,count
RACES=DATA["RACES"]; ITEMS=DATA["ITEMS"]
RESOURCES={d["id"]:d for d in DATA["RESOURCES"]}
PERKS={"warrior":("might","vitality","fortitude"),"mage":("focus","arcana","renewal"),"archer":("precision","agility","evasion")}
TASKS={"daily":(3,3,2,8,45),"weekly":(20,15,10,35,180)}
def max_hp(p):return RACES[p["race"]]["hp"]+5*(p["level"]-1)+10*p["perks"].get("vitality",0)
def xp(p,n):
    if p["level"]>=100:return
    p["xp"]+=round(n*RACES[p["race"]]["xp"])
    while p["level"]<100 and p["xp"]>=need(p["level"]):
        p["xp"]-=need(p["level"]);p["level"]+=1;p["hp"]=min(max_hp(p),p["hp"]+math.ceil(max_hp(p)*.35))
    if p["level"]==100:p["xp"]=0
def need(l):return round(65*l**1.28+2*(l-1))
def tasks(p):
    now=datetime.now(timezone.utc);periods={"daily":now.date().isoformat(),"weekly":f"{now.isocalendar().year}-W{now.isocalendar().week:02d}"}
    for k,period in periods.items():
        if p[k].get("period")!=period:p[k]={"period":period,"kills":0,"harvest":0,"craft":0,"claimed":False}
def record(p,event):
    tasks(p)
    for k in TASKS:p[k][event]+=1
def achieve(p,key):
    if key not in p["achievements"]:
        p["achievements"].append(key);grant(p,{"gold":3})
def reward(p,e,guardian):
    r=DATA["RARITIES"][e["r"]];n=2*round(r["xp"]*(1+(need(e["lv"])/65-1)*.16))
    amount=max(1,round(n/(3.5 if e["r"]==0 else 1)*CONFIG["xp_multiplier"]))
    gold=max(1,round(r["gold"]/2.5*CONFIG["gold_multiplier"]))
    p["totalKills"]+=1;record(p,"kills")
    if not e["island"]:p["kills"][e["zone"]]+=1
    elif e["cls"].startswith("pirate"):p["islandKills"][e["island"]]=p["islandKills"].get(e["island"],0)+1
    drop={"cloth":2,"rope":1} if e["cls"].startswith("pirate") else {"food":1} if e["cls"]=="wolf" else {"herb":1} if e["cls"]=="slime" else {"ore":2} if e["r"]>0 else {"fiber":1}
    if e.get("islandBoss") and e["island"] not in p["bosses"]:
        p["bosses"].append(e["island"]);drop["pearl"]=2;gold+=15;amount+=80;achieve(p,"boss:"+e["island"])
    grant(p,{"gold":gold,**drop});xp(p,amount)
    if guardian and e["zone"] not in p["relics"]:p["relics"].append(e["zone"]);p["won"]=len(p["relics"])==3
    if p["totalKills"]>=1:achieve(p,"firstKill")
    return gold,amount
def village_stats(v):
    b=v["buildings"]
    return 4+b["houses"]*5,30+b["well"]*12+b["tavern"]*14+b["farm"]*4+b["houses"]*3,min(v["pop"]//2,b["barracks"]*3+max(0,v["level"]-1)),v["army"]*(5+v["level"]*3+b["barracks"]*4)
def tick_progress(p,dt):
    p["worldTime"]+=dt
    v=p["village"]
    if v and p["worldTime"]>=v["nextTick"]:
        v["nextTick"]=p["worldTime"]+30;cap,comfort,_,_=village_stats(v);b=v["buildings"]
        v["food"]=min(999,v["food"]+b["farm"]*3);need_food=max(1,math.ceil(v["pop"]/4))
        if v["food"]>=need_food:
            v["food"]-=need_food
            if v["pop"]<cap and comfort>=40:v["pop"]+=1
        elif v["pop"]>3 and v["food"]==0:v["pop"]-=1
        v["army"]=min(v["army"],village_stats(v)[2])
        for k,n in (("wood",b["workshop"]*3),("ore",b["workshop"])):
            if n:v["stock"][k]=min(99,v["stock"].get(k,0)+n)
    tasks(p)
def act(room,player,d):
    from server_geometry import distance,mainland,safe,walkable,zone_at
    p=player.profile;op=d.get("op")
    def require(ok,message="Действие недоступно"):
        if not ok:raise ValueError(message)
    def near(point,r):return distance(p,point)<=r
    def select(data,key):
        require(isinstance(key,str) and key in data,"Unknown item")
        return data[key]
    def index(data,i):
        require(type(i)==int and 0<=i<len(data),"Invalid index")
        return data[i]
    def dock():
        require(not p["sailing"]);choices=[x for x in DATA["DOCKS"] if near(x,135)]
        require(choices,"Подойди к капитану");return choices[0]
    def npc(z):require(not p["sailing"] and near({"x":z*DATA["STRIDE"]+490,"y":670},80),"Подойди к NPC")
    if op=="harvest":
        node=select(RESOURCES,d.get("id"));require(not p["sailing"] and near(node,100),"Ресурс слишком далеко")
        require(p["worldTime"]>=p["harvested"].get(node["id"],0),"Ресурс восстанавливается")
        k=node["t"];grant(p,{k:{"wood":5,"stone":4,"ore":3,"fish":3}.get(k,4)})
        p["harvested"]={k:v for k,v in p["harvested"].items() if v>p["worldTime"]};p["harvested"][node["id"]]=p["worldTime"]+90;record(p,"harvest");p["tutorial"]=max(p["tutorial"],3)
    elif op=="craft":
        require(not p["sailing"]);r=select(DATA["RECIPES"],d.get("id"));pay(p,r["cost"]);grant(p,r["out"]);record(p,"craft");p["tutorial"]=max(p["tutorial"],4)
    elif op=="mix":pay(p,{"herb":2});grant(p,{"small":1});record(p,"craft")
    elif op=="potion":
        k=d.get("id");it=select(ITEMS,k);require(it.get("hp") and p["hp"]<max_hp(p));pay(p,{k:1});p["hp"]=min(max_hp(p),p["hp"]+it["hp"])
    elif op in ("buy","equip"):
        kind=d.get("kind");require(kind in ("weapon","armor"));lst=DATA["WEAPONS" if kind=="weapon" else "ARMORS"];i=d.get("id");it=index(lst,i);owned=p[kind+"s"]
        require(p["level"]>=it["level"])
        if op=="buy":
            z=zone_at(p["x"],p["y"]);require(z>=0 and mainland(p["x"],p["y"]) and near({"x":z*DATA["STRIDE"]+400,"y":516},85),"Подойди к двери кузницы");require(i not in owned)
            pay(p,{"gold":math.ceil(it["cost"]*RACES[p["race"]]["price"])});owned.append(i)
        else:require(i in owned,"Предмет не принадлежит игроку")
        p[kind]=i
    elif op in ("talk","quest"):
        z=d.get("id");q=index(DATA["NPC_QUESTS"],z);npc(z)
        if z not in p["talked"]:
            p["talked"].append(z)
            if z==0:grant(p,{"small":1});xp(p,20)
        if op=="quest":
            require(z not in p["quests"]);pay(p,q["cost"]);grant(p,q["reward"]);xp(p,q["xp"]);p["quests"].append(z)
    elif op=="blueprint":
        dock();require(not p["blueprint"]);pay(p,{"gold":CONFIG["blueprint_gold"]});p["blueprint"]=True
    elif op=="ship_upgrade":
        dock();require(p["blueprint"] and p["ship"]<3);ship=DATA["SHIPS"][p["ship"]+1];pay(p,ship["cost"]);p["ship"]+=1;p["shipHP"]=ship["hp"];achieve(p,"firstShip")
    elif op=="repair":
        dock();require(p["ship"] and p["shipHP"]<DATA["SHIPS"][p["ship"]]["hp"]);pay(p,{"plank":3,"rope":1});p["shipHP"]=DATA["SHIPS"][p["ship"]]["hp"]
    elif op=="sell":
        dock();k=d.get("id");require(k in ("wood","stone","pearl"));pay(p,{k:1 if k=="pearl" else 6});grant(p,{"gold":18 if k=="pearl" else 5})
    elif op in ("board","land"):
        target=select({v["id"]:v for v in DATA["DOCKS"]+DATA["ISLANDS"]},d.get("id"))
        water={"x":target["waterX"],"y":target["waterY"]};shore={"x":target.get("landX",target["x"]),"y":target.get("landY",target["y"])}
        if op=="board":
            require(p["ship"] and not p["sailing"] and near(shore,125) and walkable(water["x"],water["y"],True));p.update(water,sailing=True)
        else:
            require(p["sailing"] and near(water,155) and walkable(shore["x"],shore["y"]));p.update(shore,sailing=False)
            if target in DATA["ISLANDS"] and target["id"] not in p["discovered"]:p["discovered"].append(target["id"])
        if target in DATA["DOCKS"]:p["lastDock"]=target["id"]
        player.dx=player.dy=0
    elif op=="treasure":
        i=select({v["id"]:v for v in DATA["ISLANDS"]},d.get("id"));require(not p["sailing"] and near(i,90) and i["id"] not in p["treasures"]);require(p["islandKills"].get(i["id"],0)>=3 and i["id"] in p["bosses"],"Победи трёх пиратов и босса")
        p["treasures"].append(i["id"]);grant(p,{"gold":i["gold"],"pearl":i["pearl"],"ingot":3,"food":5,"cloth":3});xp(p,25+30*i["zone"])
    elif op=="village_create":
        require(not p["village"] and not p["sailing"] and not safe(p["x"],p["y"]) and all(mainland(p["x"]+a,p["y"]+b) for a,b in ((180,0),(-180,0),(0,180),(0,-180))) and all(not near({"x":z*DATA["STRIDE"]+300,"y":355},500) for z in range(4)) and all(not near(q,450) for q in DATA["DOCKS"]),"Нельзя строить здесь")
        require(all(not q.profile.get("village") or distance(p,q.profile["village"])>300 for q in room.players.values()),"Слишком близко к деревне")
        pay(p,{"wood":12,"stone":8,"fiber":5,"gold":8});name="".join(c for c in str(d.get("name","Alliance")) if c.isprintable())[:28] or "Alliance"
        p["village"]=dict(name=name,x=p["x"],y=p["y"],level=1,pop=3,army=0,buildings={k:int(k=="houses") for k in DATA["VILLAGE_BUILDINGS"]},food=8,stock={},nextTick=p["worldTime"]+30,expedition=0);achieve(p,"village")
    elif isinstance(op,str) and op.startswith("village_"):
        v=p["village"];require(v is not None);_,_,cap,strength=village_stats(v)
        if op=="village_hall":
            n=v["level"]+1;require(n<=5);pay(p,{"plank":n*7,"stone":n*6,"ingot":n*3,"gold":n*12});v["level"]=n
        elif op=="village_build":
            k=d.get("id");b=select(DATA["VILLAGE_BUILDINGS"],k);n=v["buildings"][k]+1;require(n<=v["level"]);pay(p,{key:n*value for key,value in b["cost"].items()});v["buildings"][k]=n
        elif op=="village_feed":pay(p,{"food":5});v["food"]=min(999,v["food"]+5)
        elif op=="village_collect":grant(p,v["stock"]);v["stock"]={}
        elif op=="village_recruit":
            require(v["buildings"]["barracks"]>0 and v["army"]<cap);pay(p,{"food":2,"ingot":1,"gold":5});v["army"]+=1
        elif op=="village_expedition":
            require(v["army"]>0 and not v["expedition"]);pay(p,{"food":v["army"]});v["expedition"]=p["worldTime"]+60
        elif op=="village_return":
            require(v["expedition"] and p["worldTime"]>=v["expedition"]);grant(p,{"gold":max(3,strength//4),"ore":v["army"]*2,"wood":v["army"]*3});v["expedition"]=0
        else:raise ValueError("Unknown village action")
    elif op=="perk":
        key=d.get("id");branch=next((v for v in PERKS.values() if key in v),None);require(branch and sum(p["perks"].values())<p["level"]-1)
        n=p["perks"].get(key,0);require(n<3 and (branch.index(key)==0 or p["perks"].get(branch[branch.index(key)-1],0)>=1));p["perks"][key]=n+1
    elif op=="cosmetic":
        dock();require(p["ship"]>0);k=d.get("id");cost=select({"default":0,"azure":15,"crimson":20,"golden":30},k)
        if k!="default" and k not in p["cosmetics"]:pay(p,{"gold":cost});p["cosmetics"].append(k)
        p["shipSkin"]=k
    elif op=="claim":
        k=d.get("id");goal=select(TASKS,k);tasks(p);t=p[k]
        require(not t["claimed"] and all(t[key]>=n for key,n in zip(("kills","harvest","craft"),goal)));t["claimed"]=True;grant(p,{"gold":goal[3]});xp(p,goal[4])
    else:raise ValueError("Unknown action")
