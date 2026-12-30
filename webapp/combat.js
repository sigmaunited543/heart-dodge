'use strict';
function chooseEnemy(z){if(islandAt(p.x,p.y))return Math.random()<.3?'pirateArcher':'pirate';const pool=[['slime','raider','wolf'],['wolf','archer','raider','wraith'],['guard','archer','mage','raider'],['mage','wraith','guard','wolf']][z];return pool[Math.floor(Math.random()*pool.length)];}
function spawnPosition(min,max){for(let i=0;i<30;i++){let a=Math.random()*Math.PI*2,d=min+Math.random()*(max-min),x=p.x+Math.cos(a)*d,y=p.y+Math.sin(a)*d;if(surfaceAt(x,y)===surfaceAt(p.x,p.y)&&zoneAt(x,y)>=0&&walkable(x,y)&&!safeSpot(x,y)&&!enemies.some(e=>dist(e,{x,y})<75))return {x,y};}return null;}
function guardianReady(){return mainland(p.x,p.y)&&s.zone>0&&!s.relics.includes(s.zone)&&s.level>=ZONES[s.zone].min&&s.kills[s.zone]>=5&&(s.zone<3||s.relics.includes(1)&&s.relics.includes(2))&&!enemies.some(e=>e.guardian);}
function createEnemy(pos,cls,r,guardian=false,level=null){let meta=RARITIES[r],lv=level??clamp(Math.max(ZONES[s.zone].min,Math.floor(s.level+(Math.random()*5-2))),1,100),factor=1+(lv-1)*.025;return {...pos,homeX:pos.x,homeY:pos.y,zone:zoneAt(pos.x,pos.y),island:islandAt(pos.x,pos.y)?.id||null,cls,r,lv,max:Math.round(meta.hp*factor),hp:Math.round(meta.hp*factor),dmg:Math.round((meta.damage+(lv-1)*.27)*(guardian?1.12:1)),radius:cls==='boss'?24:17,face:Math.random()<.5?1:-1,wind:0,cd:.7,spawn:.7,stun:0,guard:0,guardian,angle:0,tx:pos.x,ty:pos.y,aggro:false,returning:false,phase:0,anim:0,flash:0,idle:Math.random()*6};}
function spawnMonster(forceGuardian=false){let pos=spawnPosition(SPAWN.near,SPAWN.far);if(!pos)return false;let guardian=forceGuardian&&guardianReady(),z=s.zone;let rarity=0,cls=chooseEnemy(z);if(guardian){rarity=z===1?2:z===2?3:4;cls=z===1?'guard':z===2?'mage':'boss';}else{let roll=Math.random(),boost=z*.04+(isNight()?.05:0);rarity=roll<.004+boost*.18&&z>=2?4:roll<.025+boost*.4&&z>=1?3:roll<.105+boost*.8?2:roll<.33+boost?1:0;if(s.level<5&&z===0)rarity=Math.min(rarity,1);if(z===0&&s.level<3)rarity=0;if(isNight()&&!islandAt(p.x,p.y)&&Math.random()<.25)cls='wraith';}
 if(guardian&&zoneAt(pos.x,pos.y)!==z)return false;let e=createEnemy(pos,cls,rarity,guardian);enemies.push(e);pulse(e.x,e.y,34,'#cba5dd');if(guardian)notice('Хранитель осколка появился!',4);return true;}
function spawnLoot(){let pos=spawnPosition(40,78);if(!pos)return false;let roll=Math.random(),type=roll<.09?'heart':roll<.26?'large':roll<.62?'small':'herb';loot.push({...pos,type,life:35});return true;}
function spawnIslandBoss(){let i=islandAt(p.x,p.y);if(!i||s.bosses.includes(i.id)||(s.islandKills[i.id]||0)<3||enemies.some(e=>e.islandBoss))return;let cls=["tideBoss","emberBoss","frostBoss"][ISLANDS.indexOf(i)%3],e=createEnemy({x:i.x,y:i.y},cls,i.zone<2?2:3,false,Math.max(s.level,ZONES[i.zone].min));e.islandBoss=true;e.bossPhase=1;e.hp=e.max=Math.round(e.max*1.7);enemies.push(e);}
function reward(e){if(networkActive())return;let r=monsterReward(e);s.gold+=r.gold;s.totalKills++;offlineRecord("kills");if(s.totalKills===1)offlineAchieve("firstKill");if(e.islandBoss&&!s.bosses.includes(e.island)){s.bosses.push(e.island);grant({gold:15,pearl:2});gainXP(80);offlineAchieve("boss:"+e.island);}if(!e.island)s.kills[e.zone]++;if(e.island&&e.cls.startsWith('pirate'))s.islandKills[e.island]=(s.islandKills[e.island]||0)+1;let drop=e.cls.startsWith('pirate')?{cloth:2,rope:1}:e.cls==='wolf'?{food:1}:e.cls==='slime'?{herb:1}:e.r>0?{ore:2}:{fiber:1};grant(drop);SFX.play('kill');gainXP(r.xp);floatText('+'+r.gold+' ◈  +'+Math.round(r.xp*RACES[s.race].xp)+' XP',e.x,e.y-30,'#f6d28e');if(e.guardian&&!s.relics.includes(e.zone)){s.relics.push(e.zone);if(s.relics.length===3){s.won=true;notice('Сердце мира восстановлено! Можно продолжать исследование.',8);}else notice('Найден осколок Сердца! '+s.relics.length+'/3',5);}save();}
function provoke(e){if(!e.aggro){e.aggro=true;e.returning=false;e.cd=Math.max(e.cd,.35);e.alert=.75;if(dist(e,p)<500)SFX.play('alert');}}
function damageEnemy(e,n,bypass=false){if(networkActive())return false;if(e.hp<=0||e.spawn>0)return false;provoke(e);let blocked=e.cls==='guard'&&e.guard>0&&!bypass;let amt=Math.max(1,Math.round(n*(blocked?.35:1)));e.hp-=amt;e.flash=.2;SFX.play(blocked?'block':'hit');floatText((blocked?'Блок ':'−')+amt,e.x,e.y-35,blocked?'#c3d6e0':'#ffe3bd');if(e.hp<=0){pulse(e.x,e.y,26,'#d7b6e4');reward(e);}return true;}
function attack(angle=null){
 if(paused||!s||interior!==null||s.sailing||attackCd>0||blocking)return;
 let w=WEAPONS[s.weapon],t=WEAPON_TYPES[w.type];attackCd=t.cd;
 if(angle!==null)p.angle=angle;else {let target=netRoom==="arena"&&networkActive()?onlinePlayers()[0]:nearestEnemy(w.range+18);if(target)p.angle=Math.atan2(target.y-p.y,target.x-p.x);}
 p.face=Math.cos(p.angle)>=0?1:-1;
 attackAnim={type:w.type,angle:p.angle,life:t.duration,max:t.duration,w,damage:baseDamage(),released:false};
}
function releaseAttack(anim){if(!networkActive()&&s.tutorial===1)s.tutorial=2;
 let w=anim.w,t=WEAPON_TYPES[w.type],a=anim.angle;SFX.play(w.type);if(networkActive()){netAttack(a);if(!t.speed)effects.push({kind:t.mode,x:p.x,y:p.y,r:w.range,angle:a,arc:t.arc,color:w.color,life:t.duration*.65,max:t.duration*.65});return;}
 if(t.speed){let origin=15,range=w.range;
  shots.push({owner:'player',kind:t.mode,x:p.x+Math.cos(a)*origin,y:p.y+Math.sin(a)*origin,vx:Math.cos(a)*t.speed,vy:Math.sin(a)*t.speed,radius:t.mode==='orb'?8:4,color:w.color,dmg:anim.damage,life:(range-origin)/t.speed,range:range-origin});
 }else {
  for(let e of enemies){let d=dist(e,p);if(d<=w.range+e.radius&&Math.abs(angleDiff(Math.atan2(e.y-p.y,e.x-p.x),a))<=t.arc+Math.asin(Math.min(.9,e.radius/Math.max(1,d)))){
    if(t.mode==='double'){let amt=anim.damage;damageEnemy(e,Math.ceil(amt*.5));damageEnemy(e,Math.floor(amt*.5));}
    else if(damageEnemy(e,anim.damage)&&t.mode==='slam')e.stun=Math.max(e.stun,.55);
  }}
  effects.push({kind:t.mode,x:p.x,y:p.y,r:w.range,angle:a,arc:t.arc,color:w.color,life:t.duration*.65,max:t.duration*.65});
 }
}
function nearestEnemy(r){return enemies.filter(e=>e.hp>0&&e.spawn<=0&&dist(p,e)<r).sort((a,b)=>dist(p,a)-dist(p,b))[0];}
function skill(i){if(networkActive()){if(!paused&&s&&s.level>=LEVELS[i]&&cooldowns[i]<=0&&netRoom!=="arena"){netSkill(i);cooldowns[i]=RACES[s.race].skills[i][3]*(1-.06*(s.perks?.focus||0));pulse(p.x,p.y,70,"#aad5ee");}return;}if(paused||!s||interior!==null||s.sailing||s.level<LEVELS[i]||cooldowns[i]>0)return;let sk=RACES[s.race].skills[i],kind=sk[2],mult=sk[4];if(kind==='heal'&&s.hp>=maxHP()){notice('Здоровье уже полное.');return;}if(kind==='bolt'&&!nearestEnemy(320)&&!networkActive()){notice('Нет цели в радиусе навыка.');return;}if(stamina<12){notice('Не хватает выносливости.');return;}stamina-=12;cooldowns[i]=sk[3]*(1-.06*(s.perks?.focus||0));notice(sk[1],1.6);if(kind==='heal'){let n=Math.min(maxHP()-s.hp,Math.ceil(maxHP()*mult*(1+.1*(s.perks?.renewal||0))));s.hp+=n;floatText('+'+n,p.x,p.y-26,'#a0e3ab');pulse(p.x,p.y,52,'#9bdda4');}
 else if(kind==='guard'){guardTime=mult;pulse(p.x,p.y,56,'#9bd7e0');}else if(kind==='rage'){rageTime=mult;pulse(p.x,p.y,56,'#e8a47f');}
 else if(kind==='bolt'){let e=nearestEnemy(320);if(e){damageEnemy(e,baseDamage()*mult,true);pulse(e.x,e.y,28,'#b3e4b7');}}
 else if(kind==='dash'){let a=p.angle,e=nearestEnemy(230);if(e)a=Math.atan2(e.y-p.y,e.x-p.x);for(let j=0;j<12;j++)moveEntity(p,Math.cos(a)*9,Math.sin(a)*9);hitCd=.55;pulse(p.x,p.y,80,'#f6d3ad');for(let q of enemies)if(dist(p,q)<90)damageEnemy(q,baseDamage()*mult,true);}
 else {let radius=kind==='nova'?210:kind==='snare'?145:105;pulse(p.x,p.y,radius,kind==='snare'?'#a1d6e6':'#f3d09e');for(let e of enemies)if(dist(p,e)<radius){damageEnemy(e,baseDamage()*mult,true);if(kind==='snare')e.stun=3;}}
 if(networkActive())netSkill(i);save();ui();}
function hurt(n){if(networkActive())return;if(hitCd>0||interior!==null||s.sailing||!Number.isFinite(n)||n<=0)return;SFX.play(blocking?'block':'hurt');let reduced=n*(1-ARMORS[s.armor].def)*(1-.05*(s.perks?.fortitude||0)-.04*(s.perks?.evasion||0));if(guardTime>0)reduced*=.45;if(blocking&&stamina>0){stamina=Math.max(0,stamina-13);reduced*=.2;floatText('Блок',p.x,p.y-44,'#a1d9e8');pulse(p.x,p.y,25,'#a1d9e8');}let amt=Math.max(1,Math.round(reduced));s.hp=Math.max(0,s.hp-amt);hitCd=.5;floatText('−'+amt,p.x,p.y-27,'#f69b97');if(s.hp<=0)death();else save();}
function death(){attackAnim=null;s.sailing=false;let lost=Math.floor(s.gold*.2);s.gold-=lost;s.hp=maxHP();p.x=s.zone*STRIDE+400;p.y=600;interior=null;returnPoint=null;enemies=[];shots=[];loot=[];stamina=100;guardTime=rageTime=0;cooldowns.fill(0);travel=lootTravel=0;spawnTimer=.6;save();clearInput();notice('Элиан восстановился у кузницы. Потеряно '+lost+' шеленгов.',6);let m=modal('Сердце не погасло');para(m,'Ты потерял '+lost+' шеленгов, но сохранил уровень, снаряжение и осколки. Возвращайся в мир.');m.append(button('Продолжить',closeModal));netTeleport();ui();}
function projectile(e,a,speed,color,r=5){shots.push({owner:'enemy',kind:CLASSES[e.cls].kind==='ranged'?'arrow':'orb',x:e.x,y:e.y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,radius:r,color,dmg:e.dmg,life:2.7});}
function enemyMove(e,a,speed,dt){let x=e.x,y=e.y;moveEntity(e,Math.cos(a)*speed*dt,Math.sin(a)*speed*dt);let d=Math.hypot(e.x-x,e.y-y);e.phase+=d*.18;if(d>.05){e.face=Math.cos(a)>=0?1:-1;e.moving=true;}else e.moving=false;}
function enemyTick(e,dt){
 if(e.hp<=0)return;if(e.islandBoss)e.bossPhase=1+Number(e.hp<e.max*.65)+Number(e.hp<e.max*.3);e.moving=false;e.flash=Math.max(0,e.flash-dt);e.anim=Math.max(0,e.anim-dt);e.alert=Math.max(0,(e.alert||0)-dt);
 if(e.spawn>0){e.spawn-=dt;return;}
 let c=CLASSES[e.cls],d=dist(e,p),a=Math.atan2(p.y-e.y,p.x-e.x),home=Math.hypot(e.x-e.homeX,e.y-e.homeY);
 e.cd=Math.max(0,e.cd-dt);e.guard=Math.max(0,e.guard-dt);
 const playerSafe=safeSpot(p.x,p.y)||surfaceAt(p.x,p.y)!==surfaceAt(e.homeX,e.homeY);
 if(e.aggro&&(playerSafe||home>SPAWN.leash||d>SPAWN.leash+80)){e.aggro=false;e.returning=true;e.wind=0;e.guard=0;e.anim=0;}
 if(!e.aggro){
  if(e.returning){if(home>9){enemyMove(e,Math.atan2(e.homeY-e.y,e.homeX-e.x),c.speed*.86,dt);return;}e.returning=false;}
  if(playerSafe||d>SPAWN.aggro[c.kind])return;provoke(e);
 }
 if(e.stun>0){e.stun-=dt;return;}e.face=Math.cos(a)>=0?1:-1;
 if(e.wind>0){e.wind-=dt;if(e.wind<=0){let a=e.angle;e.anim=.36;if(d<380)SFX.play(({ranged:'bow',magic:'staff',boss:'staff',leap:'spear',guard:'sword',melee:'sword'})[c.kind]);
  if(c.kind==='leap'){for(let i=0;i<10;i++){let x=e.x+Math.cos(a)*10,y=e.y+Math.sin(a)*10;if(safeSpot(x,y))break;moveEntity(e,Math.cos(a)*10,Math.sin(a)*10);}if(dist(e,p)<39)hurt(e.dmg);}
  else if(c.kind==='melee'||c.kind==='guard'){if(dist(e,p)<c.range+20&&Math.abs(angleDiff(Math.atan2(p.y-e.y,p.x-e.x),a))<1.05)hurt(e.dmg);if(c.kind==='guard')e.guard=.9;}
  else if(c.kind==='ranged')projectile(e,a,270,'#ebc48b',4);
  else if(c.kind==='magic'){for(let i=-1;i<=1;i++)projectile(e,a+i*.27,170,'#d6a5e8',7);}
  else {if(e.pattern==='radial'){for(let i=0,n=12+4*((e.bossPhase||1)-1);i<n;i++)projectile(e,a+i*Math.PI*2/n,190,'#f098bf',7);}else if(e.pattern==='line'){let ox=p.x-e.x,oy=p.y-e.y;if(ox*Math.cos(a)+oy*Math.sin(a)>0&&ox*Math.cos(a)+oy*Math.sin(a)<310&&Math.abs(-ox*Math.sin(a)+oy*Math.cos(a))<31)hurt(e.dmg+4);}else{if(Math.hypot(p.x-e.tx,p.y-e.ty)<76)hurt(e.dmg);pulse(e.tx,e.ty,76,'#e6a1e6');}}
  e.cd=(c.kind==='boss'?1.5:c.kind==='magic'?2.4:1.5)/(1+.25*((e.bossPhase||1)-1));
 }return;}
 let speed=c.speed*(1+Math.min(.2,e.lv*.002));
 if(d>c.range*.87){let nx=e.x+Math.cos(a)*speed*dt,ny=e.y+Math.sin(a)*speed*dt;if(!safeSpot(nx,ny))enemyMove(e,a,speed,dt);}
 else if(['magic','ranged'].includes(c.kind)&&d<95)enemyMove(e,a+Math.PI,c.speed*.55,dt);
 if(d<c.range&&e.cd<=0){e.wind=c.kind==='boss'?1.05:c.kind==='magic'?.85:.58;e.windMax=e.wind;e.angle=a;e.tx=p.x;e.ty=p.y;if(c.kind==='boss')e.pattern=e.cls==='frostBoss'&&(e.bossPhase===1||Math.random()<.65)?'line':e.cls==='tideBoss'&&e.bossPhase===1?'radial':e.cls==='emberBoss'&&e.bossPhase===1?'area':Math.random()<.5?'radial':'area';}
}
function segmentHit(x1,y1,x2,y2,entity,r){let dx=x2-x1,dy=y2-y1,den=dx*dx+dy*dy,t=den?clamp(((entity.x-x1)*dx+(entity.y-y1)*dy)/den,0,1):0;return Math.hypot(x1+dx*t-entity.x,y1+dy*t-entity.y)<=r?t:null;}
function updateShots(dt){
 for(let q of shots){
  let step=Math.min(dt,q.life),x=q.x,y=q.y,nx=x+q.vx*step,ny=y+q.vy*step;
  if(step<=0){q.life=0;continue;}
  // Walk the short segment for scenery collision before checking hits.
  if(!land(nx,ny)||buildings.some(b=>inRect(nx,ny,b))||(q.owner==='enemy'&&safeSpot(nx,ny))){q.life=0;continue;}
  if(q.owner==='player'){
   let target=null,first=2;for(let e of enemies){if(e.hp<=0||e.spawn>0)continue;let t=segmentHit(x,y,nx,ny,e,q.radius+e.radius);if(t!==null&&t<first){first=t;target=e;}}
   if(target){q.x=x+(nx-x)*first;q.y=y+(ny-y)*first;q.life=0;
    if(q.kind==='orb'){pulse(target.x,target.y,49,q.color);for(let e of enemies)if(dist(e,target)<49)damageEnemy(e,q.dmg);}
    else damageEnemy(target,q.dmg);
    continue;}
  }else if(!safeSpot(p.x,p.y)&&segmentHit(x,y,nx,ny,p,q.radius+13)!==null){q.life=0;hurt(q.dmg);if(paused)break;continue;}
  q.x=nx;q.y=ny;q.life-=step;
 }
 shots=shots.filter(q=>q.life>0);
}
function drawTelegraphs(){for(let e of enemies){if(!visible(e.x,e.y,270)&&!visible(e.tx,e.ty,80))continue;if(e.spawn>0){circle('#ab86cb44',e.x,e.y,28);ctx.strokeStyle='#c9a1d6';ctx.lineWidth=2;ctx.beginPath();ctx.arc(e.x,e.y,27,0,Math.PI*2);ctx.stroke();continue;}if(e.wind<=0)continue;let c=CLASSES[e.cls];ctx.save();ctx.translate(e.x,e.y);ctx.rotate(e.angle);ctx.fillStyle='#ef90734c';ctx.strokeStyle='#f0ab88b0';ctx.lineWidth=1.5;if(c.kind==='melee'||c.kind==='guard'){ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,c.range+20,-1.05,1.05);ctx.closePath();ctx.fill();ctx.stroke();}else if(c.kind==='boss'){if(e.pattern==='line'){ctx.fillStyle='#a5d9fa66';ctx.strokeStyle='#e3f6ff';ctx.fillRect(0,-31,310,62);ctx.strokeRect(0,-31,310,62);ctx.restore();continue;}ctx.restore();if(e.pattern==='radial'){circle('#e89cbd35',e.x,e.y,122);ctx.strokeStyle='#e99dbd';ctx.beginPath();ctx.arc(e.x,e.y,122,0,Math.PI*2);ctx.stroke();}else{circle('#e89cbd35',e.tx,e.ty,76);ctx.strokeStyle='#e99dbd';ctx.beginPath();ctx.arc(e.tx,e.ty,76,0,Math.PI*2);ctx.stroke();}continue;}else{ctx.fillRect(0,-8,c.range+28,16);ctx.strokeRect(0,-8,c.range+28,16);}ctx.restore();}}
function advanceAttack(dt){if(!attackAnim)return;let a=attackAnim;a.life-=dt;let releaseAt=['bow','crossbow','staff'].includes(a.type)?.42:a.type==='daggers'?.18:.34;if(!a.released&&a.life<=a.max*(1-releaseAt)){a.released=true;releaseAttack(a);}if(a.life<=0)attackAnim=null;}
