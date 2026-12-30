"""Actual aiohttp websocket integration + auth boundary tests."""
import asyncio, hashlib,hmac,json,os,sys,tempfile,time,unittest
from pathlib import Path
from urllib.parse import urlencode
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from aiohttp import ClientSession, web, WSMsgType
from server import create_app,ROOMS_KEY,STORE_KEY,walkable,DATA
from accounts import telegram_user,Store
async def until(ws,predicate,timeout=5):
    async def receive():
        while True:
            m=await ws.receive()
            if m.type!=WSMsgType.TEXT:raise AssertionError(f"WebSocket closed: {m.type}")
            data=m.json()
            if predicate(data):return data
    return await asyncio.wait_for(receive(),timeout)
class TestServer(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.app=create_app(str(Path(self.temp.name)/"test.sqlite3"))
        self.runner=web.AppRunner(self.app);await self.runner.setup()
        self.site=web.TCPSite(self.runner,"127.0.0.1",0);await self.site.start()
        self.base=f"http://127.0.0.1:{self.site._server.sockets[0].getsockname()[1]}"
        self.client=ClientSession()
    async def asyncTearDown(self):
        await self.client.close();await self.runner.cleanup();self.temp.cleanup()
    async def join(self,name="A",room="dawn",token=None):
        ws=await self.client.ws_connect(self.base+"/ws")
        await ws.send_json({"type":"join","version":6,"name":name,"room":room,"race":"human","token":token,"profile":{"level":100,"gold":999999,"x":10000}})
        return ws,await until(ws,lambda m:m["type"]=="welcome")
    async def action(self,ws,op,**d):
        await ws.send_json({"type":"action","req":1,"op":op,**d})
        return await until(ws,lambda m:m["type"]=="action_result")
    async def test_authority_and_persistence(self):
        a,w=await self.join();ident=w["id"];token=w["token"];room=self.app[ROOMS_KEY]["dawn"];p=room.players[ident]
        self.assertEqual((w["profile"]["level"],w["profile"]["gold"],w["profile"]["x"]),(1,0,400))
        await a.send_json({"type":"state","transition":True,"profile":{"x":9999,"gold":100000,"level":100}})
        await a.send_json({"type":"input","dx":999999,"dy":999999,"x":9999,"damage":999})
        await asyncio.sleep(.2)
        self.assertLess(p.profile["x"],450);self.assertEqual(p.profile["gold"],0)
        self.assertFalse((await self.action(a,"ship_upgrade"))["ok"])
        self.assertFalse((await self.action(a,"harvest",id="fake"))["ok"])
        self.assertFalse((await self.action(a,"equip",kind="weapon",id=26))["ok"])
        node=next(d for d in DATA["RESOURCES"] if d["t"]=="wood")
        self.assertFalse((await self.action(a,"harvest",id=node["id"]))["ok"])
        # Controlled server fixture; no client-supplied coordinates or resources.
        p.profile.update(x=node["x"],y=node["y"]);p.dx=p.dy=0
        self.assertTrue((await self.action(a,"harvest",id=node["id"]))["ok"])
        self.assertFalse((await self.action(a,"harvest",id=node["id"]))["ok"])
        self.assertTrue((await self.action(a,"craft",id="plank"))["ok"])
        self.assertEqual(p.profile["bag"]["plank"],2)
        self.assertFalse((await self.action(a,"claim",id="daily"))["ok"])
        await a.close();await asyncio.sleep(.1)
        b,w2=await self.join(token=token)
        self.assertEqual(w2["id"],ident);self.assertEqual(w2["profile"]["bag"]["plank"],2)
        disk=Store(str(Path(self.temp.name)/"test.sqlite3"));self.assertEqual(disk.load(ident)["bag"]["plank"],2);disk.db.close()
        await b.close()
    async def test_combat_and_isolation(self):
        a,aw=await self.join("A");b,bw=await self.join("B");c,cw=await self.join("C","twilight")
        room=self.app[ROOMS_KEY]["dawn"]
        for player,x in zip(room.players.values(),[1200,1220]):
            player.profile.update(x=x,y=1000);player.next_spawn=10**12
        e=room.new_enemy(1260,1000,"slime",0,1);e.update(spawn=0,hp=23,max=23,stun=10)
        await a.send_json({"type":"attack","angle":0,"profile":{"weapon":26,"level":100},"damage":100000})
        await until(b,lambda m:m["type"]=="snapshot" and any(k["id"]==e["id"] and 0<k["hp"]<23 for k in m["enemies"]))
        await b.send_json({"type":"attack","angle":0})
        ra,rb=await asyncio.gather(until(a,lambda m:m["type"]=="reward"),until(b,lambda m:m["type"]=="reward"))
        self.assertEqual(ra["gold"],2);self.assertEqual(rb["enemy"]["r"],0)
        self.assertEqual(room.players[aw["id"]].profile["totalKills"],1)
        cs=await until(c,lambda m:m["type"]=="snapshot");self.assertEqual(cs["count"],1)
        self.assertFalse(any(k["id"]==e["id"] for k in cs["enemies"]))
        self.assertNotIn("bag",(await until(a,lambda m:m["type"]=="snapshot"))["players"][0])
        for ws in (a,b,c):await ws.close()
    async def test_market_and_treasury(self):
        a,aw=await self.join("A");b,bw=await self.join("B")
        room=self.app[ROOMS_KEY]["dawn"];pa=room.players[aw["id"]].profile;pb=room.players[bw["id"]].profile
        pa["bag"]["wood"]=10;pb["gold"]=10
        self.assertTrue((await self.action(a,"offer",give="wood",giveN=5,want="gold",wantN=4))["ok"])
        self.assertEqual(pa["bag"]["wood"],5)
        offer=self.app[STORE_KEY].market("dawn")[0]["id"]
        self.assertFalse((await self.action(a,"accept",id=offer))["ok"])
        self.assertTrue((await self.action(b,"accept",id=offer))["ok"])
        self.assertFalse((await self.action(b,"accept",id=offer))["ok"])
        self.assertEqual((pa["gold"],pb["gold"],pb["bag"]["wood"]),(4,6,5))
        self.assertTrue((await self.action(a,"deposit",item="wood",n=5))["ok"])
        self.assertTrue((await self.action(b,"withdraw",item="wood",n=3))["ok"])
        self.assertFalse((await self.action(b,"withdraw",item="wood",n=99))["ok"])
        await a.close();await b.close()
    async def test_arena(self):
        a,aw=await self.join("A","arena");b,bw=await self.join("B","arena")
        room=self.app[ROOMS_KEY]["arena"];pa=room.players[aw["id"]];pb=room.players[bw["id"]]
        await until(a,lambda m:m.get("arena")=="fighting",timeout=6)
        pa.profile.update(x=1300,y=1020);pb.profile.update(x=1340,y=1020,hp=12)
        await a.send_json({"type":"attack","angle":0,"damage":9999})
        await until(a,lambda m:m.get("arena")=="finished")
        self.assertGreater(self.app[STORE_KEY].rating(pa.id)["rating"],1000)
        await a.close();await b.close();await asyncio.sleep(.15)
        self.assertEqual(self.app[STORE_KEY].load(aw["id"])["hp"],100)
        self.assertEqual(self.app[STORE_KEY].load(bw["id"])["hp"],100)
    async def test_invalid_token_and_limit(self):
        a=await self.client.ws_connect(self.base+"/ws");await a.send_json({"type":"join","version":6,"room":"dawn","token":"invalid"})
        self.assertEqual((await until(a,lambda m:m["type"]=="error"))["type"],"error")
        await a.close()
        b,w=await self.join()
        for _ in range(60):await b.send_json({"type":"input","dx":1})
        await asyncio.sleep(.25);self.assertNotIn(w["id"],self.app[ROOMS_KEY]["dawn"].players)
        await b.close()
    async def test_ip_limit(self):
        from config import CONFIG
        from aiohttp import WSServerHandshakeError
        pending=[await self.client.ws_connect(self.base+"/ws") for _ in range(CONFIG["max_ip"])]
        try:
            with self.assertRaises(WSServerHandshakeError) as err:await self.client.ws_connect(self.base+"/ws")
            self.assertEqual(err.exception.status,429)
        finally:
            await asyncio.gather(*(w.close() for w in pending))
    def test_telegram_signature(self):
        old=os.environ.get("HEART_BOT_TOKEN");os.environ["HEART_BOT_TOKEN"]="test-only-secret"
        try:
            d={"user":json.dumps({"id":123}),"auth_date":str(int(time.time()))}
            key=hmac.new(b"WebAppData",b"test-only-secret",hashlib.sha256).digest()
            d["hash"]=hmac.new(key,"\n".join(f"{k}={v}" for k,v in sorted(d.items())).encode(),hashlib.sha256).hexdigest()
            self.assertTrue(telegram_user(urlencode(d)).startswith("tg:"))
            d["user"]=json.dumps({"id":124})
            with self.assertRaises(ValueError):telegram_user(urlencode(d))
        finally:
            if old is None:os.environ.pop("HEART_BOT_TOKEN",None)
            else:os.environ["HEART_BOT_TOKEN"]=old
if __name__=="__main__":unittest.main(verbosity=2)
