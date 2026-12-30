// Headless mechanics / real Canvas rendering smoke test.
// Run: npm install --no-save @napi-rs/canvas && node tests/smoke.cjs
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createCanvas}=require('@napi-rs/canvas');
const root=path.join(__dirname,'..','webapp'),elements=new Map(),storage=new Map();
class Element {
 constructor(tag='div'){this.tagName=tag;this.children=[];this.style={};this.events={};this.dataset={};this.className='';this.textContent='';let vals=new Set();this.classList={add:k=>vals.add(k),remove:k=>vals.delete(k),contains:k=>vals.has(k),toggle:(k,v)=>{if(v===undefined)v=!vals.has(k);v?vals.add(k):vals.delete(k);return v;}};}
 set innerHTML(t){this.children=[];if(t.includes('skill-symbol')){let span=new Element('span'),txt=new Element('span');txt.append(new Element('b'),new Element('small'));this.append(span,txt,new Element('i'));}}
 append(...args){this.children.push(...args);}
 replaceChildren(...args){this.children=args;} setAttribute(k,v){this[k]=v;} addEventListener(k,f){(this.events[k]??=[]).push(f);} focus(){} setPointerCapture(){} hasPointerCapture(){return true;}
 querySelector(t){return this.children.find(x=>x.tagName===t)||this.children.map(x=>x.querySelector?.(t)).find(Boolean)||null;}
}
function cv(w=128,h=128){let c=createCanvas(w,h),e=new Element('canvas');for(let k of ['addEventListener','setAttribute','focus','setPointerCapture','hasPointerCapture'])c[k]=e[k].bind(e);c.classList=e.classList;c.style={};return c;}
elements.set('game',cv(960,540));
const document={getElementById(id){if(id==='loading')return null;if(!elements.has(id))elements.set(id,new Element());return elements.get(id);},createElement(t){return t==='canvas'?cv():new Element(t);},querySelectorAll(){return[];},addEventListener(){}};
const localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
const sandbox={document,localStorage,console,URL,WebSocket:globalThis.WebSocket,setTimeout,clearTimeout,performance:{now:()=>12345},innerWidth:1000,requestAnimationFrame:()=>1};
sandbox.window={addEventListener(){},Telegram:{WebApp:{ready(){},expand(){},disableVerticalSwipes(){}}}};
// A Web Audio API stand-in confirms that every effect creates audio nodes;
// actual sound-device output still requires a browser.
const audioEvents=[];
class AudioContextMock {
 constructor(){this.currentTime=1;this.sampleRate=8000;this.state='running';this.destination={};}
 createGain(){return {gain:{value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}};}
 createBuffer(ch,len){return {getChannelData:()=>new Float32Array(Math.floor(len))};}
 createOscillator(){return {frequency:{setValueAtTime(f){audioEvents.push(f);},exponentialRampToValueAtTime(){}},connect(){},start(){audioEvents.push('tone');},stop(){}};}
 createBufferSource(){return {connect(){},start(){audioEvents.push('noise');},stop(){}};}
 createBiquadFilter(){return {Q:{value:0},frequency:{setValueAtTime(f){audioEvents.push(f);},exponentialRampToValueAtTime(){}},connect(){}};}
 resume(){return Promise.resolve();}
}
sandbox.window.AudioContext=AudioContextMock;sandbox.audioEvents=audioEvents;
const context=vm.createContext(sandbox),run=code=>vm.runInContext(code,context);
for(let f of ['data.js','i18n.js','menu.js','network.js','expansion.js','sprites.js','world.js','sound.js','progression.js','combat.js','input.js','social.js','game.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),context,{filename:f});
function check(name,code){assert.equal(run(code),true,name);console.log('PASS',name);}
check('main menu before game','mainMenuOpen&&paused&&document.getElementById("modal").children.some(e=>e.className==="menu-choice menu-primary")');
run('chooseRace()');
check('4 race cards and 27 weapons','document.getElementById("modal").children.some(e=>e.className==="race-grid"&&e.children.length===4)&&WEAPONS.length===27');
run('startRace("human");p.x=1100;p.y=600;spawnTimer=0;');
check('safe-area and initial neutral spawn','(()=>{step(.05);return enemies.length===3&&enemies.every(e=>!e.aggro&&dist(e,p)>=SPAWN.near)})()');
check('day spawn cap 9, no need to walk','(()=>{s.time=.5;for(let i=0;i<8;i++){spawnTimer=0;step(.02)}return enemies.length===9})()');
check('night cap 13','(()=>{s.time=.95;for(let i=0;i<8;i++){spawnTimer=0;step(.02)}return enemies.length===13})()');
check('neutral enemy remains still outside notice radius','(()=>{let e=createEnemy({x:1300,y:600},"raider",0);e.spawn=0;enemyTick(e,.5);return !e.aggro&&e.x===1300&&e.y===600})()');
check('enemy activates only close and disengages in village','(()=>{let e=createEnemy({x:1180,y:600},"raider",0);e.spawn=0;enemyTick(e,.1);if(!e.aggro)return false;p.x=400;enemyTick(e,.1);p.x=1100;return !e.aggro&&e.returning&&e.wind===0})()');
check('taking damage provokes distant mob','(()=>{let e=createEnemy({x:1350,y:600},"slime",0);e.spawn=0;damageEnemy(e,1);return e.aggro})()');
check('normal monster XP and gold reduced 3.5x and 2.5x from v4','(()=>{s=fresh("elf");let e=createEnemy({x:1200,y:600},"slime",0,false,1);e.spawn=0;damageEnemy(e,999);return s.xp===15&&s.totalKills===1&&s.gold===5})()');
check('all monster gold rewards reduced 2.5x','RARITIES.every((r,i)=>monsterReward({r:i,lv:1}).gold===Math.round(r.gold/2.5))');
check('all eight weapon types animate and sound calls are safe','(()=>{let types=new Set();p.x=1100;p.y=600;s.level=90;for(let i=0;i<WEAPONS.length;i++){s.weapon=i;types.add(WEAPONS[i].type);enemies=[];shots=[];attackCd=0;attack(0);if(attackAnim.type!==WEAPONS[i].type)return false;drawPlayer();}return types.size===8})()');
check('spear reaches beyond sword, neutral far target is not hit by sword','(()=>{let e=createEnemy({x:p.x+115,y:p.y},"slime",0,false,90);e.spawn=0;enemies=[e];s.weapon=0;attackCd=0;attack(0);advanceAttack(.2);if(e.hp!==e.max)return false;s.weapon=7;attackCd=0;attack(0);advanceAttack(.2);return e.hp<e.max})()');
check('bow projectile travels and hits first target','(()=>{let e=createEnemy({x:p.x+150,y:p.y},"guard",0,false,90),f=createEnemy({x:p.x+210,y:p.y},"guard",0,false,90);e.spawn=f.spawn=0;enemies=[e,f];s.weapon=8;shots=[];attackCd=0;attack(0);advanceAttack(.25);if(e.hp!==e.max||shots.length!==1)return false;for(let i=0;i<20;i++)updateShots(.05);return e.hp<e.max&&f.hp===f.max&&shots.length===0})()');
check('projectile range is bounded','(()=>{let e=createEnemy({x:p.x+400,y:p.y},"guard",0,false,90);e.spawn=0;enemies=[e];s.weapon=8;shots=[];attackCd=0;attack(0);advanceAttack(.25);for(let i=0;i<20;i++)updateShots(.05);return e.hp===e.max&&shots.length===0})()');
check('guardian can spawn even when regular cap full','(()=>{s.zone=1;s.level=20;s.kills[1]=5;p.x=STRIDE+1300;p.y=600;enemies=[];s.time=.5;for(let i=0;i<9;i++){let e=createEnemy({x:p.x+300*Math.cos(i*.7),y:p.y+300*Math.sin(i*.7)},"wolf",0);e.spawn=0;enemies.push(e);}spawnTimer=0;step(.01);return enemies.some(e=>e.guardian)})()');
check('shop filter, buy, equip and v3 compatible save','(()=>{s.gold=10000;s.level=90;interior=1;shopFilter="bow";shop();let m=document.getElementById("modal"),grid=m.children.find(e=>e.className==="shop-list");if(grid.children.length!==3)return false;grid.children[0].children.at(-1).onclick();return s.weapon===8&&s.weapons.includes(8)&&readSave().weapon===8&&WEAPONS[6].name==="Меч Сердца"})()');
check('each weapon actually creates its own sound pattern','(()=>{SFX.unlock();let patterns=new Set();for(let type of Object.keys(WEAPON_TYPES)){audioEvents.length=0;SFX.play(type);if(!audioEvents.length)return false;patterns.add(audioEvents.join(","));}return patterns.size===8})()');
check('mobile logical canvas and action button','(()=>{innerWidth=390;resize();let ok=view.w===560&&view.h===500&&canvas.width===720&&document.getElementById("attack").events.pointerdown.length===1;innerWidth=1000;resize();return ok})()');
check('sound toggle persists','(()=>{let was=SFX.enabled;SFX.toggle();let ok=SFX.enabled!==was&&localStorage.getItem("heart-dodge-sound")===(was?"off":"on");SFX.toggle();return ok})()');
check('all sprite frames are 256×256 and visibly nonempty','(()=>{for(let id of [...Object.keys(RACES),"raider","archer","guard","mage","boss"]){let f=characterFrame(id,null,1,1,0);if(f.width!==256||f.height!==256||!f.getContext("2d").getImageData(128,130,1,1).data[3])return false;}return ["slime","wolf","wraith"].every(id=>creatureFrame(id,2,0,0).width===256)})()');
check('continuous mainland across previous region borders','(()=>{interior=null;s.sailing=false;return MAIN_W===10400&&ZH===4000&&[STRIDE-10,STRIDE,STRIDE+10,STRIDE*2,STRIDE*3].every(x=>walkable(x,1800))&&!land(-100,1800)&&ISLANDS.every(i=>land(i.x,i.y)&&waterWalkable(i.waterX,i.waterY))})()');
check('v4 map coordinates migrate without losing equipment','(()=>{let old={race:"elf",x:2800,y:500,weapon:6,worldVersion:4},n=migrateSave(old);return n.x===2760&&n.worldVersion===5&&n.weapon===6})()');
check('four seasons cycle and winter palette','(()=>{s.worldTime=0;let a=currentSeason().name;s.worldTime=360;let b=currentSeason().name;s.worldTime=720;let c=currentSeason().name;s.worldTime=1080;let d=currentSeason().name;return new Set([a,b,c,d]).size===4&&d==="Зима"})()');
check('gatherable materials and crafting','(()=>{interior=null;s=fresh("elf");p.x=1100;p.y=1000;let d={x:p.x,y:p.y,id:"testwood",t:"wood",resource:true};harvest(d);if(s.bag.wood!==5||resourceReady(d))return false;if(!spend(RECIPES.plank.cost))return false;grant(RECIPES.plank.out);s.worldTime=91;return s.bag.plank===2&&resourceReady(d)})()');
check('buy ship from captain, board and sail only on water','(()=>{mainMenuOpen=false;s=fresh("human");p.x=DOCKS[0].x;p.y=DOCKS[0].y;s.gold=100;grant({plank:20,rope:10,cloth:8});if(!payAction({gold:12},()=>s.blueprint=true))return false;if(!payAction(SHIPS[1].cost,()=>{s.ship=1;s.shipHP=100;}))return false;boardShip(DOCKS[0]);return s.sailing&&waterWalkable(p.x,p.y)&&!walkable(400,600,p)})()');
check('island landing, three pirate kills and one-time treasure','(()=>{let i=ISLANDS[0];p.x=i.waterX;p.y=i.waterY;landShip(i);if(s.sailing||!s.discovered.includes(i.id)||!land(p.x,p.y))return false;s.islandKills[i.id]=3;s.bosses.push(i.id);let old=s.gold;openTreasure(i);let now=s.gold;openTreasure(i);return now===old+i.gold&&s.gold===now&&s.treasures.includes(i.id)})()');
check('ship upgrade increases speed and hull','SHIPS[3].hp>SHIPS[2].hp&&SHIPS[2].speed>SHIPS[1].speed');
check('village foundation, construction and population growth','(()=>{s=fresh("human");s.gold=999;grant({wood:60,stone:60,fiber:40,plank:50,rope:20,berries:20,food:30,ingot:20,cloth:20});p.x=1250;p.y=1050;mainMenuOpen=false;interior=null;villageMenu();let m=document.getElementById("modal"),card=m.children.find(e=>e.className==="feature-card");card.children.at(-1).onclick();if(!s.village||s.village.pop!==3)return false;let v=s.village;v.buildings.well=1;v.buildings.farm=2;v.buildings.barracks=1;v.level=2;v.army=1;v.nextTick=0;s.worldTime=32;villageTick(.05);let st=villageStats(v);return v.pop===4&&st.capacity>=9&&st.comfort>=40&&st.strength>0&&readSave().village.level===2})()');
check('settings select rendering resolution','(()=>{settings.resolution="1920x1080";resize();let ok=canvas.width===1920&&canvas.height===1080&&view.w===960;settings.resolution="auto";resize();return ok})()');
run('interior=null;paused=false;s.worldTime=360;s.village=null;s.sailing=false;s.zone=0;p.x=1200;p.y=600;enemies=["slime","wolf","raider","archer","guard","mage","wraith","boss"].map((id,i)=>({...createEnemy({x:1000+(i%4)*120,y:450+Math.floor(i/4)*270},id,i%5),spawn:0}));s.weapon=11;attackAnim=null;shots=[];effects=[];updateCamera();drawWorld();');
if(process.env.HEART_RENDER){
 fs.writeFileSync(process.env.HEART_RENDER,elements.get('game').toBuffer('image/png'));
 run('s.worldTime=1080;updateCamera();drawWorld();');fs.writeFileSync(process.env.HEART_RENDER.replace('.png','-winter.png'),elements.get('game').toBuffer('image/png'));
 run('s.ship=2;s.shipHP=170;s.sailing=true;p.x=1300;p.y=-650;enemies=[];updateCamera();drawWorld();');fs.writeFileSync(process.env.HEART_RENDER.replace('.png','-sea.png'),elements.get('game').toBuffer('image/png'));

 const sheet=createCanvas(1536,768);
 for(const [i,id] of ['human','elf','dwarf','orc','raider','archer','guard','mage','boss','slime','wolf','wraith','pirate','pirateArcher'].entries()){
  let frm=run(['slime','wolf','wraith'].includes(id)?`creatureFrame("${id}",2,0,0)`:`characterFrame("${id}",null,2,0,0)`);
  sheet.getContext('2d').fillStyle='#22383d';sheet.getContext('2d').fillRect(i%6*256,Math.floor(i/6)*256,256,256);sheet.getContext('2d').drawImage(frm,i%6*256,Math.floor(i/6)*256);
 }
 fs.writeFileSync(process.env.HEART_RENDER.replace('.png','-sprites.png'),sheet.toBuffer('image/png'));
}
console.log('All smoke tests passed.');

// Optional real JS-client handshake against a running server.py.
if(process.env.HEART_WS){
 (async()=>{
  run('s.sailing=false;interior=null;p.x=1200;p.y=1000;mainMenuOpen=false;paused=false;save();');
  run('connectNetwork({endpoint:'+JSON.stringify(process.env.HEART_WS)+',room:"dawn",name:"JS smoke"})');
  const end=Date.now()+5000;while(!run('networkActive()')&&Date.now()<end)await new Promise(r=>setTimeout(r,30));
  assert.equal(run('networkActive()'),true,'actual client WebSocket handshake');
  await new Promise(r=>setTimeout(r,300));
  assert.match(run('document.getElementById("online-status").textContent'),/онлайн/);
  run('networkTick(.15);disconnectNetwork(false)');
  console.log('PASS actual JavaScript game client WebSocket handshake and snapshot');
 })().catch(e=>{console.error(e);process.exitCode=1;});
}
