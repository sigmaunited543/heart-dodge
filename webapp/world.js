'use strict';
// One contiguous mainland, surrounded by navigable sea; coordinates are independent of resolution.
const worldDecor=[],buildings=[],npcs=[],decorChunks=new Map(),CHUNK=480;
function seeded(seed){let n=seed>>>0;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
function mainland(x,y){if(x<0||x>MAIN_W||y<0||y>ZH)return false;let cx=clamp(x,COAST_R,MAIN_W-COAST_R),cy=clamp(y,COAST_R,ZH-COAST_R);return Math.hypot(x-cx,y-cy)<=COAST_R;}
function islandAt(x,y){return ISLANDS.find(i=>((x-i.x)/i.rx)**2+((y-i.y)/i.ry)**2<=1)||null;}
function land(x,y){return mainland(x,y)||!!islandAt(x,y);}
function surfaceAt(x,y){return mainland(x,y)?'mainland':islandAt(x,y)?.id||'sea';}
function zoneAt(x,y){if(mainland(x,y))return clamp(Math.floor(x/STRIDE),0,3);return islandAt(x,y)?.zone??-1;}
function inRect(x,y,b,m=0){return x>b.x-m&&x<b.x+b.w+m&&y>b.y-m&&y<b.y+b.h+m;}
function safeSpot(x,y){let i=zoneAt(x,y);if(i<0||!mainland(x,y))return false;return Math.hypot(x-(i*STRIDE+400),y-600)<280||DOCKS.some(d=>Math.hypot(x-d.x,y-d.y)<155);}
function waterWalkable(x,y){return x>WORLD_BOUNDS.left+30&&x<WORLD_BOUNDS.right-30&&y>WORLD_BOUNDS.top+30&&y<WORLD_BOUNDS.bottom-30&&[[x-18,y],[x+18,y],[x,y-18],[x,y+18]].every(a=>!land(...a));}
function walkable(x,y,e=null){if(interior!==null&&(!e||e===p))return x>=32&&x<=588&&y>=40&&y<=418&&!(y<126&&x>135&&x<485);if(e===p&&s?.sailing)return waterWalkable(x,y);let r=12;return [[x-r,y],[x+r,y],[x,y-r],[x,y+r]].every(a=>land(...a))&&!buildings.some(b=>inRect(x,y,b,r));}
function nearRoad(x,y){let lx=x%STRIDE;return Math.abs(y-600)<85||Math.abs(lx-400)<55&&y<650;}
function chunkKey(x,y){return Math.floor(x/CHUNK)+','+Math.floor(y/CHUNK);}
function addDecor(d){worldDecor.push(d);let k=chunkKey(d.x,d.y);if(!decorChunks.has(k))decorChunks.set(k,[]);decorChunks.get(k).push(d);}
function decorationsIn(x,y,w,h){let list=[];for(let a=Math.floor(x/CHUNK);a<=Math.floor((x+w)/CHUNK);a++)for(let b=Math.floor(y/CHUNK);b<=Math.floor((y+h)/CHUNK);b++)list.push(...(decorChunks.get(a+','+b)||[]));return list;}
function initWorld(){
 worldDecor.length=0;buildings.length=0;npcs.length=0;decorChunks.clear();
 for(let z=0;z<4;z++){
  let start=z*STRIDE,rand=seeded(640+z*773);
  buildings.push({z,x:start+300,y:355,w:200,h:145,name:ZONES[z].forge});
  npcs.push({z,x:start+490,y:670,name:['Эдгар','Лира','Торин','Страж Врат'][z],role:['elder','alchemist','soldier','gate'][z],race:['human','elf','dwarf','human'][z]});
  for(let i=0;i<1800;i++){let x=start+30+rand()*(ZW-60),y=30+rand()*(ZH-60);if(!mainland(x,y)||nearRoad(x,y)||safeSpot(x,y)||buildings.some(b=>inRect(x,y,b,35)))continue;let n=rand(),type=n<.42?'tree':n<.56?'stone':'grass';addDecor({z,x,y,t:type,v:rand(),id:'d'+z+'-'+i});}
  // Dense and fairly evenly spaced resource nodes. No need to grind monsters for materials.
  for(let i=0;i<360;i++){let x=start+90+rand()*(ZW-180),y=90+rand()*(ZH-180);if(!mainland(x,y)||safeSpot(x,y)||nearRoad(x,y)||buildings.some(b=>inRect(x,y,b,60)))continue;let kinds=['wood','stone','ore','fiber','berries','herb'],t=kinds[i%kinds.length];addDecor({z,x,y,t,v:rand(),resource:true,id:'r'+z+'-'+i});}
  // Starter materials are deliberately accessible near each town.
  for(let i=0;i<24;i++){let angle=i*Math.PI/12,r=335+i%3*65,x=start+400+Math.cos(angle)*r,y=600+Math.sin(angle)*r;if(!mainland(x,y)||nearRoad(x,y))continue;addDecor({z,x,y,t:['wood','stone','fiber','berries','herb','ore'][Math.floor(i/2)%6],v:rand(),resource:true,id:'starter'+z+'-'+i});}
 }
 for(let d of DOCKS){let z=zoneAt(d.x,d.y);npcs.push({z,x:d.x+45,y:d.y+14,name:d.captain,race:'human',dock:d});for(let i=0;i<4;i++){let x=d.x+90+i*42,y=d.y;addDecor({z,x,y,t:'fish',id:'fish'+d.id+i,resource:true,v:.6});}}
 for(let i of ISLANDS){let rand=seeded(i.id.split('').reduce((a,c)=>a+c.charCodeAt(0),100));for(let j=0;j<175;j++){let x=i.x+(rand()*2-1)*i.rx,y=i.y+(rand()*2-1)*i.ry;if(islandAt(x,y)!==i||Math.hypot(x-i.x,y-i.y)<75||Math.hypot(x-i.landX,y-i.landY)<90)continue;let t=j%7===0?['wood','stone','fiber','berries','ore'][j%5]:rand()<.47?'tree':'grass';addDecor({z:i.zone,x,y,t,v:rand(),id:'island'+i.id+j,resource:!['tree','grass'].includes(t)});}}
}
function nearInteract(){
 if(interior!==null){if(dist(p,{x:310,y:158})<100)return {kind:'smith',name:'Кузнец — открыть лавку'};if(dist(p,{x:310,y:403})<65)return {kind:'exit',name:'Выйти из кузницы'};return null;}
 if(s?.sailing){let d=[...DOCKS,...ISLANDS].find(d=>dist(p,{x:d.waterX,y:d.waterY})<155);return d?{kind:'land',d,name:'Причалить: '+d.name}:null;}
 let i=islandAt(p.x,p.y);if(i){if(dist(p,{x:i.landX,y:i.landY})<90)return {kind:'island',i,name:'Вернуться к кораблю'};if(dist(p,i)<85)return {kind:'treasure',i,name:'Сундук с сокровищем'};}
 let d=DOCKS.find(d=>dist(p,d)<105||dist(p,{x:d.x+45,y:d.y+14})<78);if(d)return {kind:'dock',d,name:d.captain};
 if(s?.village&&dist(p,s.village)<105)return {kind:'village',name:'Ратуша: '+s.village.name};
 let b=buildings.find(b=>dist(p,{x:b.x+b.w/2,y:b.y+b.h+16})<72);if(b)return {kind:'enter',name:'Войти: '+b.name,b};
 let n=npcs.find(n=>!n.dock&&dist(p,n)<70);if(n)return {kind:'npc',name:'Поговорить: '+n.name,n};
 let r=decorationsIn(p.x-100,p.y-100,200,200).filter(d=>d.resource&&resourceReady(d)&&dist(p,d)<87).sort((a,b)=>dist(p,a)-dist(p,b))[0];if(r)return {kind:'resource',d:r,name:'Собрать: '+ITEMS[r.t].name};
 return null;
}
function moveEntity(e,dx,dy){if(walkable(e.x+dx,e.y,e))e.x+=dx;if(walkable(e.x,e.y+dy,e))e.y+=dy;}
function fill(c,x,y,w,h){ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),Math.ceil(w),Math.ceil(h));}
function circle(c,x,y,r){ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
function textAt(t,x,y,size=12,color='#e7e1ca'){ctx.font='600 '+size+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.strokeStyle='#132226dd';ctx.lineWidth=3;ctx.strokeText(t,x,y);ctx.fillStyle=color;ctx.fillText(t,x,y);}
function visible(x,y,m=155){return x>=cam.x-m&&x<=cam.x+view.w+m&&y>=cam.y-m&&y<=cam.y+view.h+m;}
function rectVisible(x,y,w,h){return x+w>=cam.x&&x<=cam.x+view.w&&y+h>=cam.y&&y<=cam.y+view.h;}
function ellipse(c,x,y,rx,ry,angle=0){ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(x,y,rx,ry,angle,0,Math.PI*2);ctx.fill();}
function sunShadow(x,y,r,h=1){if(settings.shadows===false)return;if(settings.quality==='low'){ellipse('#15272250',x,y+5,r,r*.35);return;}let t=dayTime(),angle=t*Math.PI*2,dx=Math.sin(angle)*r*h,dy=Math.cos(angle)*r*h*.45;ellipse('#142c2848',x+dx*.5,y+dy*.5+4,r*1.35,r*.44,Math.atan2(dy,dx));ellipse('#0b222645',x,y+5,r*.7,r*.22);}
const treeCache=new Map();
function treeFrame(z,v,se){let variant=Math.floor(v*5),key=[z,variant,se,settings.quality].join('/');if(treeCache.has(key))return treeCache.get(key);let cv=document.createElement('canvas');cv.width=184;cv.height=208;let c=cv.getContext('2d');c.scale(2,2);let rnd=seeded(81+z*88+variant*13),pal=SEASONS[se].leaf,leaf=z===3&&se!==3?['#55436e','#80629b','#ae86b5']:pal;
 function el(col,x,y,rx,ry){c.fillStyle=col;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();}
 c.fillStyle='#372f27';c.fillRect(41,49,12,48);c.fillStyle='#816044';c.fillRect(44,49,6,46);c.fillStyle='#b38d62';c.fillRect(45,69,2,23);
 // Layered canopy with small hand-painted foliage clusters.
 let clusters=[[46,27,25,24],[25,43,21,21],[65,43,24,24],[40,52,28,24],[61,25,20,19],[32,20,19,17]];
 for(let [x,y,rx,ry] of clusters)el('#203a35',x,y,rx+2,ry+2);
 for(let [x,y,rx,ry] of clusters){el(leaf[0],x,y,rx,ry);el(leaf[1],x-3,y-5,rx*.83,ry*.78);el(leaf[2],x-7,y-9,rx*.56,ry*.5);}
 for(let j=0;j<(settings.quality==='low'?40:settings.quality==='medium'?85:135);j++){let q=clusters[Math.floor(rnd()*clusters.length)],a=rnd()*Math.PI*2,r=Math.sqrt(rnd())*.79,x=q[0]+Math.cos(a)*q[2]*r,y=q[1]+Math.sin(a)*q[3]*r;let col=j%6===0?leaf[2]:j%3===0?leaf[0]:leaf[1];el(col,x,y,1+rnd()*3,1+rnd()*2);}
 if(se===0)for(let j=0;j<16;j++){let a=rnd()*Math.PI*2,rr=13+rnd()*24;el('#eac3bf',46+Math.cos(a)*rr,38+Math.sin(a)*rr,2,2);}
 if(se===3)for(let j=0;j<10;j++){let q=clusters[j%clusters.length];el('#e0edf1',q[0]-3+rnd()*7,q[1]-q[3]*.52,q[2]*.55,q[3]*.22);}
 treeCache.set(key,cv);if(treeCache.size>80)treeCache.delete(treeCache.keys().next().value);return cv;}
function tree(d,z){let k=.72+d.v*.65,size=90*k;sunShadow(d.x,d.y,26*k,1.9);ctx.save();if(d.y>=p.y-5&&dist(d,p)<115)ctx.globalAlpha=.48;
 if(z===2&&d.t==='tree'&&d.v<.36&&seasonIndex()!==3){ctx.translate(d.x,d.y);ctx.scale(k,k);shape(ctx,'#665548',[[-8,4],[-5,-64],[3,-74],[8,3]]);poly(ctx,'#977c61',[[-4,-61],[-2,-67],[2,-16],[-2,-7]]);shape(ctx,'#69584c',[[-2,-40],[-24,-56],[-31,-70],[-22,-61],[6,-46]]);shape(ctx,'#615348',[[1,-39],[22,-49],[29,-66],[31,-55],[9,-33]]);}
 else if(z===3&&d.t==='tree'&&d.v<.25){ctx.translate(d.x,d.y);ctx.scale(k,k);shape(ctx,'#856ba8',[[-18,4],[-30,-33],[-14,-54],[0,-30],[6,-70],[26,-51],[31,-12],[21,7]]);poly(ctx,'#c7a6dd',[[6,-65],[23,-49],[16,-14],[6,-2]]);poly(ctx,'#a883bd',[[-15,-50],[-24,-32],[-8,-5],[-5,-31]]);}
 else ctx.drawImage(treeFrame(z,d.v,seasonIndex()),Math.round(d.x-size/2),Math.round(d.y-size*.98),size,size*1.13);ctx.restore();}
function rock(d,ore=false){let {x,y,v}=d,k=.7+v*.45;sunShadow(x,y,13*k,.65);ctx.save();ctx.translate(x,y);ctx.scale(k,k);shape(ctx,ore?'#697785':'#85918c',[[-20,3],[-13,-17],[4,-23],[20,-11],[23,5],[6,11],[-12,9]]);poly(ctx,ore?'#aab8ca':'#b8c5bb',[[-11,-14],[4,-19],[14,-10],[3,-5],[-10,-4]]);if(ore){for(let j=0;j<4;j++)circle('#d5c6e7',-9+j*6,-9+(j%2)*5,2.5);}ctx.restore();}
function decoration(d){let {x,y,v,t,z}=d;if(s?.village&&dist(d,s.village)<112)return;if(t==='tree'||t==='wood'){if(t==='wood'&&!resourceReady(d)){fill('#66503a',x-8,y-7,16,10);return;}tree(d,z);}else if(t==='stone'||t==='ore'){rock(d,t==='ore');}else if(t==='fish'){if(resourceReady(d)){ellipse('#b5dae0',x,y,16,5);textAt('≈',x,y-7,14,'#ddf5f8');}}else{let c=currentSeason().leaf[1],hi=currentSeason().leaf[2];if(t==='grass'){if(settings.quality==='low'&&v<.5)return;for(let i=0;i<5;i++){let xx=x+(i-2)*3;fill(c,xx,y-i%3*3,2,5+i%2*4);fill(hi,xx+1,y-i%3*3,1,3);}if(v>.8)circle(currentSeason().detail,x,y-6,2.5);}
 else if(resourceReady(d)){for(let j=0;j<7;j++){let a=j*.95;ellipse(c,x+Math.cos(a)*8,y+Math.sin(a)*4-4,9,4,a);}for(let j=0;j<4;j++)circle(ITEMS[t].color,x+(j-1.5)*5,y-(j%2)*4-7,3);}}
 if(d.resource&&resourceReady(d)&&dist(d,p)<150){textAt(ITEMS[t].icon||'✦',x,y-25,12,'#ffecb3');}}
function roundedPath(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.quadraticCurveTo(x+w,y,x+w,y+r);ctx.lineTo(x+w,y+h-r);ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);ctx.lineTo(x+r,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-r);ctx.lineTo(x,y+r);ctx.quadraticCurveTo(x,y,x+r,y);ctx.closePath();}
function groundShape(i=null){if(i){ctx.beginPath();ctx.ellipse(i.x,i.y,i.rx,i.ry,0,0,Math.PI*2);}else{ctx.beginPath();ctx.moveTo(COAST_R,0);ctx.lineTo(MAIN_W-COAST_R,0);ctx.arcTo(MAIN_W,0,MAIN_W,COAST_R,COAST_R);ctx.lineTo(MAIN_W,ZH-COAST_R);ctx.arcTo(MAIN_W,ZH,MAIN_W-COAST_R,ZH,COAST_R);ctx.lineTo(COAST_R,ZH);ctx.arcTo(0,ZH,0,ZH-COAST_R,COAST_R);ctx.lineTo(0,COAST_R);ctx.arcTo(0,0,COAST_R,0,COAST_R);ctx.closePath();}}
function shoreline(i=null){groundShape(i);ctx.lineWidth=48;ctx.strokeStyle='#3f8690';ctx.stroke();ctx.lineWidth=23;ctx.strokeStyle='#72afac';ctx.stroke();ctx.lineWidth=13;ctx.strokeStyle='#b9bc8b';ctx.stroke();}
function drawSea(){let grd=ctx.createLinearGradient(cam.x,cam.y,cam.x+view.w,cam.y+view.h);grd.addColorStop(0,'#1d5368');grd.addColorStop(1,'#153d5b');ctx.fillStyle=grd;ctx.fillRect(cam.x,cam.y,view.w,view.h);let t=performance.now()/800,step=settings.quality==='low'?80:52;for(let x=Math.floor(cam.x/step)*step;x<cam.x+view.w+step;x+=step)for(let y=Math.floor(cam.y/44)*44;y<cam.y+view.h+44;y+=44){let n=Math.abs(Math.sin(x*.021+y*.033)*9023)%1;ctx.strokeStyle=n>.83?'#9dd2d14c':'#5897b34b';ctx.lineWidth=n>.83?2:1.3;ctx.beginPath();ctx.moveTo(x+n*29,y+Math.sin(t+n*12)*3);ctx.quadraticCurveTo(x+15+n*29,y-4+Math.sin(t+n*12)*3,x+25+n*29,y+Math.sin(t+n*12)*3);ctx.stroke();}if(s?.sailing&&stormAt(p.x,p.y)){let g=ctx.createRadialGradient(p.x,p.y,25,p.x,p.y,350);g.addColorStop(0,'#43526b75');g.addColorStop(1,'#1a2e3c00');ctx.fillStyle=g;ctx.fillRect(p.x-350,p.y-350,700,700);}}
function groundTexture(){let se=currentSeason(),spacing=settings.quality==='low'?64:34,minX=Math.floor(cam.x/spacing)*spacing,minY=Math.floor(cam.y/spacing)*spacing;
 for(let x=Math.floor(cam.x/150)*150;x<cam.x+view.w+150;x+=150)for(let y=Math.floor(cam.y/150)*150;y<cam.y+view.h+150;y+=150){let n=Math.abs(Math.sin(x*.019+y*.068)*8573)%1;if(n<.45){ellipse('#283e3217',x+n*95,y+48,25+n*50,15+n*27,n*3);ellipse('#f0d7a014',x+70,y+n*80,31+n*35,12+n*20,n);}}
 for(let x=minX;x<cam.x+view.w+spacing;x+=spacing)for(let y=minY;y<cam.y+view.h+spacing;y+=spacing){let n=Math.abs(Math.sin(x*.037+y*.059)*9273)%1,ox=(n*127)%spacing,oy=(n*269)%spacing;
  if(n<.40){ellipse('#142c251a',x+ox,y+oy,3+n*15,1+n*5,n*7);if(settings.quality!=='low')fill('#f5e8ac20',x+ox+6,y+oy+6,3,2);}
  else {fill(se.light+'4c',x+ox,y+oy,2,3);fill(se.light+'32',x+ox+3,y+oy-3,2,7);if(n>.95)circle(se.detail+'a0',x+ox+7,y+oy-4,2);}
 }}
function drawGround(){drawSea();let pal=currentSeason().grass;if(rectVisible(-60,-60,MAIN_W+120,ZH+120)){
 shoreline();ctx.save();groundShape();ctx.clip();for(let z=0;z<4;z++)fill(pal[z],z*STRIDE,0,STRIDE,ZH);for(let z=1;z<4;z++)if(rectVisible(z*STRIDE-190,0,380,ZH)){let g=ctx.createLinearGradient(z*STRIDE-190,0,z*STRIDE+190,0);g.addColorStop(0,pal[z-1]);g.addColorStop(1,pal[z]);ctx.fillStyle=g;ctx.fillRect(z*STRIDE-190,0,380,ZH);}groundTexture();
 ctx.strokeStyle='#65664b';ctx.lineWidth=71;ctx.beginPath();ctx.moveTo(0,600);ctx.lineTo(MAIN_W,600);ctx.stroke();ctx.strokeStyle=seasonIndex()===3?'#b7b2a1':'#ac9871';ctx.lineWidth=55;ctx.stroke();for(let z=0;z<4;z++){let x=z*STRIDE+400;if(!visible(x,600,240))continue;fill('#746b51',x-34,340,68,260);fill(seasonIndex()===3?'#b7b2a1':'#b19e75',x-26,340,52,260);textAt(ZONES[z].name,x-80,549,14,'#efe0b0');}
 for(let x=Math.floor(cam.x/49)*49;x<cam.x+view.w;x+=49){fill('#d4c19950',x,581+(Math.floor(x/49)%3)*8,9,3);fill('#746e55',x+12,620,6,2);}ctx.restore();
 }
 for(let i of ISLANDS)if(rectVisible(i.x-i.rx-60,i.y-i.ry-60,i.rx*2+120,i.ry*2+120)){shoreline(i);ctx.save();groundShape(i);ctx.clip();fill('#c1b07e',i.x-i.rx,i.y-i.ry,i.rx*2,i.ry*2);ellipse(pal[i.zone],i.x,i.y,i.rx-27,i.ry-27);groundTexture();ctx.restore();}
}
function drawPier(d,landSide=true){let x=d.x??d.landX,y=d.y??d.landY,wx=d.waterX,wy=d.waterY;ctx.save();ctx.translate(x,y);let a=Math.atan2(wy-y,wx-x),len=Math.hypot(wx-x,wy-y);ctx.rotate(a);fill('#17383870',0,-24,len+20,48);for(let j=0;j<len+10;j+=10){fill(j%20?'#987b51':'#ad8d5c',j,-20,9,40);fill('#6d563d',j+1,-22,2,43);}fill('#d9b685',0,-23,len+12,4);fill('#806040',0,19,len+12,4);for(let j=0;j<len+10;j+=40){fill('#614832',j,-27,7,10);fill('#614832',j,16,7,10);}ctx.restore();}
function drawShip(x,y,angle,lv=1,skin="default"){let k=1+(lv-1)*.18,t=performance.now()/280;ctx.save();ctx.translate(x,y+Math.sin(t)*1.8);ctx.rotate(angle||0);ctx.scale(k,k);ellipse('#c4e7df45',-33,0,18,14);ellipse('#122c405e',0,5,39,20);shape(ctx,'#765039',[[-35,-15],[15,-21],[39,0],[16,21],[-35,15],[-40,0]]);poly(ctx,'#b98d56',[[-31,-11],[15,-16],[32,0],[15,16],[-31,11]]);for(let j=-27;j<25;j+=8)fill('#73563e',j,-10,2,20);fill('#503d34',-5,-24,5,46);poly(ctx,({azure:'#83c7e9',crimson:'#db7b7f',golden:'#f4d184'})[skin]||(lv===3?'#d9b96c':'#ede7d4'),[[-4,-27],[-4,27],[21,12],[29,0],[21,-12]]);poly(ctx,'#b8c8c0',[[-4,-27],[-4,27],[10,14],[18,0],[10,-14]]);fill('#614834',-6,-30,4,60);poly(ctx,'#ad534d',[[-6,-30],[-24,-26],[-6,-21]]);ctx.restore();}
function house(x,y,k=1,roof='#916951',label=''){ctx.save();ctx.translate(x,y);ctx.scale(k,k);sunShadow(8,4,44,1.2);fill('#5e4d3e',-39,-38,78,43);fill('#ac9370',-36,-34,72,37);for(let xx=-33;xx<36;xx+=13)fill('#887153',xx,-30,2,32);shape(ctx,roof,[[-47,-35],[0,-72],[47,-35],[38,-29],[-38,-29]]);poly(ctx,ink(roof,30),[[-45,-35],[0,-69],[2,-57],[-33,-35]]);for(let j=0;j<4;j++)fill(ink(roof,-25),-20-j*6,-54+j*7,40+j*12,2);fill('#544437',-8,-22,16,24);fill('#e6c782',-27,-25,12,12);fill('#5c695d',-25,-23,8,8);fill('#e6c782',17,-25,12,12);fill('#5c695d',19,-23,8,8);if(seasonIndex()===3)poly(ctx,'#dbe5e7',[[-43,-38],[0,-70],[43,-38],[18,-44],[0,-61],[-21,-42]]);if(label)textAt(label,0,-80,10,'#fff0c1');ctx.restore();}
function drawVillage(v){let {x,y,level,buildings:b}=v;ellipse('#b9a17070',x,y,155+level*16,126+level*12);house(x,y,1.3+level*.1,'#a46b48',v.name+' · '+level);let spots=[[-95,-25],[95,-25],[-95,95],[95,95],[-155,42],[155,42],[-45,130],[45,130]];for(let j=0;j<Math.min(b.houses,5);j++)house(x+spots[j][0],y+spots[j][1],.78,'#876a59');if(b.well){ellipse('#4b5150',x+55,y+45,20,12);ellipse('#adb8ad',x+55,y+42,19,10);ellipse('#538b98',x+55,y+41,13,6);}if(b.farm){for(let j=0;j<6;j++){fill('#76563a',x-80+j*12,y+62,9,36);for(let q=0;q<4;q++)circle(currentSeason().leaf[2],x-75+j*12,y+64+q*9,3);}}if(b.workshop)house(x+155,y+42,.85,'#515964','Мастерская');if(b.tavern)house(x-155,y+42,.8,'#95634e','Таверна');if(b.barracks)house(x+85,y+128,.92,'#455c69','Казармы');
 let t=performance.now()/1700;for(let j=0;j<Math.min(v.pop,9);j++){let a=j*2.39+t*.32,rr=85+20*(j%3),xx=x+Math.cos(a)*rr,yy=y+Math.sin(a)*rr;sprite(xx,yy,['human','elf','dwarf'][j%3],{scale:.53,face:Math.sin(a)>0?1:-1,phase:t*5});}for(let j=0;j<Math.min(v.army,5);j++){let a=j*1.26+t*.55;sprite(x+Math.cos(a)*142,y+Math.sin(a)*108,'human',{scale:.65,armor:'#778d9e',weapon:{type:'sword',color:'#c4d2da'},shield:true,phase:t*6});}}
function drawTreasure(i){let got=s?.treasures.includes(i.id);sunShadow(i.x,i.y,21,.5);fill('#382a24',i.x-23,i.y-16,46,26);fill(got?'#645952':'#ae7742',i.x-20,i.y-13,40,20);fill('#d5b16b',i.x-20,i.y-15,40,4);fill('#cfad69',i.x-14,i.y-15,4,24);fill('#cfad69',i.x+10,i.y-15,4,24);fill('#f1d390',i.x-4,i.y-7,8,8);textAt(got?'Пустой сундук':'Сокровище',i.x,i.y-31,13,'#fee2a1');}
function forge(b){let {x,y,w,h}=b;fill('#172b2c70',x-8,y+7,w+20,h+13);fill('#816d58',x,y+40,w,h-40);fill('#9a8366',x+5,y+46,w-10,h-50);for(let i=0;i<w;i+=25){fill('#705e4f',x+i,y+43,2,h-44);}fill('#342f2c',x+79,y+88,42,57);fill('#b89c73',x+84,y+93,32,49);fill('#372d25',x+88,y+100,24,45);fill('#654b38',x+91,y+104,17,41);fill('#eec07c',x+12,y+88,27,25);fill('#342f2c',x+16,y+91,19,19);fill('#e5b46d',x+20,y+94,11,13);fill('#eec07c',x+160,y+88,27,25);fill('#342f2c',x+164,y+91,19,19);fill('#e5b46d',x+168,y+94,11,13);
 for(let i=0;i<5;i++){fill(i%2?'#695251':'#795b58',x-14+i*10,y+8-i*10,w+28-i*20,24);}
 fill('#b4a296',x+145,y-32,21,30);fill('#776c70',x+142,y-34,27,7);fill('#cfb484',x+55,y+62,90,20);fill('#544334',x+58,y+65,84,14);textAt('КУЗНИЦА',x+100,y+72,10,'#f1d59d');textAt('⚒',x+100,y+153,17,'#e5bf7c');}
function drawInterior(){
 fill('#182a2d',0,0,620,450);fill('#4d4942',18,24,584,408);fill('#665f50',30,38,560,380);
 for(let x=32;x<590;x+=32)for(let y=40;y<418;y+=32){fill('#504d43',x,y,30,30);fill('#716b59',x,y,29,1);}
 fill('#3c3a36',18,24,584,55);fill('#8c7561',25,35,570,13);fill('#a98c65',135,83,350,48);fill('#68543c',136,125,349,12);
 fill('#332c28',48,60,60,67);fill('#c96843',59,81,37,35);fill('#f5b86b',65,94,24,18);fill('#dcd1b1',525,90,44,10);fill('#7d8a85',531,100,30,22);
 fill('#302e2a',287,417,46,15);textAt('ВЫХОД',310,398,11,'#e9cc93');
 textAt(ZONES[interior].forge,310,55,18,'#e8c99a');
}
function drawLoot(d){let a=performance.now()/450;ctx.save();ctx.globalAlpha=.22+.12*Math.sin(a);circle(ITEMS[d.type].color,d.x,d.y,15);ctx.restore();fill('#26383b',d.x-6,d.y-5,12,13);fill(ITEMS[d.type].color,d.x-4,d.y-6,8,12);fill('#eadbc5',d.x-2,d.y-11,4,5);textAt('✧',d.x,d.y-20,12,'#f6d69d');}
function weather(){if(settings.particles===false)return;if(settings.quality==='low'||interior!==null)return;let se=seasonIndex();if(se!==0&&se!==2&&se!==3)return;let count=settings.quality==='high'?65:30,t=performance.now()/1000;for(let i=0;i<count;i++){let x=cam.x+((i*113.17+t*(se===3?14:22))%view.w),y=cam.y+((i*61.47+t*(se===3?33:15))%view.h);if(se===3)circle('#eff7f0a8',x,y,1.5+i%3*.55);else if(se===2&&land(x,y))ellipse('#dca76f9d',x,y,3.8,1.8,t+i);else if(se===0&&land(x,y))circle('#eacac580',x,y,1.6);}}
function drawWorld(){ctx.setTransform(canvas.width/view.w,0,0,canvas.height/view.h,0,0);ctx.clearRect(0,0,view.w,view.h);ctx.save();ctx.translate(-Math.floor(cam.x),-Math.floor(cam.y));
 if(interior===null){drawGround();const drawables=[];
 for(let b of buildings)if(rectVisible(b.x-40,b.y-50,b.w+80,b.h+80))drawables.push({y:b.y+b.h,fn:()=>{sunShadow(b.x+b.w/2,b.y+b.h,b.w*.45,1.2);forge(b);}});
 for(let d of decorationsIn(cam.x-160,cam.y-160,view.w+320,view.h+320))if(visible(d.x,d.y))drawables.push({y:d.y,fn:()=>decoration(d)});
 for(let d of DOCKS)if(visible(d.x,d.y,230)){drawPier(d);textAt(d.name,d.x,d.y-42,13,'#f4db9e');}
 for(let i of ISLANDS){if(visible(i.landX,i.landY,190)){drawPier({...i,x:i.landX,y:i.landY});textAt(i.name,i.landX,i.landY-35,12,'#f4db9e');}if(visible(i.x,i.y))drawables.push({y:i.y,fn:()=>drawTreasure(i)});}
 for(let n of npcs)if(visible(n.x,n.y))drawables.push({y:n.y,fn:()=>{sprite(n.x,n.y,n.race,{face:1,armor:n.dock?'#476f81':null});textAt(n.name,n.x,n.y-83,12,'#f4d294');}});
 for(let v of onlineVillages())if(visible(v.x,v.y,310))drawables.push({y:v.y+30,fn:()=>drawVillage(v)});
 if(s?.village&&visible(s.village.x,s.village.y,310))drawables.push({y:s.village.y+30,fn:()=>drawVillage(s.village)});
 for(let d of loot)if(visible(d.x,d.y))drawables.push({y:d.y,fn:()=>drawLoot(d)});
 for(let e of enemies)if(visible(e.x,e.y))drawables.push({y:e.y,fn:()=>{enemySprite(e);if(settings.rareMarkers)textAt(["○","◇","△","☆","✦"][e.r],e.x,e.y-100,16,"#fff");if(e.islandBoss)textAt("PHASE "+(e.bossPhase||1)+"/3",e.x,e.y-116,13,"#fff0c1");}});
 for(let r of onlinePlayers())if(visible(r.x,r.y))drawables.push({y:r.y,fn:()=>{if(r.sailing)drawShip(r.x,r.y,r.angle,r.ship,r.shipSkin);else sprite(r.x,r.y,r.race,{face:r.face,phase:r.phase||0,armor:ARMORS[r.armor]?.color,weapon:WEAPONS[r.weapon],attack:r.attack||null});textAt(r.name+' · '+r.level,r.x,r.y-85,12,'#9de7f5');}});
 if(networkActive()&&netRoom==="arena"){ctx.strokeStyle="#f1ce9480";ctx.lineWidth=4;ctx.strokeRect(1150,850,440,340);}drawTelegraphs();
 drawables.push({y:p.y,fn:()=>s?.sailing?drawShip(p.x,p.y,p.angle,s.ship,s.shipSkin):drawPlayer()});drawables.sort((a,b)=>a.y-b.y).forEach(d=>d.fn());
 for(let q of shots)if(visible(q.x,q.y))drawShot(q);
 let darkness=nightAmount();if(darkness>0){ctx.fillStyle='rgba(18,19,56,'+(.34*darkness)+')';ctx.fillRect(cam.x,cam.y,view.w,view.h);if(settings.quality!=='low'){let grad=ctx.createRadialGradient(p.x,p.y,25,p.x,p.y,230);grad.addColorStop(0,'rgba(246,219,168,.14)');grad.addColorStop(1,'rgba(246,219,168,0)');ctx.fillStyle=grad;ctx.fillRect(p.x-230,p.y-230,460,460);}}
 weather();
 }else {fill('#192a2e',cam.x,cam.y,view.w,view.h);drawInterior();sprite(310,158,'dwarf',{armor:'#a7aeb0',weapon:'#d2c4a9'});textAt('Кузнец',310,75,13,'#f1ce94');drawPlayer();}
 for(let e of effects){ctx.globalAlpha=clamp(e.life/e.max,0,1);if(e.text)textAt(e.text,e.x,e.y,13,e.color);else if(e.kind)drawCombatEffect(e);else{ctx.strokeStyle=e.color;ctx.lineWidth=3;ctx.beginPath();ctx.arc(e.x,e.y,e.r*(1-e.life/e.max*.4),e.angle===undefined?0:e.angle-1.17,e.angle===undefined?Math.PI*2:e.angle+1.17);ctx.stroke();}ctx.globalAlpha=1;}
 ctx.restore();}
