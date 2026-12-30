"""SQLite accounts, progress, escrow, shared treasury and seasonal rating."""
import hashlib,hmac,json,os,secrets,sqlite3,time
from datetime import datetime,timezone
from urllib.parse import parse_qsl
from config import CONFIG,DATA
def digest(token):return hashlib.sha256(token.encode()).hexdigest()
def season():return datetime.now(timezone.utc).strftime("%Y-%m")
def telegram_user(init):
    token=os.getenv("HEART_BOT_TOKEN") or os.getenv("BOT_TOKEN")
    if not token or not isinstance(init,str) or len(init)>8192:raise ValueError("Telegram authorization unavailable")
    pairs=parse_qsl(init,keep_blank_values=True,strict_parsing=True)
    data=dict(pairs)
    if len(pairs)!=len(data):raise ValueError("Duplicate Telegram field")
    supplied=data.pop("hash","")
    check="\n".join(f"{k}={v}" for k,v in sorted(data.items()))
    secret=hmac.new(b"WebAppData",token.encode(),hashlib.sha256).digest()
    expected=hmac.new(secret,check.encode(),hashlib.sha256).hexdigest()
    if not hmac.compare_digest(supplied,expected):raise ValueError("Invalid Telegram signature")
    age=time.time()-int(data["auth_date"])
    if not -30<=age<=CONFIG["auth_age"]:raise ValueError("Telegram session expired; reopen Mini App")
    user=json.loads(data["user"])
    if type(user.get("id")) is not int or user["id"]<=0:raise ValueError("Invalid Telegram user")
    return "tg:"+hashlib.sha256(("heart-dodge-account:"+str(user["id"])).encode()).hexdigest()[:32]
def fresh(race):
    return dict(worldVersion=5, race=race, level=1,xp=0,hp=DATA["RACES"][race]["hp"],gold=0,weapon=0,armor=0,weapons=[0],armors=[0],bag={"small":2},x=400,y=600,zone=0,kills=[0]*4,relics=[],talked=[],time=.38,totalKills=0,won=False,worldTime=0,harvested={},blueprint=False,ship=0,shipHP=0,sailing=False,lastDock="northwest",discovered=[],treasures=[],islandKills={},quests=[],village=None,perks={},daily={},weekly={},achievements=[],bosses=[],tutorial=0,cosmetics=[],shipSkin="default")
def count(p,k):return p["gold"] if k=="gold" else p["bag"].get(k,0)
def grant(p,items):
    for k,n in items.items():
        if k=="gold":p["gold"]+=n
        else:
            p["bag"][k]=p["bag"].get(k,0)+n
            if not p["bag"][k]:p["bag"].pop(k)
def pay(p,cost):
    if any(count(p,k)<v for k,v in cost.items()):raise ValueError("Недостаточно ресурсов")
    grant(p,{k:-v for k,v in cost.items()})
def item(k,n):
    if not isinstance(k,str) or k not in {"gold",*DATA["ITEMS"]} or type(n)!=int or not 1<=n<=999:raise ValueError("Invalid item/count")
    return {k:n}
class Store:
    def __init__(self,path):
        self.db=sqlite3.connect(path)
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute("PRAGMA foreign_keys=ON")
        self.db.executescript("""CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, token TEXT UNIQUE, progress TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS offers (id TEXT PRIMARY KEY, room TEXT NOT NULL, seller TEXT NOT NULL REFERENCES accounts(id), name TEXT NOT NULL, give_item TEXT NOT NULL, give_n INTEGER NOT NULL, want_item TEXT NOT NULL, want_n INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS treasury (room TEXT PRIMARY KEY, items TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS withdrawals (room TEXT, account TEXT, day TEXT, item TEXT, n INTEGER, PRIMARY KEY(room,account,day,item));
        CREATE TABLE IF NOT EXISTS duel_pairs (day TEXT, a TEXT, b TEXT, n INTEGER, PRIMARY KEY(day,a,b));
        CREATE TABLE IF NOT EXISTS ratings (season TEXT, account TEXT REFERENCES accounts(id), rating INTEGER, wins INTEGER, losses INTEGER, PRIMARY KEY(season,account));""")
    def login(self,d):
        name="".join(c for c in str(d.get("name","Traveler")) if c.isprintable()).strip()[:24] or "Traveler"
        race=d.get("race","human")
        if not isinstance(race,str) or race not in DATA["RACES"]:race="human"
        issued=None
        if d.get("initData"):
            if d.get("token"):raise ValueError("Choose one login method")
            ident=telegram_user(d["initData"]); hashed=None
        elif d.get("token"):
            t=d["token"]
            if not isinstance(t,str) or len(t)>100:raise ValueError("Invalid token")
            row=self.db.execute("SELECT id,name,progress FROM accounts WHERE token=?",(digest(t),)).fetchone()
            if not row:raise ValueError("Unknown browser token")
            return row[0],row[1],{**fresh(json.loads(row[2])["race"]),**json.loads(row[2])},None
        else:
            ident="web:"+secrets.token_hex(16);issued=secrets.token_urlsafe(32);hashed=digest(issued)
        with self.db:
            self.db.execute("INSERT OR IGNORE INTO accounts VALUES (?,?,?,?)",(ident,name,hashed,json.dumps(fresh(race))))
        row=self.db.execute("SELECT name,progress FROM accounts WHERE id=?",(ident,)).fetchone()
        return ident,row[0],{**fresh(json.loads(row[1])["race"]),**json.loads(row[1])},issued
    def load(self,ident):
        row=self.db.execute("SELECT progress FROM accounts WHERE id=?",(ident,)).fetchone()
        if not row:raise ValueError("Unknown account")
        return json.loads(row[0])
    def write(self,ident,p):
        self.db.execute("UPDATE accounts SET progress=? WHERE id=?",(json.dumps(p,ensure_ascii=False,separators=(",",":")),ident))
    def save(self,ident,p):
        with self.db:self.write(ident,p)
    def market(self,room):
        rows=self.db.execute("SELECT id,seller,name,give_item,give_n,want_item,want_n FROM offers WHERE room=? LIMIT 100",(room,)).fetchall()
        return [dict(zip(("id","seller","name","give","giveN","want","wantN"),r)) for r in rows]
    def treasury(self,room):
        row=self.db.execute("SELECT items FROM treasury WHERE room=?",(room,)).fetchone()
        return json.loads(row[0]) if row else {}
    def economic(self,room,ident,name,p,d,online):
        op=d["op"]
        with self.db:
            if op=="offer":
                give=item(d.get("give"),d.get("giveN"));want=item(d.get("want"),d.get("wantN"))
                if list(give)==list(want):raise ValueError("Select different items")
                if self.db.execute("SELECT COUNT(*) FROM offers WHERE seller=?",(ident,)).fetchone()[0]>=5:raise ValueError("Maximum 5 offers")
                pay(p,give);self.db.execute("INSERT INTO offers VALUES(?,?,?,?,?,?,?,?)",(secrets.token_hex(10),room,ident,name,*next(iter(give.items())),*next(iter(want.items()))))
            elif op in ("accept","cancel"):
                row=self.db.execute("SELECT seller,give_item,give_n,want_item,want_n FROM offers WHERE id=? AND room=?",(d.get("id"),room)).fetchone()
                if not row:raise ValueError("Offer no longer exists")
                seller,g,gn,w,wn=row
                if op=="cancel":
                    if seller!=ident:raise ValueError("Not your offer")
                    grant(p,{g:gn})
                else:
                    if seller==ident:raise ValueError("Cannot trade with yourself")
                    if seller in online and online[seller].arena:raise ValueError("Seller is in a duel")
                    other=online[seller].profile if seller in online else self.load(seller)
                    pay(p,{w:wn});grant(p,{g:gn});grant(other,{w:wn});self.write(seller,other)
                self.db.execute("DELETE FROM offers WHERE id=?",(d.get("id"),))
            else:
                change=item(d.get("item"),d.get("n"));k,n=next(iter(change.items()));pool=self.treasury(room)
                if op=="deposit":pay(p,change);pool[k]=pool.get(k,0)+n
                elif op=="withdraw":
                    day=datetime.now(timezone.utc).date().isoformat()
                    args=(room,ident,day,k)
                    used=self.db.execute("SELECT n FROM withdrawals WHERE room=? AND account=? AND day=? AND item=?",args).fetchone()
                    used=used[0] if used else 0
                    if pool.get(k,0)<n or used+n>CONFIG["treasury_daily_limit"]:raise ValueError("Treasury balance or daily limit")
                    pool[k]-=n;grant(p,change)
                    self.db.execute("INSERT OR REPLACE INTO withdrawals VALUES(?,?,?,?,?)",(*args,used+n))
                else:raise ValueError("Unknown operation")
                self.db.execute("INSERT OR REPLACE INTO treasury VALUES (?,?)",(room,json.dumps(pool)))
            self.write(ident,p)
    def rating(self,ident):
        r=self.db.execute("SELECT rating,wins,losses FROM ratings WHERE season=? AND account=?",(season(),ident)).fetchone() or (1000,0,0)
        return dict(rating=r[0],wins=r[1],losses=r[2],season=season())
    def result(self,winner,loser):
        pair=(datetime.now(timezone.utc).date().isoformat(),*sorted((winner,loser)))
        row=self.db.execute("SELECT n FROM duel_pairs WHERE day=? AND a=? AND b=?",pair).fetchone()
        if row and row[0]>=3:return False
        a,b=self.rating(winner),self.rating(loser);delta=max(1,round(24/(1+10**max(-8,min(8,(a["rating"]-b["rating"])/400)))))
        delta=min(delta,b["rating"])
        with self.db:
            self.db.execute("INSERT OR REPLACE INTO duel_pairs VALUES(?,?,?,?)",(*pair,(row[0] if row else 0)+1))
            for ident,r,sign in ((winner,a,1),(loser,b,-1)):
                self.db.execute("INSERT OR REPLACE INTO ratings VALUES(?,?,?,?,?)",(season(),ident,r["rating"]+sign*delta,r["wins"]+(sign==1),r["losses"]+(sign==-1)))
        return True
    def leaderboard(self):
        rows=self.db.execute("SELECT a.name,r.rating,r.wins,r.losses FROM ratings r JOIN accounts a ON r.account=a.id WHERE season=? ORDER BY rating DESC,wins DESC LIMIT 20",(season(),)).fetchall()
        return [dict(zip(("name","rating","wins","losses"),r)) for r in rows]
