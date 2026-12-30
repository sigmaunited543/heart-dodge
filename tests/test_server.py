"""Integration test: real WebSocket connections in one and separate rooms."""
import asyncio
import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from aiohttp import ClientSession, web, WSMsgType
from server import create_app,ROOMS_KEY,walkable,land,DATA

async def until(ws,predicate,timeout=4):
    async def receive():
        while True:
            m=await ws.receive()
            if m.type!=WSMsgType.TEXT:raise AssertionError(f"WebSocket closed: {m.type}")
            data=m.json()
            if predicate(data):return data
    return await asyncio.wait_for(receive(),timeout)

def profile(x,y=1000,**changes):
    return {"x":x,"y":y,"race":"human","level":1,"weapon":0,"armor":0,"ship":0,"sailing":False,"inside":False,**changes}

class TestCoop(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.app=create_app()
        self.runner=web.AppRunner(self.app)
        await self.runner.setup()
        self.site=web.TCPSite(self.runner,"127.0.0.1",0)
        await self.site.start()
        self.port=self.site._server.sockets[0].getsockname()[1]
        self.base=f"http://127.0.0.1:{self.port}"
        self.client=ClientSession()

    async def asyncTearDown(self):
        await self.client.close()
        await self.runner.cleanup()

    async def join(self,name,room="dawn",x=1200):
        ws=await self.client.ws_connect(self.base+"/ws")
        await ws.send_json({"type":"join","version":5,"name":name,"room":room,"profile":profile(x)})
        welcome=await until(ws,lambda m:m["type"]=="welcome")
        return ws,welcome["id"]

    async def test_real_coop(self):
        async with self.client.get(self.base+"/webapp/") as resp:
            self.assertEqual(resp.status,200)
            self.assertIn("HEART DODGE",await resp.text())
        async with self.client.get(self.base+"/bot.py") as resp:
            self.assertEqual(resp.status,404)
        a,aid=await self.join("A",x=1200)
        b,bid=await self.join("B",x=1220)
        c,cid=await self.join("C","twilight",x=1200)
        try:
            snap=await until(a,lambda m:m["type"]=="snapshot" and any(p["id"]==bid for p in m["players"]))
            self.assertEqual(snap["count"],2)
            self.assertFalse(any(p["id"]==cid for p in snap["players"]))
            await b.send_json({"type":"state","profile":profile(1250)})
            snap=await until(a,lambda m:m["type"]=="snapshot" and any(p["id"]==bid and abs(p["x"]-1250)<1 for p in m["players"]))
            self.assertEqual(snap["count"],2)
            await b.send_json({"type":"chat","text":"Привет, команда!"})
            chat=await until(a,lambda m:m["type"]=="chat")
            self.assertEqual(chat["text"],"Привет, команда!")
            room=self.app[ROOMS_KEY]["dawn"]
            # Controlled shared monster fixture; two actual WebSocket attacks.
            room.enemies.clear()
            for p in room.players.values():p.next_spawn=10**12
            e=room.new_enemy(1260,1000,"slime",0,1)
            e["spawn"]=0;e["hp"]=e["max"]=23;e["stun"]=10
            await a.send_json({"type":"attack","angle":0,"profile":profile(1200)})
            await until(b,lambda m:m["type"]=="snapshot" and any(k["id"]==e["id"] and 0<k["hp"]<23 for k in m["enemies"]))
            await b.send_json({"type":"attack","angle":0,"profile":profile(1250)})
            ra,rb=await asyncio.gather(until(a,lambda m:m["type"]=="reward"),until(b,lambda m:m["type"]=="reward"))
            self.assertEqual(ra["enemy"]["cls"],"slime")
            self.assertEqual(rb["enemy"]["r"],0)
            self.assertNotIn(e["id"],room.enemies)
            await until(a,lambda m:m["type"]=="snapshot" and not any(k["id"]==e["id"] for k in m["enemies"]))
            cs=await until(c,lambda m:m["type"]=="snapshot")
            self.assertEqual(cs["count"],1)
            self.assertFalse(any(k["id"]==e["id"] for k in cs["enemies"]))
            async with self.client.get(self.base+"/api/status") as resp:
                data=await resp.json()
                self.assertEqual(data["rooms"][0]["players"],2)
                self.assertEqual(data["rooms"][1]["players"],1)
            await a.send_str('not JSON')
            await a.send_json({"type":"state","profile":profile(1e8)})
            await asyncio.sleep(.2)
            self.assertLess(room.players[aid].profile["x"],DATA["MAIN_W"])
        finally:
            await asyncio.gather(a.close(),b.close(),c.close())
    async def test_land_sea(self):
        self.assertTrue(walkable(DATA["STRIDE"],1800))
        self.assertTrue(walkable(DATA["DOCKS"][0]["waterX"],DATA["DOCKS"][0]["waterY"],True))
        self.assertFalse(walkable(400,600,True))
        for i in DATA["ISLANDS"]:
            self.assertTrue(land(i["x"],i["y"]))
            self.assertTrue(walkable(i["waterX"],i["waterY"],True))

if __name__=="__main__":unittest.main(verbosity=2)
