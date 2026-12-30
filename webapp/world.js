'use strict';
// World coordinates are independent of canvas size. Each landmass is 2400 x 1200.
const worldDecor=[], buildings=[], npcs=[];
function seeded(seed){let n=seed>>>0;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
function zoneAt(x,y){if(y<0||y>ZH)return -1;let i=Math.floor(x/STRIDE);return i>=0&&i<ZONES.length&&x-i*STRIDE<=ZW?i:-1;}
function land(x,y){let i=zoneAt(x,y);if(i>=0)return true;let j=Math.floor(x/STRIDE);return j>=0&&j<3&&x>=j*STRIDE+ZW&&x<=(j+1)*STRIDE&&y>=BRIDGE_Y&&y<=BRIDGE_Y+BRIDGE_H;}
function inRect(x,y,b,m=0){return x>b.x-m&&x<b.x+b.w+m&&y>b.y-m&&y<b.y+b.h+m;}
function safeSpot(x,y){let i=zoneAt(x,y);return i>=0&&Math.hypot(x-(i*STRIDE+400),y-600)<280;}
function walkable(x,y){if(interior!==null)return x>=32&&x<=588&&y>=40&&y<=418&&!(y<126&&x>135&&x<485);let r=12;return [[x-r,y],[x+r,y],[x,y-r],[x,y+r]].every(p=>land(...p))&&!buildings.some(b=>inRect(x,y,b,r));}
function nearRoad(x,y){let lx=x%STRIDE;return Math.abs(y-600)<92||Math.abs(lx-400)<95;}
function initWorld(){
 for(let z=0;z<4;z++){
  let start=z*STRIDE,rand=seeded(640+z*773);
  buildings.push({z,x:start+300,y:355,w:200,h:145,name:ZONES[z].forge});
  npcs.push({z,x:start+490,y:670,name:['Эдгар','Лира','Торин','Страж Врат'][z],role:['elder','alchemist','soldier','gate'][z],race:['human','elf','dwarf','human'][z]});
  for(let i=0;i<320;i++){let x=start+30+rand()*(ZW-60),y=30+rand()*(ZH-60);if(nearRoad(x,y)||safeSpot(x,y)||buildings.some(b=>inRect(x,y,b,35)))continue;worldDecor.push({z,x,y,t:rand()<.52?'tree':rand()<.5?'stone':'grass',v:rand()});}
 }
}
function nearInteract(){
 if(interior!==null){if(dist(p,{x:310,y:158})<100)return {kind:'smith',name:'Кузнец — открыть лавку'};if(dist(p,{x:310,y:403})<65)return {kind:'exit',name:'Выйти из кузницы'};return null;}
 let b=buildings.find(b=>dist(p,{x:b.x+b.w/2,y:b.y+b.h+16})<72);if(b)return {kind:'enter',name:'Войти: '+b.name,b};
 let n=npcs.find(n=>dist(p,n)<70);if(n)return {kind:'npc',name:'Поговорить: '+n.name,n};
 return null;
}
function moveEntity(e,dx,dy){if(walkable(e.x+dx,e.y))e.x+=dx;if(walkable(e.x,e.y+dy))e.y+=dy;}
function fill(c,x,y,w,h){ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),Math.ceil(w),Math.ceil(h));}
function circle(c,x,y,r){ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
function textAt(t,x,y,size=12,color='#e7e1ca'){ctx.font='600 '+size+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.strokeStyle='#132226dd';ctx.lineWidth=3;ctx.strokeText(t,x,y);ctx.fillStyle=color;ctx.fillText(t,x,y);}
function visible(x,y,m=90){return x>=cam.x-m&&x<=cam.x+canvas.width+m&&y>=cam.y-m&&y<=cam.y+canvas.height+m;}
function rectVisible(x,y,w,h){return x+w>=cam.x&&x<=cam.x+canvas.width&&y+h>=cam.y&&y<=cam.y+canvas.height;}
function tree(d,z){let {x,y,v}=d;let k=.8+v*.5;ctx.save();ctx.translate(x,y);ctx.scale(k,k);fill('#14292240',-20,-4,40,13);fill('#473e38',-5,-31,10,37);let c=z===2?['#796451','#5e5045','#ad8b65']:z===3?['#514467','#3e3558','#8e73a1']:z===1?['#397054','#28553e','#659267']:['#587e57','#44684e','#80a06a'];fill(c[1],-20,-50,40,37);fill(c[0],-26,-40,52,22);fill(c[0],-15,-61,30,30);fill(c[2],-13,-58,17,7);fill(c[2],-23,-37,14,6);ctx.restore();}
function decoration(d){let {z,x,y,v,t}=d,zone=ZONES[z];if(t==='tree'){if(z===2){fill('#352f2d70',x-11,y+4,32,8);fill('#45413d',x-6,y-36,11,45);fill('#656053',x-3,y-38,5,28);fill('#4a443f',x-20,y-29,16,6);fill('#4a443f',x+5,y-21,14,5);fill('#5b544a',x+15,y-33,5,17);}else if(z===3&&v>.35){fill('#27283a70',x-15,y+5,35,7);fill('#625079',x-9,y-36,18,44);fill('#936fa8',x-4,y-42,9,42);fill('#c395c9',x-3,y-36,3,14);fill('#745b8c',x+7,y-14,12,22);fill('#a78ab6',x+9,y-20,6,24);}else tree(d,z);}else if(t==='stone'){fill('#263b3b40',x-11,y+3,26,6);fill(z===3?'#8a789c':'#8c8d82',x-10,y-7,20,12);fill('#b6b5a1',x-5,y-10,10,5);fill(zone.edge,x+4,y-2,7,7);}else{let c=zone.grass;fill(c,x,y-5,2,7);fill(c,x-4,y-2,2,5);fill(c,x+3,y-3,2,4);if(v>.92)fill('#dfc69a',x,y-8,3,3);}}
function forge(b){let {x,y,w,h}=b;fill('#172b2c70',x-8,y+7,w+20,h+13);fill('#816d58',x,y+40,w,h-40);fill('#9a8366',x+5,y+46,w-10,h-50);for(let i=0;i<w;i+=25){fill('#705e4f',x+i,y+43,2,h-44);}fill('#342f2c',x+79,y+88,42,57);fill('#b89c73',x+84,y+93,32,49);fill('#372d25',x+88,y+100,24,45);fill('#654b38',x+91,y+104,17,41);fill('#eec07c',x+12,y+88,27,25);fill('#342f2c',x+16,y+91,19,19);fill('#e5b46d',x+20,y+94,11,13);fill('#eec07c',x+160,y+88,27,25);fill('#342f2c',x+164,y+91,19,19);fill('#e5b46d',x+168,y+94,11,13);
 for(let i=0;i<5;i++){fill(i%2?'#695251':'#795b58',x-14+i*10,y+8-i*10,w+28-i*20,24);}
 fill('#b4a296',x+145,y-32,21,30);fill('#776c70',x+142,y-34,27,7);fill('#cfb484',x+55,y+62,90,20);fill('#544334',x+58,y+65,84,14);textAt('КУЗНИЦА',x+100,y+72,10,'#f1d59d');textAt('⚒',x+100,y+153,17,'#e5bf7c');}
function drawGround(){
 fill('#183d49',cam.x,cam.y,canvas.width,canvas.height);
 for(let x=Math.floor(cam.x/80)*80;x<cam.x+canvas.width+80;x+=80)for(let y=Math.floor(cam.y/44)*44;y<cam.y+canvas.height+44;y+=44){let n=((x*17+y*23)%37+37)%37;fill('#2a5360',x+n,y+n%12,16+n%21,2);}
 for(let z=0;z<4;z++){let start=z*STRIDE,zone=ZONES[z];if(!rectVisible(start-15,-15,ZW+30,ZH+30))continue;
  fill('#0d2f3b',start-12,-12,ZW+24,ZH+24);fill(zone.edge,start-5,-5,ZW+10,ZH+10);fill(zone.ground,start,0,ZW,ZH);
  let minX=Math.max(start,Math.floor(cam.x/48)*48),maxX=Math.min(start+ZW,cam.x+canvas.width+48),minY=Math.max(0,Math.floor(cam.y/48)*48),maxY=Math.min(ZH,cam.y+canvas.height+48);
  for(let x=minX;x<maxX;x+=48)for(let y=minY;y<maxY;y+=48){let n=Math.abs(Math.sin(x*.063+y*.082)*9273)%1;if(n<.37){fill(zone.dark,x+4,y+6,10+n*25,4);fill(zone.dark,x+24,y+22,8,2);}else if(n>.7){fill(zone.grass,x+14,y+10,3,3);fill(zone.grass,x+17,y+14,2,5);if(n>.92)fill(z===3?'#ac8caf':'#ccbb8d',x+18,y+9,3,3);}}
  fill(zone.path,start,565,ZW,70);fill(zone.path,start+370,340,60,320);fill(zone.path,start+355,505,90,47);
  for(let x=Math.max(start,Math.floor(cam.x/24)*24);x<Math.min(start+ZW,cam.x+canvas.width+24);x+=24){fill(zone.dark,x,570+Math.sin(x*.06)*3,8,2);fill('#d4c19950',x+9,614,6,2);}
  if(z<3&&rectVisible(start+ZW-10,BRIDGE_Y,GAP+20,BRIDGE_H)){let x=start+ZW;fill('#23343b',x-7,BRIDGE_Y-5,GAP+14,BRIDGE_H+10);fill('#795d45',x-5,BRIDGE_Y,GAP+10,BRIDGE_H);for(let j=0;j<GAP;j+=15){fill(j%30?'#aa8054':'#bc9060',x+j+1,BRIDGE_Y+5,13,BRIDGE_H-10);fill('#654932',x+j,BRIDGE_Y+14,2,BRIDGE_H-28);}fill('#d3a36a',x-5,BRIDGE_Y+3,GAP+10,6);fill('#d3a36a',x-5,BRIDGE_Y+BRIDGE_H-9,GAP+10,6);for(let j=0;j<=GAP;j+=48){fill('#533d30',x+j-4,BRIDGE_Y-6,8,14);fill('#533d30',x+j-4,BRIDGE_Y+BRIDGE_H-8,8,14);}textAt('→ '+ZONES[z+1].name,x+GAP/2,BRIDGE_Y-19,13);}
  if(visible(start+75,600))textAt(ZONES[z].name,start+115,548,15);
 }
}
function drawInterior(){
 fill('#182a2d',0,0,620,450);fill('#4d4942',18,24,584,408);fill('#665f50',30,38,560,380);
 for(let x=32;x<590;x+=32)for(let y=40;y<418;y+=32){fill('#504d43',x,y,30,30);fill('#716b59',x,y,29,1);}
 fill('#3c3a36',18,24,584,55);fill('#8c7561',25,35,570,13);fill('#a98c65',135,83,350,48);fill('#68543c',136,125,349,12);
 fill('#332c28',48,60,60,67);fill('#c96843',59,81,37,35);fill('#f5b86b',65,94,24,18);fill('#dcd1b1',525,90,44,10);fill('#7d8a85',531,100,30,22);
 fill('#302e2a',287,417,46,15);textAt('ВЫХОД',310,398,11,'#e9cc93');
 textAt(ZONES[interior].forge,310,55,18,'#e8c99a');
}
function sprite(x,y,race,opts={}){
 let {scale=1,face=1,phase=0,armor=null,weapon=null,shield=false}=opts;let r=typeof race==='string'?RACES[race]:race;
 ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.scale(scale,scale);ctx.globalAlpha=opts.alpha??1;
 fill('#101c2170',-14,12,28,6);let leg=Math.sin(phase)*3;
 let dwarf=r===RACES.dwarf,elf=r===RACES.elf,orc=r===RACES.orc;let headY=dwarf?-23:-28,w=orc?17:14;let body=armor||r.cloth;
 fill('#26343a',-8,3+leg,6,12);fill('#26343a',2,3-leg,6,12);fill('#172429',-10,13+leg,9,4);fill('#172429',2,13-leg,9,4);
 fill(body,-w/2,-13,w,20);fill(r.accent,-w/2,-12,3,17);fill(r.accent,-w/2,2,w,3);fill(r.skin,-w/2-5,-10,5,14);fill(r.skin,w/2,-10,5,14);
 fill(r.hair,-8,headY,16,5);fill(r.hair,-9,headY+4,18,8);fill(r.skin,-7,headY+6,14,14);fill(r.hair,-8,headY+3,5,7);fill('#26333a',face>0?1:-4,headY+11,3,3);
 if(elf){fill(r.skin,-12,headY+8,5,4);fill(r.skin,7,headY+8,5,4);}if(dwarf){fill(r.hair,-8,headY+15,16,9);fill(r.hair,-5,headY+24,10,3);}if(orc){fill('#ede0b6',-6,headY+17,3,4);fill('#ede0b6',3,headY+17,3,4);}
 if(weapon){ctx.save();ctx.translate(face*13,1);ctx.scale(face,1);ctx.rotate(-.27);fill('#79563b',0,-2,3,11);fill('#d1a96c',-4,-4,12,3);fill(weapon,0,-23,5,20);fill('#f1ece2',1,-25,3,4);ctx.restore();}
 if(shield){fill('#b9c9b9',-face*16-7,-11,14,19);fill('#658e96',-face*16-5,-9,10,15);fill('#c0c5ae',-face*16-1,-9,2,15);}
 ctx.restore();
}
function enemySprite(e){
 const c=CLASSES[e.cls],x=e.x,y=e.y;ctx.save();ctx.translate(Math.round(x),Math.round(y));let f=e.face||1, t=performance.now()/160;
 fill('#121c217a',-e.radius,12,e.radius*2,7);
 if(c.sprite==='slime'){let bob=Math.sin(t)*2;fill('#386a61',-17,-14+bob,34,29-bob);fill(c.color,-20,-6+bob,40,19-bob);fill('#a1d5a5',-12,-12+bob,17,5);fill('#243d3c',-7,-2,4,5);fill('#243d3c',7,-2,4,5);}
 else if(c.sprite==='beast'){fill('#464054',-17,-10,34,17);fill(c.color,-21,-8,33,12);fill(c.color,8*f-7,-19,15,20);fill('#665f78',f*12-3,-24,8,8);fill('#f1b08a',f*12, -13,3,3);for(let i=-1;i<=1;i+=2)fill('#373746',i*11-3,3,6,15);}
 else if(c.sprite==='wraith'){fill('#506a8c',-14,-23,28,33);fill('#739eb7',-18,-18,36,17);fill(c.color,-10,-20,20,28);fill('#1c3248',-7,-14,5,6);fill('#1c3248',5,-14,5,6);for(let i=-1;i<=1;i++)fill(c.color,i*9-4,5,7,7+Math.sin(t+i)*4);}
 else {
  let boss=c.sprite==='boss', guard=c.sprite==='guard';if(boss)ctx.scale(1.45,1.45);
  fill('#293039',-10,4,8,13);fill('#293039',2,4,8,13);fill(c.color,-12,-12,24,20);fill('#40384b',-10,-26,20,15);fill(guard?'#c5c6b8':c.color,-7,-24,14,12);fill('#30323a',-6,-20,12,4);fill('#ffcf89',f*3,-20,3,2);fill('#5b4b50',-13,1,26,4);
  if(c.kind==='ranged'){ctx.strokeStyle='#ceab77';ctx.lineWidth=3;ctx.beginPath();ctx.arc(f*13,-5,13,-Math.PI/2,Math.PI/2,f<0);ctx.stroke();fill('#d2c4a4',f*13-1,-18,2,26);}
  else if(['magic','boss'].includes(c.kind)){fill('#94715d',f*17-2,-30,4,44);fill('#e8bbf4',f*17-5,-36,10,10);if(boss){fill('#e7c181',-10,-31,5,8);fill('#e7c181',5,-31,5,8);fill('#e7c181',-2,-34,4,8);}}
  else {fill('#a9b5b7',f*15-2,-25,5,24);fill('#caac77',f*15-6,-3,13,4);if(guard){fill('#d4c8a9',-f*16-7,-15,15,25);fill('#626e79',-f*16-5,-13,11,21);}}
 }
 ctx.restore();
 const r=RARITIES[e.r];let name=c.name+' · '+e.lv;fill('#192629',x-24,y-43,48,5);fill(r.color,x-24,y-43,48*clamp(e.hp/e.max,0,1),5);textAt(name,x,y-54,11,r.color);if(dist(e,p)<170)textAt(r.name+' · '+c.weapon,x,y-68,10,'#e1d9c5');
}
function drawLoot(d){let a=performance.now()/450;ctx.save();ctx.globalAlpha=.22+.12*Math.sin(a);circle(ITEMS[d.type].color,d.x,d.y,15);ctx.restore();fill('#26383b',d.x-6,d.y-5,12,13);fill(ITEMS[d.type].color,d.x-4,d.y-6,8,12);fill('#eadbc5',d.x-2,d.y-11,4,5);textAt('✧',d.x,d.y-20,12,'#f6d69d');}
function drawWorld(){ctx.clearRect(0,0,canvas.width,canvas.height);ctx.save();ctx.translate(-Math.floor(cam.x),-Math.floor(cam.y));
 if(interior===null){drawGround();const drawables=[];
 for(let b of buildings)if(rectVisible(b.x-40,b.y-50,b.w+80,b.h+80))drawables.push({y:b.y+b.h,fn:()=>forge(b)});
 for(let d of worldDecor)if(visible(d.x,d.y))drawables.push({y:d.y,fn:()=>decoration(d)});
 for(let n of npcs)if(visible(n.x,n.y))drawables.push({y:n.y,fn:()=>{sprite(n.x,n.y,n.race,{face:1});textAt(n.name,n.x,n.y-39,12,'#f4d294');}});
 for(let d of loot)if(visible(d.x,d.y))drawables.push({y:d.y,fn:()=>drawLoot(d)});
 for(let e of enemies)if(visible(e.x,e.y))drawables.push({y:e.y,fn:()=>enemySprite(e)});
 drawTelegraphs();
 drawables.push({y:p.y,fn:drawPlayer});drawables.sort((a,b)=>a.y-b.y).forEach(d=>d.fn());
 for(let q of shots){circle(q.color,q.x,q.y,q.radius+2);circle('#ffffdc',q.x,q.y,q.radius*.5);}
 let darkness=nightAmount();if(darkness>0){ctx.fillStyle='rgba(18,19,56,'+(.34*darkness)+')';ctx.fillRect(cam.x,cam.y,canvas.width,canvas.height);let grad=ctx.createRadialGradient(p.x,p.y,25,p.x,p.y,210);grad.addColorStop(0,'rgba(246,219,168,.10)');grad.addColorStop(1,'rgba(246,219,168,0)');ctx.fillStyle=grad;ctx.fillRect(p.x-210,p.y-210,420,420);}
 }else {drawInterior();sprite(310,158,'dwarf',{armor:'#a7aeb0',weapon:'#d2c4a9'});textAt('Кузнец',310,120,13,'#f1ce94');drawPlayer();}
 for(let e of effects){ctx.globalAlpha=clamp(e.life/e.max,0,1);if(e.text)textAt(e.text,e.x,e.y,13,e.color);else{ctx.strokeStyle=e.color;ctx.lineWidth=3;ctx.beginPath();ctx.arc(e.x,e.y,e.r*(1-e.life/e.max*.4),e.angle===undefined?0:e.angle-1.17,e.angle===undefined?Math.PI*2:e.angle+1.17);ctx.stroke();}ctx.globalAlpha=1;}
 ctx.restore();}
