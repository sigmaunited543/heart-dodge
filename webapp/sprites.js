'use strict';
// Hand-authored 256×256 illustrated pixel-art frames, cached by race, armour, pose and frame.
// World collision is independent of sprite resolution. Feet stay anchored to the map.
const SPRITE_SIZE=256, spriteCache=new Map();
const OUT='#202a30';
function ink(hex,amount){let n=parseInt(hex.slice(1),16);return '#'+[n>>16&255,n>>8&255,n&255].map(v=>clamp(v+amount,0,255).toString(16).padStart(2,'0')).join('');}
function px(c,col,x,y,w,h){c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));}
function poly(c,col,pts){c.fillStyle=col;c.beginPath();for(let i=0;i<pts.length;i++){let [x,y]=pts[i];if(i)c.lineTo(Math.round(x),Math.round(y));else c.moveTo(Math.round(x),Math.round(y));}c.closePath();c.fill();}
function shape(c,col,pts){
 poly(c,OUT,pts);let cx=pts.reduce((a,p)=>a+p[0],0)/pts.length,cy=pts.reduce((a,p)=>a+p[1],0)/pts.length,inside=pts.map(([x,y])=>[x+(cx-x)*.12,y+(cy-y)*.12]);
 let minX=Math.min(...pts.map(p=>p[0])),maxX=Math.max(...pts.map(p=>p[0])),minY=Math.min(...pts.map(p=>p[1])),maxY=Math.max(...pts.map(p=>p[1])),g=c.createLinearGradient(minX,minY,maxX+.1,maxY+.1);g.addColorStop(0,ink(col,24));g.addColorStop(.42,col);g.addColorStop(1,ink(col,-24));poly(c,g,inside);
}
function frameCanvas(key,draw){if(spriteCache.has(key))return spriteCache.get(key);let cv=document.createElement('canvas');cv.width=cv.height=SPRITE_SIZE;let c=cv.getContext('2d');c.imageSmoothingEnabled=false;c.save();c.scale(2,2);draw(c);c.restore();detailFrame(c,key);if(spriteCache.size>=180)spriteCache.delete(spriteCache.keys().next().value);spriteCache.set(key,cv);return cv;}
// Native-pixel cloth/skin texture and subtle light rim, without upscaling a bitmap.
function detailFrame(c,key){
 let img=c.getImageData(0,0,256,256),data=img.data,copy=new Uint8ClampedArray(data);let seed=key.split('').reduce((a,b)=>a+b.charCodeAt(0),0);
 for(let y=1;y<255;y++)for(let x=1;x<255;x++){let k=(y*256+x)*4;if(copy[k+3]<220)continue;let n=((x*43+y*71+seed*19)^(x*y*3))%17,shade=n<3?-7:n>14?9:0;
  if(copy[k-4+3]<64||copy[k-1024+3]<64)shade+=9;if(copy[k+4+3]<64||copy[k+1024+3]<64)shade-=7;
  if(shade)for(let ch=0;ch<3;ch++)data[k+ch]=clamp(copy[k+ch]+shade,0,255);
 }c.putImageData(img,0,0);
}
const ENEMY_LOOK={
 pirate:{skin:'#c69b81',hair:'#50382e',cloth:'#6d3e48',accent:'#e1bc70',hood:true},
 pirateArcher:{skin:'#d7aa82',hair:'#47372b',cloth:'#4f6c71',accent:'#d8ba87',hood:true},
 raider:{skin:'#c29b79',hair:'#523934',cloth:'#865d48',accent:'#deb37d',hood:true},
 archer:{skin:'#e0bd8e',hair:'#493d31',cloth:'#507950',accent:'#bbd287',hood:true},
 guard:{skin:'#b8b2a1',hair:'#434b51',cloth:'#899da7',accent:'#d8cfac',helmet:true},
 mage:{skin:'#bba4cd',hair:'#44314b',cloth:'#77519e',accent:'#e5b7f4',hood:true,robe:true},
 tideBoss:{skin:'#83c8c0',hair:'#2b505c',cloth:'#245c6c',accent:'#8ff3dd',crown:true,robe:true},
 emberBoss:{skin:'#c58a72',hair:'#63352d',cloth:'#703b32',accent:'#ffc17e',crown:true,robe:true},
 frostBoss:{skin:'#b5d6e5',hair:'#d4e5e9',cloth:'#395f8e',accent:'#c9f3ff',crown:true,robe:true},
 boss:{skin:'#bd94bb',hair:'#453451',cloth:'#513f73',accent:'#f2bf8d',crown:true,robe:true}
};
function characterFrame(id,armor,walk,pose,idle){
 return frameCanvas([id,armor,walk,pose,walk?0:idle%2].join('/'),c=>{
  let r=RACES[id]||ENEMY_LOOK[id]||RACES.human, dwarf=id==='dwarf',orc=id==='orc',elf=id==='elf',body=armor||r.cloth,metal=!!armor||r.helmet,
    width=orc?25:dwarf?23:19,headY=dwarf?29:19,bodyY=dwarf?59:54,
    stride=walk?Math.round(Math.sin((walk-1)*Math.PI/4)*9):0,bob=walk?Math.abs(Math.round(stride/4)):idle%2,
    lean=pose===1?-4:pose===2?5:0;
  c.save();c.translate(lean,-bob);
  // Cloak, boots and separate moving legs.
  shape(c,ink(body,-43),[[42,bodyY-2],[78,bodyY-3],[88,105],[71,112],[55,104],[31,111]]);
  poly(c,ink(body,-15),[[43,bodyY],[56,bodyY],[48,99],[36,106]]);
  if(r.robe){shape(c,body,[[44,77],[83,77],[94,116],[67,121],[31,116]]);poly(c,ink(body,27),[[53,82],[57,82],[51,116],[43,114]]);px(c,r.accent,54,110,19,4);}
  else for(let i=0;i<2;i++){let x=i?65:45,y=88+(i?stride:-stride);shape(c,ink(body,-35),[[x,79],[x+15,79],[x+17,y+18],[x,y+18]]);px(c,ink(body,-9),x+3,84,5,Math.max(3,y-78));shape(c,'#49464a',[[x-1,y+13],[x+16,y+13],[x+21,y+24],[x+20,y+28],[x-4,y+28]]);px(c,'#82715d',x+2,y+16,10,3);px(c,'#171e24',x-3,y+26,22,3);}
  let left=64-width,right=64+width;
  shape(c,body,[[left-6,bodyY+4],[54,bodyY-4],[75,bodyY-4],[right+6,bodyY+6],[right,83],[76,93],[50,93],[left,83]]);
  poly(c,ink(body,28),[[left,bodyY+7],[55,bodyY],[55,78],[left+3,84]]);
  poly(c,ink(body,-30),[[68,bodyY+1],[right,bodyY+7],[right-3,83],[70,88]]);
  if(metal){shape(c,ink(body,12),[[left+5,bodyY+5],[65,bodyY],[right-4,bodyY+5],[right-7,76],[65,82],[left+8,76]]);for(let y=bodyY+11;y<77;y+=6)px(c,ink(body,45),left+11,y,Math.max(8,2*width-22),2);}
  else{poly(c,r.accent,[[51,bodyY],[56,bodyY],[72,79],[67,85],[61,82]]);px(c,ink(r.accent,-30),52,bodyY+2,2,17);}
  // Fine seams, rivets, layered chest plates and a lit collar.
  if(metal){for(let j=0;j<3;j++){px(c,ink(body,42),left+8,bodyY+8+j*9,2,2);px(c,ink(body,42),right-10,bodyY+8+j*9,2,2);}poly(c,ink(body,31),[[56,bodyY+5],[64,bodyY+2],[72,bodyY+5],[64,bodyY+8]]);px(c,ink(body,-42),59,bodyY+17,10,2);}
  else{for(let j=0;j<5;j++){px(c,ink(body,35),left+4+j%2,bodyY+9+j*5,2,1);px(c,ink(body,-30),right-5,bodyY+9+j*5,2,2);}poly(c,ink(r.accent,35),[[52,bodyY+2],[64,bodyY-2],[76,bodyY+2],[64,bodyY+5]]);px(c,ink(r.accent,22),62,77,4,3);}
  px(c,'#453a34',left+2,83,2*width-4,8);px(c,ink(r.accent,13),59,83,12,8);px(c,'#514234',62,85,6,4);px(c,'#ad8864',left+8,91,9,10);
  // Arms and arm guards shift independently during each step / attack pose.
  for(let i=0;i<2;i++){let x=i?right-1:left-11,dy=i?(pose===1?-6:pose===2?-12:-stride*.55):stride*.55;
   shape(c,ink(body,i?13:-13),[[x,bodyY+3],[x+14,bodyY+6],[x+16,bodyY+23+dy],[x+6,bodyY+28+dy],[x-3,bodyY+17]]);
   px(c,ink(body,35),x+2,bodyY+8,8,4);
   shape(c,metal?ink(body,-8):'#6e594b',[[x+2,bodyY+21+dy],[x+14,bodyY+20+dy],[x+15,bodyY+32+dy],[x+2,bodyY+33+dy]]);
   shape(c,r.skin,[[x+3,bodyY+30+dy],[x+14,bodyY+30+dy],[x+16,bodyY+38+dy],[x+12,bodyY+42+dy],[x+3,bodyY+41+dy]]);
   px(c,ink(r.skin,25),x+5,bodyY+32+dy,6,4);
  }
  // Neck, head, ears, hair / helmet and facial features.
  px(c,ink(r.skin,-25),55,headY+29,20,13);
  let hw=orc?23:19,l=64-hw,rr=64+hw;
  if(elf){shape(c,r.skin,[[l+5,headY+17],[l-13,headY+8],[l-8,headY+27],[l+5,headY+31]]);shape(c,r.skin,[[rr-4,headY+18],[rr+12,headY+7],[rr+8,headY+26],[rr-2,headY+29]]);}
  else{shape(c,r.skin,[[l-4,headY+14],[l+4,headY+15],[l+3,headY+28],[l-5,headY+25]]);}
  shape(c,r.skin,[[l,headY+6],[l+8,headY],[rr-6,headY],[rr+2,headY+10],[rr+1,headY+27],[rr-7,headY+36],[l+8,headY+34],[l-2,headY+24]]);
  poly(c,ink(r.skin,-28),[[l+2,headY+11],[l+9,headY+13],[l+9,headY+30],[l+19,headY+34],[l+7,headY+32],[l+1,headY+25]]);
  px(c,ink(r.skin,25),65,headY+12,13,5);px(c,ink(r.skin,-19),74,headY+20,7,9);px(c,ink(r.skin,14),72,headY+20,6,6);
  if(r.hood||r.robe){shape(c,ink(body,-17),[[l-9,headY+21],[l-6,headY+2],[64,headY-11],[rr+7,headY+1],[rr+10,headY+27],[rr,headY+35],[rr-1,headY+11],[64,headY+3],[l+3,headY+14],[l+4,headY+33]]);poly(c,ink(body,30),[[l-3,headY+3],[64,headY-8],[rr+4,headY+5],[64,headY-1]]);}
  else if(r.helmet){shape(c,ink(body,10),[[l-5,headY+18],[l-4,headY+1],[l+6,headY-6],[rr-9,headY-6],[rr+6,headY+4],[rr+6,headY+30],[rr-4,headY+35],[rr-4,headY+16],[l+4,headY+16],[l+4,headY+30],[l-5,headY+26]]);px(c,'#d3d8d1',l+3,headY-1,2*hw-3,4);px(c,'#384a53',l+7,headY+18,2*hw-8,7);}
  else{shape(c,r.hair,[[l-3,headY+18],[l-6,headY+4],[l+2,headY-7],[rr-9,headY-9],[rr+5,headY-1],[rr+1,headY+11],[rr-11,headY+7],[l+12,headY+17],[l+8,headY+29],[l,headY+23]]);poly(c,ink(r.hair,29),[[l,headY+3],[l+9,headY-5],[rr-10,headY-6],[rr-5,headY-3],[l+11,headY+3],[l+4,headY+12]]);px(c,ink(r.hair,-17),l+3,headY+4,4,12);}
  px(c,OUT,65,headY+17,10,4);px(c,r.helmet?'#f2bb75':'#f6ead3',70,headY+17,4,2);px(c,ink(r.skin,-45),68,headY+28,12,2);
  if(dwarf){shape(c,r.hair,[[l+2,headY+20],[l+11,headY+32],[rr-3,headY+28],[rr+1,headY+39],[69,headY+50],[57,headY+47],[l+4,headY+36]]);for(let x=51;x<77;x+=7)px(c,ink(r.hair,25),x,headY+34,3,10);px(c,r.accent,62,headY+44,9,4);}
  if(orc){poly(c,'#eadfbe',[[l+7,headY+27],[l+10,headY+35],[l+14,headY+27]]);poly(c,'#eadfbe',[[rr-6,headY+26],[rr-9,headY+34],[rr-13,headY+27]]);}
  if(id.startsWith('pirate')){poly(c,'#a84f46',[[l-3,headY+1],[rr+4,headY+2],[rr+2,headY+8],[l,headY+9]]);px(c,'#e1a966',l+3,headY+3,13,2);px(c,'#282d34',68,headY+16,10,7);poly(c,'#a54b43',[[l+1,bodyY+18],[rr-2,bodyY+25],[rr-5,bodyY+30],[l+5,bodyY+22]]);}
  if(r.crown){shape(c,r.accent,[[l-2,headY+4],[l-7,headY-15],[l+8,headY-4],[64,headY-21],[rr-8,headY-4],[rr+7,headY-15],[rr+2,headY+4]]);px(c,'#e5a1df',61,headY-7,7,7);}
  c.restore();
 });
}
function creatureFrame(id,walk,pose,idle){
 return frameCanvas(['mob',id,walk,pose,idle].join('/'),c=>{
  let t=(walk||idle*2)*Math.PI/4,b=Math.round(Math.sin(t)*3),k=pose===1?-5:pose===2?6:0;
  if(id==='slime'){
   let y=14-b-k;
   shape(c,'#5eac79',[[15,99],[11,85],[19,65],[34,47+y],[48,42+y],[73,42+y],[90,49+y],[108,68],[117,91],[110,105],[90,112],[33,112]]);
   poly(c,'#87cf91',[[21,86],[23,68],[38,54+y],[59,49+y],[83,53+y],[92,62+y],[86,69+y],[55,65+y],[31,82]]);
   poly(c,'#38765b',[[17,94],[34,100],[93,101],[111,91],[108,105],[89,111],[36,110]]);
   px(c,'#c7e9ac',40,53+y,15,4);px(c,'#addb9d',34,60+y,7,6);px(c,'#2c5146',45,78,9,13);px(c,'#2c5146',76,78,9,13);px(c,'#dcf2c5',48,79,3,4);px(c,'#dcf2c5',79,79,3,4);px(c,'#376b54',57,94,15,3);px(c,'#4e946d',24,91,9,5);px(c,'#a8d89a',96,82,5,7);
  }else if(id==='wolf'){
   let step=walk?Math.round(Math.sin(t)*10):0;
   shape(c,'#56546d',[[37,76],[48,76],[43,105+step],[30,113+step],[22,111+step],[25,103+step]]);shape(c,'#56546d',[[79,78],[92,78],[93,106-step],[105,110-step],[102,116-step],[84,116-step]]);
   shape(c,'#66627f',[[26,63],[10,53-b],[3,37-b],[13,43-b],[24,54],[42,62]]);
   shape(c,'#8e91a9',[[20,68],[30,54],[45,48-b],[70,47-b],[90,54],[99,71],[87,86],[41,91],[24,82]]);
   poly(c,'#bcc0cf',[[30,57],[50,51-b],[74,51-b],[89,60],[55,63],[40,73]]);
   for(let i=0;i<2;i++){let x=i?81:33,y=i?step:-step;shape(c,'#797a94',[[x,76],[x+13,76],[x+10,100+y],[x+19,108+y],[x+17,115+y],[x+1,115+y],[x-2,105+y]]);px(c,'#d8c6b7',x+7,110+y,4,3);}
   shape(c,'#b1b2c7',[[76,66],[76,44],[83,26-k],[91,44-k],[105,33-k],[105,55],[116,63],[125,74],[116,84],[97,84],[85,78]]);
   poly(c,'#625f7d',[[81,45],[83,32-k],[89,45-k]]);poly(c,'#625f7d',[[99,47],[103,39-k],[103,54]]);
   px(c,'#232a37',101,58,8,5);px(c,'#f8b96d',103,58,4,3);px(c,'#303441',116,69,8,5);px(c,'#eee4ce',111,80,5,4);
  }else{
   let yy=b*2-k; c.translate(0,yy);
   shape(c,'#607eaa',[[31,32],[44,12],[64,4],[84,12],[99,31],[95,65],[112,96],[96,110],[84,101],[67,119],[54,106],[40,115],[25,105],[13,97],[30,65]]);
   poly(c,'#8fbad1',[[35,39],[46,17],[64,9],[83,18],[93,39],[79,29],[65,24],[47,34],[45,62],[27,93],[43,88],[56,101],[53,67]]);
   shape(c,'#263b58',[[45,37],[61,27],[80,34],[90,48],[80,68],[52,68],[39,52]]);
   px(c,'#b6f0ee',49,44,10,5);px(c,'#b6f0ee',72,44,10,5);px(c,'#e7ffff',52,45,4,2);px(c,'#e7ffff',74,45,4,2);
   poly(c,'#9ccfdd',[[41,72],[49,75],[39,102],[26,100]]);poly(c,'#adcadf',[[84,70],[91,83],[105,96],[95,100],[82,87]]);px(c,'#83bed6',62,82,4,13);
  }
 });
}
function frameIndex(phase){return phase?1+((Math.floor(phase)%8+8)%8):0;}
function drawFrame(frame,x,y,size,face,alpha=1){ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.scale(face,1);ctx.globalAlpha*=alpha;ctx.imageSmoothingEnabled=false;ctx.drawImage(frame,-size/2,-size*.88,size,size);ctx.restore();}
function shadow(x,y,r){if(typeof sunShadow==='function'){sunShadow(x,y,r,1.1);return;}ctx.save();ctx.fillStyle='#13222b7f';ctx.beginPath();ctx.ellipse(x,y+12,r,r*.25,0,0,Math.PI*2);ctx.fill();ctx.restore();}
// Shared original weapon artwork. Local +X is the direction of the weapon.
function weaponArt(c,w,draw=0){let col=w.color||'#c4cbd0',hi=ink(col,35),dark=ink(col,-53);let type=w.type||'sword';
 function rect(color,x,y,a,b){px(c,color,x,y,a,b);}
 function P(color,points){poly(c,color,points);}
 if(type==='sword'||type==='daggers'){
  let len=type==='daggers'?19:31;rect('#372e2c',-9,-3,14,6);rect('#967158',-7,-2,10,4);rect('#c7a364',3,-7,4,14);
  P('#242b32',[[7,-5],[len,-5],[len+8,0],[len,5],[7,5]]);P(col,[[7,-3],[len,-3],[len+5,0],[len,3],[7,3]]);rect(hi,8,-3,len-8,2);rect(dark,8,1,len-8,2);
 }else if(type==='spear'){
  rect('#2b2829',-25,-3,70,6);rect('#947657',-24,-1,68,2);rect('#d4b283',-23,-2,66,1);
  P('#222b33',[[35,-3],[43,-8],[60,0],[43,8],[35,3]]);P(col,[[38,0],[44,-6],[57,0],[44,6]]);P(hi,[[38,0],[44,-6],[57,0]]);
 }else if(type==='axe'){
  rect('#3d312c',-22,-3,48,6);rect('#a7835d',-20,-1,44,3);P('#283139',[[12,-4],[20,-17],[40,-18],[45,-11],[45,11],[40,18],[20,17],[12,4]]);P(col,[[18,-4],[23,-13],[38,-15],[42,-9],[42,9],[38,15],[23,13],[18,4]]);rect(hi,39,-10,3,20);rect('#bda27a',14,-4,7,8);
 }else if(type==='hammer'){
  rect('#372e2c',-22,-3,44,6);rect('#a7835d',-20,-1,42,3);P('#27313a',[[13,-15],[40,-15],[44,-10],[44,10],[40,15],[13,15],[9,9],[9,-9]]);rect(col,14,-12,26,24);rect(hi,14,-12,26,4);rect(dark,14,7,26,5);rect('#e3c18c',24,-9,4,18);
 }else if(type==='bow'){
  c.strokeStyle='#352b27';c.lineWidth=7;c.beginPath();c.moveTo(-14,-29);c.quadraticCurveTo(32,0,-14,29);c.stroke();c.strokeStyle=col;c.lineWidth=4;c.stroke();c.strokeStyle='#e7d8b6';c.lineWidth=1.5;c.beginPath();c.moveTo(-14,-29);c.lineTo(-14-draw*14,0);c.lineTo(-14,29);c.stroke();rect('#e9c790',-3,-4,6,8);if(draw>.1){rect('#f0dcb0',-14-draw*14,-1,36,2);P('#f1ead5',[[22-draw*14,-4],[28-draw*14,0],[22-draw*14,4]]);}
 }else if(type==='crossbow'){
  rect('#392e27',-22,-5,51,10);rect('#987557',-20,-3,47,6);rect(col,7,-6,25,12);P('#313139',[[9,-25],[18,-25],[24,-15],[26,0],[24,15],[18,25],[9,25],[12,15],[17,0],[12,-15]]);P(col,[[11,-22],[17,-22],[22,-13],[23,0],[22,13],[17,22],[11,22],[17,0]]);c.strokeStyle='#e4cfac';c.lineWidth=1.5;c.beginPath();c.moveTo(11,-22);c.lineTo(-5,0);c.lineTo(11,22);c.stroke();rect(hi,5,-1,24,2);
 }else if(type==='staff'){
  rect('#352b3c',-29,-4,62,8);rect('#a4836a',-27,-2,58,4);rect('#d5b986',19,-5,8,10);
  P('#372f4c',[[26,-8],[38,-16],[48,-8],[48,8],[38,16],[26,8]]);P(col,[[29,-6],[38,-13],[45,-6],[45,6],[38,13],[29,6]]);P(hi,[[29,-6],[38,-13],[37,1],[29,6]]);rect('#f6e5ff',37,-3,5,6);
 }
}
function drawItemIcon(cv,item,kind){let c=cv.getContext('2d');c.fillStyle='#112126';c.fillRect(0,0,cv.width,cv.height);c.save();c.translate(32,32);if(kind==='weapon'){c.rotate(-Math.PI/4);c.scale(.66,.66);weaponArt(c,item);}else{c.scale(.75,.75);shape(c,item.color||'#86765c',[[-24,-22],[-10,-29],[10,-29],[24,-22],[30,-4],[19,2],[16,26],[-16,26],[-19,2],[-30,-4]]);px(c,ink(item.color||'#86765c',40),-13,-15,26,5);px(c,'#bfa578',-16,13,32,5);}c.restore();}
function equippedWeapon(x,y,w,face,anim,scale=1){if(!w)return;let a=anim?anim.angle:face>0?-.95:-Math.PI+.95,t=anim?clamp(1-anim.life/anim.max,0,1):0,kind=w.type,offset=15,rot=a,swing=0;
 if(anim){
  if(kind==='sword')swing=-1.24+2.48*t;
  if(kind==='axe')swing=-1.65+3.1*Math.pow(t,1.4);
  if(kind==='hammer')swing=-1.5+2.3*Math.pow(t,1.6);
  if(kind==='spear')offset=12+26*Math.sin(Math.PI*t);
  if(kind==='daggers')swing=Math.sin(t*Math.PI*4)*.75;
  if(kind==='bow')offset=18-7*Math.sin(Math.PI*t);
  if(kind==='crossbow'){offset=t<.42?16:16-12*Math.exp(-(t-.42)*8);swing=t>.68?.35*Math.sin((t-.68)/.32*Math.PI):0;}
  if(kind==='staff'){swing=.25*Math.sin(t*Math.PI*2);offset=18+9*Math.sin(Math.PI*t);}
  rot+=swing;
 }
 ctx.save();ctx.translate(x+Math.cos(a)*offset*scale,y-12*scale+Math.sin(a)*offset*scale);ctx.rotate(rot);ctx.scale(scale*.83,scale*.83);weaponArt(ctx,w,anim&&kind==='bow'&&t<.42?t/.42:0);ctx.restore();
 if(kind==='daggers'){ctx.save();ctx.translate(x-Math.cos(a)*10*scale,y-18*scale-Math.sin(a)*10*scale);ctx.rotate(rot+(anim?-.85:2.2));ctx.scale(scale*.66,scale*.66);weaponArt(ctx,w);ctx.restore();}
}
function sprite(x,y,race,opts={}){
 let id=typeof race==='string'?race:Object.keys(RACES).find(k=>RACES[k]===race)||'human',face=opts.face||1,size=(opts.scale||1)*91,walk=frameIndex(opts.phase),idle=Math.floor(performance.now()/260)%4,anim=opts.attack;
 let pose=anim?(anim.life/anim.max>.65?1:2):0;
 shadow(x,y,18);drawFrame(characterFrame(id,opts.armor||null,walk,pose,idle),x,y,size,face,opts.alpha??1);
 let w=typeof opts.weapon==='string'?{color:opts.weapon,type:'sword'}:opts.weapon;equippedWeapon(x,y,w,face,anim,opts.scale||1);
 if(opts.shield){ctx.save();ctx.translate(x-face*23,y-17);ctx.scale(.85,.85);shape(ctx,'#7c9fa7',[[-13,-18],[13,-18],[15,-4],[9,10],[0,17],[-9,10],[-15,-4]]);px(ctx,'#d1cdac',-2,-15,4,26);px(ctx,'#dcdac3',-10,-9,20,3);ctx.restore();}
}
function enemySprite(e){
 const c=CLASSES[e.cls],r=RARITIES[e.r],x=e.x,y=e.y,id=e.cls,walk=e.moving?frameIndex(e.phase):0,pose=e.wind>0?1:e.anim>0?2:0,idle=Math.floor(performance.now()/230+e.idle)%4,size=c.kind==='boss'?138:id==='slime'?82:id==='wolf'?100:96;
 let creature=['slime','wolf','wraith'].includes(id),frame=creature?creatureFrame(id,walk,pose,idle):characterFrame(id,null,walk,pose,idle);
 shadow(x,y,e.radius+3);drawFrame(frame,x,y,size,e.face,e.spawn>0?.6:e.flash>0?.70:1);
 if(!creature){let type=id==='archer'||id==='pirateArcher'?'bow':id==='mage'||c.kind==='boss'?'staff':'sword';let a=e.wind>0||e.anim>0?{angle:e.angle,life:e.wind>0?.23:.09,max:.38}:null;equippedWeapon(x,y,{type,color:c.kind==='boss'?c.color:r.color},e.face,a,c.kind==='boss'?1.25:.9);}
 if(id==='guard'){ctx.save();ctx.translate(x-e.face*25,y-18);shape(ctx,e.guard>0?'#b8d5d9':'#7a8c94',[[-12,-17],[12,-17],[14,2],[0,17],[-14,2]]);px(ctx,'#c6b690',-2,-13,4,25);ctx.restore();}
 let top=y-size*.88-5;
 fill('#192629',x-28,top,56,5);fill(r.color,x-28,top,56*clamp(e.hp/e.max,0,1),5);textAt(labelText(c.name)+' · '+e.lv,x,top-10,11,r.color);
 if(e.alert>0)textAt('!',x,top-24,20,'#ffb170');else if(dist(e,p)<170||e.guardian)textAt(e.aggro?'⚔ '+r.name:e.returning?'Возвращается':'Спокоен',x,top-23,10,e.aggro?'#f1a184':'#bfddc0');
}
function drawShot(q){let a=Math.atan2(q.vy,q.vx);ctx.save();ctx.translate(q.x,q.y);ctx.rotate(a);if(q.kind==='orb'){circle(q.color,0,0,q.radius+2);ctx.globalAlpha=.35;circle(q.color,0,0,q.radius+8);ctx.globalAlpha=1;circle('#f7eaff',1,-1,q.radius*.5);}else{fill(q.color,q.kind==='bolt'?-13:-17,-1,18,3);poly(ctx,'#f5ecd4',[[0,-4],[7,0],[0,4]]);poly(ctx,'#9ea9b1',[[-16,-4],[-11,-2],[-11,2],[-16,4]]);}ctx.restore();}
function drawCombatEffect(e){let progress=1-e.life/e.max,a=e.angle??0;ctx.save();ctx.translate(e.x,e.y);ctx.rotate(a);
 if(e.kind==='thrust'){let len=e.r*(.28+Math.sin(progress*Math.PI)*.72);ctx.strokeStyle=e.color;ctx.lineWidth=5*(1-progress)+1;ctx.beginPath();ctx.moveTo(18,0);ctx.lineTo(len,0);ctx.stroke();poly(ctx,'#f4e3bf',[[len,-5],[len+12,0],[len,5]]);}
 else if(e.kind==='slam'){ctx.strokeStyle=e.color;ctx.lineWidth=5;ctx.beginPath();ctx.arc(e.r*.5,0,e.r*.4*progress+5,0,Math.PI*2);ctx.stroke();for(let i=-2;i<=2;i++){let theta=i*.35,dist=e.r*.5+progress*20;fill(e.color,Math.cos(theta)*dist,Math.sin(theta)*dist,4,4);}}
 else{let arc=e.arc??1.17,from=-arc+2*arc*progress-.7,to=Math.min(arc,from+(e.kind==='chop'?1.25:.84));ctx.strokeStyle=e.color;ctx.lineWidth=e.kind==='chop'?10:5;ctx.beginPath();ctx.arc(0,0,e.r,from,to);ctx.stroke();ctx.strokeStyle='#fff0c7';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,e.r+3,from,to);ctx.stroke();if(e.kind==='double'){ctx.beginPath();ctx.arc(0,0,e.r-12,-to,-from);ctx.stroke();}}
 ctx.restore();
}
