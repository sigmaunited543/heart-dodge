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
const document={getElementById(id){if(!elements.has(id))elements.set(id,new Element());return elements.get(id);},createElement(t){return t==='canvas'?cv():new Element(t);},querySelectorAll(){return[];},addEventListener(){}};
const localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
const sandbox={document,localStorage,console,performance:{now:()=>12345},innerWidth:1000,requestAnimationFrame:()=>1};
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
for(let f of ['data.js','sprites.js','world.js','sound.js','game.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),context,{filename:f});
function check(name,code){assert.equal(run(code),true,name);console.log('PASS',name);}
check('4 race cards and 27 weapons','document.getElementById("modal").children.some(e=>e.className==="race-grid"&&e.children.length===4)&&WEAPONS.length===27');
run('startRace("human");p.x=1100;p.y=600;spawnTimer=0;');
check('safe-area and initial neutral spawn','(()=>{step(.05);return enemies.length===3&&enemies.every(e=>!e.aggro&&dist(e,p)>=SPAWN.near)})()');
check('day spawn cap 9, no need to walk','(()=>{s.time=.5;for(let i=0;i<8;i++){spawnTimer=0;step(.02)}return enemies.length===9})()');
check('night cap 13','(()=>{s.time=.95;for(let i=0;i<8;i++){spawnTimer=0;step(.02)}return enemies.length===13})()');
check('neutral enemy remains still outside notice radius','(()=>{let e=createEnemy({x:1300,y:600},"raider",0);e.spawn=0;enemyTick(e,.5);return !e.aggro&&e.x===1300&&e.y===600})()');
check('enemy activates only close and disengages in village','(()=>{let e=createEnemy({x:1180,y:600},"raider",0);e.spawn=0;enemyTick(e,.1);if(!e.aggro)return false;p.x=400;enemyTick(e,.1);p.x=1100;return !e.aggro&&e.returning&&e.wind===0})()');
check('taking damage provokes distant mob','(()=>{let e=createEnemy({x:1350,y:600},"slime",0);e.spawn=0;damageEnemy(e,1);return e.aggro})()');
check('monster XP is x2 old scaled amount (human multiplier)','(()=>{s=fresh("elf");let e=createEnemy({x:1200,y:600},"slime",0,false,1);e.spawn=0;damageEnemy(e,999);return s.xp===54&&s.totalKills===1&&s.gold===5})()');
check('all eight weapon types animate and sound calls are safe','(()=>{let types=new Set();p.x=1100;p.y=600;s.level=90;for(let i=0;i<WEAPONS.length;i++){s.weapon=i;types.add(WEAPONS[i].type);enemies=[];shots=[];attackCd=0;attack(0);if(attackAnim.type!==WEAPONS[i].type)return false;drawPlayer();}return types.size===8})()');
check('spear reaches beyond sword, neutral far target is not hit by sword','(()=>{let e=createEnemy({x:p.x+115,y:p.y},"slime",0,false,90);e.spawn=0;enemies=[e];s.weapon=0;attackCd=0;attack(0);advanceAttack(.2);if(e.hp!==e.max)return false;s.weapon=7;attackCd=0;attack(0);advanceAttack(.2);return e.hp<e.max})()');
check('bow projectile travels and hits first target','(()=>{let e=createEnemy({x:p.x+150,y:p.y},"guard",0,false,90),f=createEnemy({x:p.x+210,y:p.y},"guard",0,false,90);e.spawn=f.spawn=0;enemies=[e,f];s.weapon=8;shots=[];attackCd=0;attack(0);advanceAttack(.25);if(e.hp!==e.max||shots.length!==1)return false;for(let i=0;i<20;i++)updateShots(.05);return e.hp<e.max&&f.hp===f.max&&shots.length===0})()');
check('projectile range is bounded','(()=>{let e=createEnemy({x:p.x+400,y:p.y},"guard",0,false,90);e.spawn=0;enemies=[e];s.weapon=8;shots=[];attackCd=0;attack(0);advanceAttack(.25);for(let i=0;i<20;i++)updateShots(.05);return e.hp===e.max&&shots.length===0})()');
check('guardian can spawn even when regular cap full','(()=>{s.zone=1;s.level=20;s.kills[1]=5;p.x=STRIDE+1300;p.y=600;enemies=[];s.time=.5;for(let i=0;i<9;i++){let e=createEnemy({x:p.x+300*Math.cos(i*.7),y:p.y+300*Math.sin(i*.7)},"wolf",0);e.spawn=0;enemies.push(e);}spawnTimer=0;step(.01);return enemies.some(e=>e.guardian)})()');
check('shop filter, buy, equip and v3 compatible save','(()=>{s.gold=10000;s.level=90;interior=1;shopFilter="bow";shop();let m=document.getElementById("modal"),grid=m.children.find(e=>e.className==="shop-list");if(grid.children.length!==3)return false;grid.children[0].children.at(-1).onclick();return s.weapon===8&&s.weapons.includes(8)&&readSave().weapon===8&&WEAPONS[6].name==="Меч Сердца"})()');
check('each weapon actually creates its own sound pattern','(()=>{SFX.unlock();let patterns=new Set();for(let type of Object.keys(WEAPON_TYPES)){audioEvents.length=0;SFX.play(type);if(!audioEvents.length)return false;patterns.add(audioEvents.join(","));}return patterns.size===8})()');
check('mobile logical canvas and action button','(()=>{innerWidth=390;resize();let ok=canvas.width===560&&canvas.height===500&&document.getElementById("attack").events.pointerdown.length===1;innerWidth=1000;resize();return ok})()');
check('sound toggle persists','(()=>{let was=SFX.enabled;SFX.toggle();let ok=SFX.enabled!==was&&localStorage.getItem("heart-dodge-sound")===(was?"off":"on");SFX.toggle();return ok})()');
check('all sprite frames are 128×128 and visibly nonempty','(()=>{for(let id of [...Object.keys(RACES),"raider","archer","guard","mage","boss"]){let f=characterFrame(id,null,1,1,0);if(f.width!==128||f.height!==128||!f.getContext("2d").getImageData(64,65,1,1).data[3])return false;}return ["slime","wolf","wraith"].every(id=>creatureFrame(id,2,0,0).width===128)})()');
run('interior=null;paused=false;s.zone=0;p.x=1200;p.y=600;enemies=["slime","wolf","raider","archer","guard","mage","wraith","boss"].map((id,i)=>({...createEnemy({x:1000+(i%4)*120,y:450+Math.floor(i/4)*270},id,i%5),spawn:0}));s.weapon=11;attackAnim=null;shots=[];effects=[];updateCamera();drawWorld();');
if(process.env.HEART_RENDER){
 fs.writeFileSync(process.env.HEART_RENDER,elements.get('game').toBuffer('image/png'));
 const sheet=createCanvas(768,256);
 for(const [i,id] of ['human','elf','dwarf','orc','raider','archer','guard','mage','boss','slime','wolf','wraith'].entries()){
  let frm=run(['slime','wolf','wraith'].includes(id)?`creatureFrame("${id}",2,0,0)`:`characterFrame("${id}",null,2,0,0)`);
  sheet.getContext('2d').fillStyle='#22383d';sheet.getContext('2d').fillRect(i%6*128,Math.floor(i/6)*128,128,128);sheet.getContext('2d').drawImage(frm,i%6*128,Math.floor(i/6)*128);
 }
 fs.writeFileSync(process.env.HEART_RENDER.replace('.png','-sprites.png'),sheet.toBuffer('image/png'));
}
console.log('All smoke tests passed.');
