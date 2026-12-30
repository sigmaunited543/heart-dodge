'use strict';
const $=id=>document.getElementById(id);
const canvas=$('game'),ctx=canvas.getContext('2d',{alpha:false});
const tg=window.Telegram?.WebApp;
try{tg?.ready();tg?.expand();tg?.disableVerticalSwipes?.();}catch(e){}
const SAVE='heart-dodge-rpg-v3';
function fresh(race){return {...expansionSave(),race,level:1,xp:0,hp:RACES[race].hp,gold:0,weapon:0,armor:0,weapons:[0],armors:[0],bag:{small:2},x:400,y:600,zone:0,kills:[0,0,0,0],relics:[],talked:[],time:.38,totalKills:0,won:false};}
function readSave(){try{const d=JSON.parse(localStorage.getItem(SAVE));if(!d||!RACES[d.race]||!Number.isFinite(d.level)||!Array.isArray(d.relics))return null;const out={...fresh(d.race),...migrateSave(d)};out.level=clamp(Math.floor(out.level),1,100);out.zone=clamp(Math.floor(out.zone)||0,0,3);if(!(out.sailing&&out.ship?waterWalkable(out.x,out.y):land(out.x,out.y))){out.sailing=false;out.x=out.zone*STRIDE+400;out.y=600;}out.hp=clamp(out.hp,1,RACES[out.race].hp+(out.level-1)*5);if(!WEAPONS[out.weapon])out.weapon=0;if(!ARMORS[out.armor])out.armor=0;return out;}catch(e){return null;}}
let s=readSave(),p={x:s?.x??400,y:s?.y??600,face:1,angle:0,phase:0},cam={x:0,y:0};
let interior=null,returnPoint=null,paused=true,enemies=[],loot=[],shots=[],effects=[],held=new Set(),mobileMoves=new Map();
let attackAnim=null;
let stamina=100,blocking=false,attackHeld=false,attackCd=0,guardTime=0,rageTime=0,hitCd=0,cooldowns=[0,0,0,0,0],travel=0,lootTravel=0,spawnTimer=.6,lootTimer=0,saveClock=0,last=0,noticeTimer=0,zonePrevious=s?.zone??0,nearby=null,touchTarget=null,hotbarRace=null,uiClock=0,frameId=0;
const maxHP=()=>RACES[s.race].hp+(s.level-1)*5;
const baseDamage=()=>Math.round((WEAPONS[s.weapon].dmg+(s.level-1)*1.75)*RACES[s.race].damage*(rageTime>0?1.5:1));
function dayTime(){return networkActive()?networkDay():(s?.time??.38);}
function nightAmount(){if(!s)return 0;return clamp((Math.cos(dayTime()*Math.PI*2)-.16)*1.35,0,1);}
function isNight(){let t=dayTime();return t<.21||t>.79;}
function save(){if(!s)return;try{const pos=interior===null?p:returnPoint;localStorage.setItem(SAVE,JSON.stringify({...s,x:pos?.x??s.x,y:pos?.y??s.y}));}catch(e){}}
function notice(t,d=3.5){$('notice').textContent=t;noticeTimer=d;}
function setBar(id,value){$(id).style.width=clamp(value,0,1)*100+'%';}
function objective(){if(!s)return '';if(s.sailing)return 'Найди остров или причал · M — карта';let island=islandAt(p.x,p.y);if(island)return s.treasures.includes(island.id)?'Сокровище найдено · вернись к кораблю':'Пираты '+Math.min(3,s.islandKills[island.id]||0)+'/3 · сундук в центре';if(!s.talked.includes(0))return 'Поговори с Эдгаром у кузницы';if(!s.relics.includes(1))return 'Лес: ур. 10+, 5 побед → хранитель';if(!s.relics.includes(2))return 'Крепость: ур. 27+, 5 побед → хранитель';if(!s.relics.includes(3))return 'Пустота: ур. 48+, 5 побед → повелитель';return 'Сердце восстановлено. Исследуй мир!';}
function ui(){if(!s)return;let w=WEAPONS[s.weapon],wt=WEAPON_TYPES[w.type];$('equipped').textContent=w.name;$('attack-icon').textContent=wt.icon;$('attack').title=w.name+' · '+wt.name;$('attack').setAttribute('aria-label','Атака: '+w.name);$('race-icon').textContent=RACES[s.race].icon;$('hero-name').textContent='Элиан · '+RACES[s.race].name;$('level').textContent='Уровень '+s.level;$('hp').textContent=Math.ceil(s.hp)+' / '+maxHP()+' HP';setBar('hpbar',s.hp/maxHP());$('stamina').textContent=Math.floor(stamina)+' / 100';setBar('stbar',stamina/100);$('xp').textContent=s.level===100?'МАКС. УРОВЕНЬ':s.xp+' / '+needXP(s.level)+' XP';setBar('xpbar',s.level===100?1:s.xp/needXP(s.level));$('gold').textContent=s.gold;$('clock').textContent=currentSeason().icon+' '+currentSeason().name+' · '+(isNight()?'Ночь':'День');$('zone').textContent=interior!==null?ZONES[interior].forge:s.sailing?'Открытое море · '+Math.ceil(s.shipHP)+' HP':islandAt(p.x,p.y)?.name||ZONES[s.zone].name;if(!networkActive())$('online-status').textContent='Офлайн';$('quest-tag').textContent=objective();$('interact-hint').textContent=nearby?'E · '+nearby.name:'';$('block').classList.toggle('pressed',blocking&&stamina>0);$('potion').disabled=!['small','large','heart'].some(k=>s.bag[k]>0);updateHotbar();}
function updateHotbar(){if(!s)return;let bar=$('hotbar');if(hotbarRace!==s.race){bar.replaceChildren();RACES[s.race].skills.forEach((sk,i)=>{let b=document.createElement('button');b.title=sk[1]+' — '+sk[5];b.innerHTML='<span class="skill-symbol"></span><span><b></b><small></small></span><i class="cooldown hidden"></i>';b.children[0].textContent=sk[0];b.querySelector('b').textContent=(i+1)+'. '+sk[1];b.onclick=()=>skill(i);bar.append(b);});hotbarRace=s.race;}[...bar.children].forEach((b,i)=>{let unlocked=s.level>=LEVELS[i];b.disabled=!unlocked||cooldowns[i]>0||interior!==null||s.sailing;b.querySelector('small').textContent=unlocked?(cooldowns[i]>0?Math.ceil(cooldowns[i])+' сек.':'Готово'):'Ур. '+LEVELS[i];b.querySelector('i').classList.toggle('hidden',!unlocked||cooldowns[i]<=0);});}
function floatText(t,x,y,color='#ffe2a0'){effects.push({text:t,x,y,color,life:1,max:1});}
function pulse(x,y,r,color){effects.push({x,y,r,color,life:.45,max:.45});}
function gainXP(n){if(s.level===100)return;const old=s.level;s.xp+=Math.round(n*RACES[s.race].xp);while(s.level<100&&s.xp>=needXP(s.level)){s.xp-=needXP(s.level);s.level++;s.hp=Math.min(maxHP(),s.hp+Math.ceil(maxHP()*.35));}if(s.level===100)s.xp=0;if(s.level>old){SFX.play('level');pulse(p.x,p.y,95,'#f1d290');let unlock=LEVELS.filter(l=>l>old&&l<=s.level).map(l=>RACES[s.race].skills[LEVELS.indexOf(l)][1]);notice('Уровень '+s.level+'!'+(unlock.length?' Новый навык: '+unlock.join(', '):''),5);}}
function clearInput(){held.clear();mobileMoves.clear();blocking=false;attackHeld=false;touchTarget=null;document.querySelectorAll('.pressed').forEach(x=>x.classList.remove('pressed'));}
function modal(title,canClose=true){paused=true;clearInput();$('overlay').classList.remove('hidden');const m=$('modal');m.classList.remove('title-screen');m.replaceChildren();if(canClose){const c=button('✕',closeModal);c.className='close';c.setAttribute('aria-label','Закрыть');m.append(c);}const h=document.createElement('h2');h.textContent=title;m.append(h);return m;}
function closeModal(){attackAnim=null;if(!s||mainMenuOpen)return;$('overlay').classList.add('hidden');paused=false;clearInput();canvas.focus({preventScroll:true});ui();}
function button(t,fn,disabled=false){const b=document.createElement('button');b.textContent=t;b.onclick=fn;b.disabled=disabled;return b;}
function para(m,t,cls=''){let e=document.createElement('p');e.textContent=t;if(cls)e.className=cls;m.append(e);return e;}
function title3(m,t){let e=document.createElement('h3');e.textContent=t;m.append(e);}
function chooseRace(){mainMenuOpen=true;let m=modal('Выбери свою расу',false);para(m,'Сердце мира расколото. Ты — Элиан, странник, которому предстоит вернуть его свет. Раса определяет внешность, характеристики, реакции NPC и пять уникальных способностей.');let grid=document.createElement('div');grid.className='race-grid';for(const [id,r] of Object.entries(RACES)){let b=button('',()=>startRace(id));b.className='race-card';let cv=document.createElement('canvas');cv.width=52;cv.height=64;drawPortrait(cv,r,id);let d=document.createElement('div');let t=document.createElement('b');t.textContent=r.name;let small=document.createElement('small');small.textContent=r.desc;d.append(t,small);b.append(cv,d);grid.append(b);}m.append(grid);para(m,'Раса выбирается один раз на это прохождение.','muted');m.append(button('Назад',pendingServer?serverMenu:showMainMenu));}
function drawPortrait(cv,r,id){cv.width=256;cv.height=256;let c=cv.getContext('2d');c.fillStyle='#13262b';c.fillRect(0,0,256,256);c.imageSmoothingEnabled=false;c.drawImage(characterFrame(id,null,0,0,0),0,0);}
function startRace(id){let destination=pendingServer;disconnectNetwork(false);mainMenuOpen=false;attackAnim=null;s=fresh(id);p={x:s.x,y:s.y,face:1,angle:0,phase:0};interior=null;returnPoint=null;enemies=[];loot=[];shots=[];effects=[];stamina=100;guardTime=rageTime=hitCd=attackCd=0;cooldowns.fill(0);travel=lootTravel=0;spawnTimer=.6;lootTimer=0;nearby=null;zonePrevious=0;hotbarRace=null;save();closeModal();notice('Поговори с Эдгаром у кузницы. E — взаимодействие.',6);if(destination)connectNetwork(destination);}
function usePotion(k){if(!ITEMS[k]?.hp)return false;if(!s.bag[k]){notice('Зелья закончились.');return false;}if(s.hp>=maxHP()){notice('Здоровье уже полное.');return false;}const amount=Math.min(maxHP()-s.hp,ITEMS[k].hp);s.hp+=amount;SFX.play('heal');s.bag[k]--;if(!s.bag[k])delete s.bag[k];floatText('+'+Math.ceil(amount),p.x,p.y-30,'#a4e0a7');save();ui();notice('Использовано: '+ITEMS[k].name);return true;}
function quickPotion(){if(paused||!s)return;let k=['small','large','heart'].find(k=>s.bag[k]);if(k)usePotion(k);else if(s.bag.herb>=2){s.bag.herb-=2;s.bag.small=(s.bag.small||0)+1;usePotion('small');save();}else notice('Нет лечебных предметов.');}
function inventory(){if(!s)return;let m=modal('Инвентарь');para(m,'♥ '+Math.ceil(s.hp)+' / '+maxHP()+' HP  ·  ◈ '+s.gold+' шеленгов');title3(m,'Лечебные предметы');let a=document.createElement('div');a.className='dialog-actions';for(let k of ['small','large','heart'])if(s.bag[k]>0){a.append(button(ITEMS[k].name+' ×'+s.bag[k],()=>{if(k!=='herb'&&usePotion(k))inventory();},k==='herb'));}if(!a.children.length)a.textContent='Сумка пуста. Предметы попадаются во время прогулок.';m.append(a);if(s.bag.herb>=2)m.append(button('Смешать 2 травы → малое зелье',()=>{s.bag.herb-=2;s.bag.small=(s.bag.small||0)+1;save();inventory();}));title3(m,'Материалы и строительство');m.append(button('Ремесло и ресурсы',craftMenu),button('Альянс и деревня',villageMenu));title3(m,'Оружие');a=document.createElement('div');a.className='dialog-actions';s.weapons.forEach(i=>a.append(button(WEAPON_TYPES[WEAPONS[i].type].icon+' '+WEAPONS[i].name+(s.weapon===i?' ✓':''),()=>{s.weapon=i;save();inventory();},s.weapon===i)));m.append(a);title3(m,'Броня');a=document.createElement('div');a.className='dialog-actions';s.armors.forEach(i=>a.append(button(ARMORS[i].name+(s.armor===i?' ✓':''),()=>{s.armor=i;save();inventory();},s.armor===i)));m.append(a);para(m,'Урон: '+baseDamage()+' · Защита: '+Math.round(ARMORS[s.armor].def*100)+'% · Осколки: '+s.relics.length+'/3','muted');}
function price(item){return Math.ceil(item.cost*RACES[s.race].price);}
let shopFilter='all';
function shop(){
 let m=modal(ZONES[interior??s.zone].forge);
 para(m,({dwarf:'Торин: Брат горняков! Для тебя скидка в 10%.',orc:'Торин: Докажи делом, что тебе можно доверять. Цена выше на 10%.',elf:'Торин: Для быстрого бойца подберём лёгкое оружие.',human:'Торин: Добро пожаловать, странник. Выбирай снаряжение.'})[s.race]);
 para(m,'Баланс: '+s.gold+' шеленгов · Покупка сразу экипирует предмет.','muted');
 title3(m,'Оружие');let filters=document.createElement('div');filters.className='shop-filters';
 for(const [id,t] of [['all',{name:'Все'}],...Object.entries(WEAPON_TYPES)]){let btn=button((t.icon?t.icon+' ':'')+t.name,()=>{shopFilter=id;shop();});btn.classList.toggle('selected',shopFilter===id);btn.setAttribute('aria-pressed',String(shopFilter===id));filters.append(btn);}m.append(filters);
 function render(arr,kind,owned){
  let grid=document.createElement('div');grid.className='shop-list';let ids=arr.map((item,i)=>({item,i})).filter(({i,item})=>i>0&&(kind!=='weapon'||shopFilter==='all'||item.type===shopFilter)).sort((a,b)=>a.item.level-b.item.level||a.item.cost-b.item.cost);
  for(let {item,i} of ids){let box=document.createElement('div');box.className='shop-item';let row=document.createElement('div');row.className='shop-item-main';let cv=document.createElement('canvas');cv.width=cv.height=64;drawItemIcon(cv,item,kind);let details=document.createElement('div'),b=document.createElement('b');b.textContent=item.name;let sm=document.createElement('small');let wt=WEAPON_TYPES[item.type];sm.textContent=kind==='weapon'?'Урон '+item.dmg+' · '+item.range+' ед. · '+wt.cd+' с':'Защита '+Math.round(item.def*100)+'%';details.append(b,sm);if(wt){let desc=document.createElement('small');desc.textContent=wt.desc;details.append(desc);}row.append(cv,details);box.append(row);let req=document.createElement('small');req.textContent='Уровень '+item.level+(s.level<item.level?' · заблокировано':'');box.append(req);
   let has=s[owned].includes(i),cost=price(item);box.append(button(has?(s[kind]===i?'Экипировано':'Экипировать'):cost+' шеленгов',()=>{if(!has){if(s.gold<cost||s.level<item.level)return;s.gold-=cost;s[owned].push(i);SFX.unlock();SFX.play('buy');}s[kind]=i;save();ui();shop();},has?s[kind]===i:s.gold<cost||s.level<item.level));grid.append(box);
  }m.append(grid);
 }
 render(WEAPONS,'weapon','weapons');title3(m,'Броня');render(ARMORS,'armor','armors');let a=document.createElement('div');a.className='dialog-actions';a.append(button('Закрыть лавку',closeModal));m.append(a);
}
function journal(){if(!s)return;let m=modal('Журнал странника');para(m,'Пустота расколола Сердце мира. Найди три осколка у хранителей леса, крепости и Пустоты. Все области находятся на едином материке; путь открыт во все стороны, но сила врагов растёт.');title3(m,'Текущая цель');para(m,objective());for(let z=0;z<4;z++){let state=z===0?'Начальная область':s.relics.includes(z)?'Осколок получен':'Рекомендуемый уровень '+ZONES[z].min+' · победы '+Math.min(5,s.kills[z])+'/5';para(m,ZONES[z].name+' — '+state,'muted');}title3(m,'Твоя раса: '+RACES[s.race].name);RACES[s.race].skills.forEach((sk,i)=>para(m,(s.level>=LEVELS[i]?'✓ ':'🔒 ')+LEVELS[i]+' ур. · '+sk[1]+'. '+sk[5],'muted'));title3(m,'Управление');para(m,'M — карта, V — альянс, C — ремесло, WASD / стрелки — движение, ЛКМ — удар в направлении курсора, ПКМ — удерживать блок, E — войти / поговорить, Q — зелье, 1–5 — навыки. На телефоне нажимай экранные кнопки; тап по земле задаёт направление ходьбы.');const reset=button('Начать новое прохождение',()=>{let n=modal('Начать заново?');para(n,'Текущий персонаж, уровень и инвентарь будут удалены после выбора новой расы.');n.append(button('Отмена',journal),button('Выбрать новую расу',chooseRace));});m.append(button('Карта мира',mapMenu),button('Настройки',()=>settingsMenu(false)),button('Главное меню',showMainMenu),reset);}
function interact(){if(paused||!s)return;let n=nearInteract();if(!n){notice('Подойди к ресурсу, NPC, сундуку или двери.');return;}if(interior===null&&enemies.some(e=>e.aggro&&dist(p,e)<135)&&!safeSpot(p.x,p.y)){notice('Сначала отбейся от монстров поблизости.');return;}if(n.kind==='land'){landShip(n.d);return;}if(n.kind==='dock'){dockMenu(n.d);return;}if(n.kind==='island'){islandMenu(n.i);return;}if(n.kind==='treasure'){openTreasure(n.i);return;}if(n.kind==='resource'){harvest(n.d);return;}if(n.kind==='village'){villageMenu();return;}if(n.kind==='enter'){returnPoint={x:p.x,y:p.y};interior=n.b.z;p.x=310;p.y=382;shots=[];attackAnim=null;nearby=null;clearInput();notice('Подойди к кузнецу и нажми E.');netTeleport();}
 else if(n.kind==='exit'){interior=null;p.x=returnPoint.x;p.y=returnPoint.y+12;returnPoint=null;nearby=null;clearInput();notice('Ты вышел из кузницы.');netTeleport();}
 else if(n.kind==='smith')shop();
 else {let a=n.n;let m=modal(a.name);let greetings={human:'Приветствую, странник.',elf:'Лес приветствует тебя, дитя листвы.',dwarf:'Крепкий народ гор! Рад встрече.',orc:'Я насторожен... но твои поступки важнее происхождения.'};para(m,greetings[s.race]);let messages=['Пустота разбила Сердце мира. Пройди на восток в лес. Осколок откроется после пяти побед в лесу и достижения 10-го уровня.','Лунные травы и зелья скрыты в лесу. Когда станешь сильнее, хранитель сам явится к тебе.','Пепельные рыцари охраняют второй осколок. Стань бойцом 27-го уровня, победи пять местных монстров и жди хранителя.','Последний осколок у повелителя Пустоты. Найди первые два осколка, достигни 48-го уровня и одержи пять побед в этих землях.'];para(m,messages[a.z]);if(!s.talked.includes(a.z)){s.talked.push(a.z);if(a.z===0){s.bag.small=(s.bag.small||0)+1;gainXP(20);para(m,'Эдгар даёт тебе малое зелье и 20 опыта.');}save();}questOffer(m,a.z);m.append(button('Продолжить',closeModal));}
 save();ui();
}
function chooseEnemy(z){if(islandAt(p.x,p.y))return Math.random()<.3?'pirateArcher':'pirate';const pool=[['slime','raider','wolf'],['wolf','archer','raider','wraith'],['guard','archer','mage','raider'],['mage','wraith','guard','wolf']][z];return pool[Math.floor(Math.random()*pool.length)];}
function spawnPosition(min,max){for(let i=0;i<30;i++){let a=Math.random()*Math.PI*2,d=min+Math.random()*(max-min),x=p.x+Math.cos(a)*d,y=p.y+Math.sin(a)*d;if(surfaceAt(x,y)===surfaceAt(p.x,p.y)&&zoneAt(x,y)>=0&&walkable(x,y)&&!safeSpot(x,y)&&!enemies.some(e=>dist(e,{x,y})<75))return {x,y};}return null;}
function guardianReady(){return mainland(p.x,p.y)&&s.zone>0&&!s.relics.includes(s.zone)&&s.level>=ZONES[s.zone].min&&s.kills[s.zone]>=5&&(s.zone<3||s.relics.includes(1)&&s.relics.includes(2))&&!enemies.some(e=>e.guardian);}
function createEnemy(pos,cls,r,guardian=false,level=null){let meta=RARITIES[r],lv=level??clamp(Math.max(ZONES[s.zone].min,Math.floor(s.level+(Math.random()*5-2))),1,100),factor=1+(lv-1)*.025;return {...pos,homeX:pos.x,homeY:pos.y,zone:zoneAt(pos.x,pos.y),island:islandAt(pos.x,pos.y)?.id||null,cls,r,lv,max:Math.round(meta.hp*factor),hp:Math.round(meta.hp*factor),dmg:Math.round((meta.damage+(lv-1)*.27)*(guardian?1.12:1)),radius:cls==='boss'?24:17,face:Math.random()<.5?1:-1,wind:0,cd:.7,spawn:.7,stun:0,guard:0,guardian,angle:0,tx:pos.x,ty:pos.y,aggro:false,returning:false,phase:0,anim:0,flash:0,idle:Math.random()*6};}
function spawnMonster(forceGuardian=false){let pos=spawnPosition(SPAWN.near,SPAWN.far);if(!pos)return false;let guardian=forceGuardian&&guardianReady(),z=s.zone;let rarity=0,cls=chooseEnemy(z);if(guardian){rarity=z===1?2:z===2?3:4;cls=z===1?'guard':z===2?'mage':'boss';}else{let roll=Math.random(),boost=z*.04+(isNight()?.05:0);rarity=roll<.004+boost*.18&&z>=2?4:roll<.025+boost*.4&&z>=1?3:roll<.105+boost*.8?2:roll<.33+boost?1:0;if(s.level<5&&z===0)rarity=Math.min(rarity,1);if(z===0&&s.level<3)rarity=0;if(isNight()&&!islandAt(p.x,p.y)&&Math.random()<.25)cls='wraith';}
 if(guardian&&zoneAt(pos.x,pos.y)!==z)return false;let e=createEnemy(pos,cls,rarity,guardian);enemies.push(e);pulse(e.x,e.y,34,'#cba5dd');if(guardian)notice('Хранитель осколка появился!',4);return true;}
function spawnLoot(){let pos=spawnPosition(40,78);if(!pos)return false;let roll=Math.random(),type=roll<.09?'heart':roll<.26?'large':roll<.62?'small':'herb';loot.push({...pos,type,life:35});return true;}
function reward(e){let r=monsterReward(e);s.gold+=r.gold;s.totalKills++;if(!e.island)s.kills[e.zone]++;if(e.island&&e.cls.startsWith('pirate'))s.islandKills[e.island]=(s.islandKills[e.island]||0)+1;let drop=e.cls.startsWith('pirate')?{cloth:2,rope:1}:e.cls==='wolf'?{food:1}:e.cls==='slime'?{herb:1}:e.r>0?{ore:2}:{fiber:1};grant(drop);SFX.play('kill');gainXP(r.xp);floatText('+'+r.gold+' ◈  +'+Math.round(r.xp*RACES[s.race].xp)+' XP',e.x,e.y-30,'#f6d28e');if(e.guardian&&!s.relics.includes(e.zone)){s.relics.push(e.zone);if(s.relics.length===3){s.won=true;notice('Сердце мира восстановлено! Можно продолжать исследование.',8);}else notice('Найден осколок Сердца! '+s.relics.length+'/3',5);}save();}
function provoke(e){if(!e.aggro){e.aggro=true;e.returning=false;e.cd=Math.max(e.cd,.35);e.alert=.75;if(dist(e,p)<500)SFX.play('alert');}}
function damageEnemy(e,n,bypass=false){if(networkActive())return false;if(e.hp<=0||e.spawn>0)return false;provoke(e);let blocked=e.cls==='guard'&&e.guard>0&&!bypass;let amt=Math.max(1,Math.round(n*(blocked?.35:1)));e.hp-=amt;e.flash=.2;SFX.play(blocked?'block':'hit');floatText((blocked?'Блок ':'−')+amt,e.x,e.y-35,blocked?'#c3d6e0':'#ffe3bd');if(e.hp<=0){pulse(e.x,e.y,26,'#d7b6e4');reward(e);}return true;}
function attack(angle=null){
 if(paused||!s||interior!==null||s.sailing||attackCd>0||blocking)return;
 let w=WEAPONS[s.weapon],t=WEAPON_TYPES[w.type];attackCd=t.cd;
 if(angle!==null)p.angle=angle;else {let target=nearestEnemy(w.range+18);if(target)p.angle=Math.atan2(target.y-p.y,target.x-p.x);}
 p.face=Math.cos(p.angle)>=0?1:-1;
 attackAnim={type:w.type,angle:p.angle,life:t.duration,max:t.duration,w,damage:baseDamage(),released:false};
}
function releaseAttack(anim){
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
function skill(i){if(paused||!s||interior!==null||s.sailing||s.level<LEVELS[i]||cooldowns[i]>0)return;let sk=RACES[s.race].skills[i],kind=sk[2],mult=sk[4];if(kind==='heal'&&s.hp>=maxHP()){notice('Здоровье уже полное.');return;}if(kind==='bolt'&&!nearestEnemy(320)&&!networkActive()){notice('Нет цели в радиусе навыка.');return;}if(stamina<12){notice('Не хватает выносливости.');return;}stamina-=12;cooldowns[i]=sk[3];notice(sk[1],1.6);if(kind==='heal'){let n=Math.min(maxHP()-s.hp,Math.ceil(maxHP()*mult));s.hp+=n;floatText('+'+n,p.x,p.y-26,'#a0e3ab');pulse(p.x,p.y,52,'#9bdda4');}
 else if(kind==='guard'){guardTime=mult;pulse(p.x,p.y,56,'#9bd7e0');}else if(kind==='rage'){rageTime=mult;pulse(p.x,p.y,56,'#e8a47f');}
 else if(kind==='bolt'){let e=nearestEnemy(320);if(e){damageEnemy(e,baseDamage()*mult,true);pulse(e.x,e.y,28,'#b3e4b7');}}
 else if(kind==='dash'){let a=p.angle,e=nearestEnemy(230);if(e)a=Math.atan2(e.y-p.y,e.x-p.x);for(let j=0;j<12;j++)moveEntity(p,Math.cos(a)*9,Math.sin(a)*9);hitCd=.55;pulse(p.x,p.y,80,'#f6d3ad');for(let q of enemies)if(dist(p,q)<90)damageEnemy(q,baseDamage()*mult,true);}
 else {let radius=kind==='nova'?210:kind==='snare'?145:105;pulse(p.x,p.y,radius,kind==='snare'?'#a1d6e6':'#f3d09e');for(let e of enemies)if(dist(p,e)<radius){damageEnemy(e,baseDamage()*mult,true);if(kind==='snare')e.stun=3;}}
 if(networkActive())netSkill(i);save();ui();}
function hurt(n){if(hitCd>0||interior!==null||s.sailing||!Number.isFinite(n)||n<=0)return;SFX.play(blocking?'block':'hurt');let reduced=n*(1-ARMORS[s.armor].def);if(guardTime>0)reduced*=.45;if(blocking&&stamina>0){stamina=Math.max(0,stamina-13);reduced*=.2;floatText('Блок',p.x,p.y-44,'#a1d9e8');pulse(p.x,p.y,25,'#a1d9e8');}let amt=Math.max(1,Math.round(reduced));s.hp=Math.max(0,s.hp-amt);hitCd=.5;floatText('−'+amt,p.x,p.y-27,'#f69b97');if(s.hp<=0)death();else save();}
function death(){attackAnim=null;s.sailing=false;let lost=Math.floor(s.gold*.2);s.gold-=lost;s.hp=maxHP();p.x=s.zone*STRIDE+400;p.y=600;interior=null;returnPoint=null;enemies=[];shots=[];loot=[];stamina=100;guardTime=rageTime=0;cooldowns.fill(0);travel=lootTravel=0;spawnTimer=.6;save();clearInput();notice('Элиан восстановился у кузницы. Потеряно '+lost+' шеленгов.',6);let m=modal('Сердце не погасло');para(m,'Ты потерял '+lost+' шеленгов, но сохранил уровень, снаряжение и осколки. Возвращайся в мир.');m.append(button('Продолжить',closeModal));netTeleport();ui();}
function projectile(e,a,speed,color,r=5){shots.push({owner:'enemy',kind:CLASSES[e.cls].kind==='ranged'?'arrow':'orb',x:e.x,y:e.y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,radius:r,color,dmg:e.dmg,life:2.7});}
function enemyMove(e,a,speed,dt){let x=e.x,y=e.y;moveEntity(e,Math.cos(a)*speed*dt,Math.sin(a)*speed*dt);let d=Math.hypot(e.x-x,e.y-y);e.phase+=d*.18;if(d>.05){e.face=Math.cos(a)>=0?1:-1;e.moving=true;}else e.moving=false;}
function enemyTick(e,dt){
 if(e.hp<=0)return;e.moving=false;e.flash=Math.max(0,e.flash-dt);e.anim=Math.max(0,e.anim-dt);e.alert=Math.max(0,(e.alert||0)-dt);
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
  else {if(e.pattern==='radial'){for(let i=0;i<12;i++)projectile(e,a+i*Math.PI/6,190,'#f098bf',7);}else{if(Math.hypot(p.x-e.tx,p.y-e.ty)<76)hurt(e.dmg);pulse(e.tx,e.ty,76,'#e6a1e6');}}
  e.cd=c.kind==='boss'?1.5:c.kind==='magic'?2.4:1.5;
 }return;}
 let speed=c.speed*(1+Math.min(.2,e.lv*.002));
 if(d>c.range*.87){let nx=e.x+Math.cos(a)*speed*dt,ny=e.y+Math.sin(a)*speed*dt;if(!safeSpot(nx,ny))enemyMove(e,a,speed,dt);}
 else if(['magic','ranged'].includes(c.kind)&&d<95)enemyMove(e,a+Math.PI,c.speed*.55,dt);
 if(d<c.range&&e.cd<=0){e.wind=c.kind==='boss'?1.05:c.kind==='magic'?.85:.58;e.windMax=e.wind;e.angle=a;e.tx=p.x;e.ty=p.y;if(c.kind==='boss')e.pattern=Math.random()<.5?'radial':'area';}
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
function drawTelegraphs(){for(let e of enemies){if(e.spawn>0){circle('#ab86cb44',e.x,e.y,28);ctx.strokeStyle='#c9a1d6';ctx.lineWidth=2;ctx.beginPath();ctx.arc(e.x,e.y,27,0,Math.PI*2);ctx.stroke();continue;}if(e.wind<=0)continue;let c=CLASSES[e.cls];ctx.save();ctx.translate(e.x,e.y);ctx.rotate(e.angle);ctx.fillStyle='#ef90734c';ctx.strokeStyle='#f0ab88b0';ctx.lineWidth=1.5;if(c.kind==='melee'||c.kind==='guard'){ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,c.range+20,-1.05,1.05);ctx.closePath();ctx.fill();ctx.stroke();}else if(c.kind==='boss'){ctx.restore();if(e.pattern==='radial'){circle('#e89cbd35',e.x,e.y,122);ctx.strokeStyle='#e99dbd';ctx.beginPath();ctx.arc(e.x,e.y,122,0,Math.PI*2);ctx.stroke();}else{circle('#e89cbd35',e.tx,e.ty,76);ctx.strokeStyle='#e99dbd';ctx.beginPath();ctx.arc(e.tx,e.ty,76,0,Math.PI*2);ctx.stroke();}continue;}else{ctx.fillRect(0,-8,c.range+28,16);ctx.strokeRect(0,-8,c.range+28,16);}ctx.restore();}}
function drawPlayer(){
 let r=s?.race??'human',alpha=hitCd>0&&Math.floor(hitCd*16)%2?.55:1;
 sprite(p.x,p.y,r,{face:attackAnim?Math.cos(attackAnim.angle)>=0?1:-1:p.face,phase:p.phase,armor:s?ARMORS[s.armor].color:null,weapon:s?WEAPONS[s.weapon]:null,shield:blocking||guardTime>0,attack:attackAnim,alpha});
 if(blocking||guardTime>0){ctx.strokeStyle='#a1d9e5a0';ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y-17,30,0,Math.PI*2);ctx.stroke();}
}
function movement(dt){let set=new Set([...held,...mobileMoves.values()]);let dx=(set.has('d')?1:0)-(set.has('a')?1:0),dy=(set.has('s')?1:0)-(set.has('w')?1:0);if(dx||dy)touchTarget=null;else if(touchTarget){dx=touchTarget.x-p.x;dy=touchTarget.y-p.y;if(Math.hypot(dx,dy)<8){touchTarget=null;dx=dy=0;}}if(!dx&&!dy){p.phase=0;return 0;}let len=Math.hypot(dx,dy),speed=s.sailing?SHIPS[s.ship].speed:RACES[s.race].speed*(blocking?.56:1),ox=p.x,oy=p.y;p.angle=Math.atan2(dy,dx);if(dx)p.face=dx>0?1:-1;moveEntity(p,dx/len*speed*dt,dy/len*speed*dt);let d=Math.hypot(p.x-ox,p.y-oy);p.phase+=d*.16;if(d<.1&&touchTarget)touchTarget=null;return d;}
function advanceAttack(dt){if(!attackAnim)return;let a=attackAnim;a.life-=dt;let releaseAt=['bow','crossbow','staff'].includes(a.type)?.42:a.type==='daggers'?.18:.34;if(!a.released&&a.life<=a.max*(1-releaseAt)){a.released=true;releaseAttack(a);}if(a.life<=0)attackAnim=null;}
function step(dt){
 let d=movement(dt);advanceAttack(dt);attackCd=Math.max(0,attackCd-dt);hitCd=Math.max(0,hitCd-dt);rageTime=Math.max(0,rageTime-dt);guardTime=Math.max(0,guardTime-dt);cooldowns=cooldowns.map(c=>Math.max(0,c-dt));
 if(blocking&&!s.sailing){stamina=Math.max(0,stamina-dt*15);if(stamina<=0){blocking=false;notice('Выносливость исчерпана.',2);}}else stamina=Math.min(100,stamina+dt*23);if(attackHeld)attack();
 s.worldTime+=dt;s.time=(s.time+dt/180)%1;voyageTick(dt);villageTick(dt);
 if(interior===null&&!s.sailing){
  let zone=zoneAt(p.x,p.y);if(zone>=0&&zone!==s.zone){s.zone=zone;notice(ZONES[zone].name+' · рекомендуемый ур. '+ZONES[zone].min,3);save();}
  if(!networkActive()){
   enemies=enemies.filter(e=>e.hp>0&&dist(e,p)<SPAWN.despawn&&surfaceAt(e.x,e.y)===surfaceAt(p.x,p.y));
   if(zone>=0&&!safeSpot(p.x,p.y)){spawnTimer-=dt;let cap=isNight()?SPAWN.night:SPAWN.day;if(spawnTimer<=0){let spawned=0;if(guardianReady()&&spawnMonster(true))spawned++;let normal=enemies.filter(e=>!e.guardian).length;for(let i=0;i<SPAWN.burst&&normal<cap;i++)if(spawnMonster()){normal++;spawned++;}spawnTimer=spawned?(isNight()?SPAWN.nightInterval:SPAWN.interval):1.6;}}
   for(let e of enemies){enemyTick(e,dt);if(paused)break;}if(!paused){enemies=enemies.filter(e=>e.hp>0&&dist(e,p)<SPAWN.despawn);updateShots(dt);if(paused)return;}
  }
  if(zone>=0&&!safeSpot(p.x,p.y)){lootTravel+=d;lootTimer-=dt;if(loot.length<1&&lootTimer<=0&&lootTravel>440){if(spawnLoot()){lootTravel=0;lootTimer=15+Math.random()*10;}else lootTimer=3;}}
  for(let item of loot){item.life-=dt;if(item.life>0&&dist(item,p)<28){grant({[item.type]:1});item.life=0;notice('Найдено: '+ITEMS[item.type].name);save();}}loot=loot.filter(item=>item.life>0&&dist(item,p)<600);
 }
 nearby=nearInteract();for(let e of effects){e.life-=dt;if(e.text)e.y-=20*dt;}effects=effects.filter(e=>e.life>0);saveClock+=dt;if(saveClock>=4){saveClock=0;save();}if(noticeTimer>0){noticeTimer-=dt;if(noticeTimer<=0)$('notice').textContent='';}}
function updateCamera(){if(interior!==null){cam.x=(620-view.w)/2;cam.y=(450-view.h)/2;}else{cam.x=p.x-view.w/2;cam.y=p.y-view.h/2;}}
function loop(t){let dt=Math.min(.05,Math.max(0,(t-(last||t))/1000));last=t;if(s&&!paused)step(dt);networkTick(dt);updateCamera();drawWorld();uiClock+=dt;if(uiClock>.11){uiClock=0;if(s)ui();}frameId=requestAnimationFrame(loop);}
const keyMap={ArrowUp:'w',ArrowDown:'s',ArrowLeft:'a',ArrowRight:'d',KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d',w:'w',a:'a',s:'s',d:'d'};
window.addEventListener('keydown',e=>{if(['INPUT','TEXTAREA','SELECT'].includes(e.target?.tagName)||e.target?.isContentEditable)return;let k=keyMap[e.code]||keyMap[e.key]||keyMap[e.key.toLowerCase()];if(k){e.preventDefault();if(!paused)held.add(k);return;}if(e.repeat)return;if(e.code==='Escape'){e.preventDefault();if(mainMenuOpen)showMainMenu();else if(paused)closeModal();else showMainMenu();return;}if(paused||!s)return;if(e.code==='KeyM'){e.preventDefault();mapMenu();}else if(e.code==='KeyV'){e.preventDefault();villageMenu();}else if(e.code==='KeyC'){e.preventDefault();craftMenu();}else if(e.code==='KeyE'){e.preventDefault();interact();}else if(e.code==='KeyQ'){e.preventDefault();quickPotion();}else if(/^Digit[1-5]$/.test(e.code)){e.preventDefault();skill(Number(e.code.slice(-1))-1);}else if(e.code==='KeyI'){e.preventDefault();inventory();}else if(e.code==='Space'){e.preventDefault();attack();}});
window.addEventListener('keyup',e=>{if(['INPUT','TEXTAREA','SELECT'].includes(e.target?.tagName)||e.target?.isContentEditable)return;let k=keyMap[e.code]||keyMap[e.key]||keyMap[e.key.toLowerCase()];if(k)held.delete(k);});
window.addEventListener('blur',()=>{clearInput();save();});document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInput();save();last=0;}});window.addEventListener('pagehide',save);
function point(e){let r=canvas.getBoundingClientRect();return {x:cam.x+(e.clientX-r.left)*view.w/r.width,y:cam.y+(e.clientY-r.top)*view.h/r.height};}
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{if(paused||!s)return;e.preventDefault();canvas.focus({preventScroll:true});try{canvas.setPointerCapture(e.pointerId);}catch(err){}if(e.pointerType==='touch'||e.pointerType==='pen'){touchTarget=point(e);return;}if(e.button===2){blocking=!s?.sailing&&stamina>0;}else if(e.button===0){let q=point(e);attack(Math.atan2(q.y-p.y,q.x-p.x));}});
canvas.addEventListener('pointermove',e=>{if(!paused&&e.pointerType!=='mouse'&&e.buttons&&canvas.hasPointerCapture(e.pointerId))touchTarget=point(e);});
canvas.addEventListener('pointerup',e=>{if(e.button===2)blocking=false;});canvas.addEventListener('pointercancel',()=>{blocking=false;touchTarget=null;});canvas.addEventListener('lostpointercapture',()=>blocking=false);window.addEventListener('mouseup',e=>{if(e.button===2)blocking=false;});
document.querySelectorAll('[data-move]').forEach(b=>{b.addEventListener('pointerdown',e=>{e.preventDefault();if(paused)return;b.setPointerCapture(e.pointerId);mobileMoves.set(e.pointerId,b.dataset.move);b.classList.add('pressed');});let off=e=>{mobileMoves.delete(e.pointerId);b.classList.remove('pressed');};b.addEventListener('pointerup',off);b.addEventListener('pointercancel',off);b.addEventListener('lostpointercapture',off);});
function holdButton(id,on,off){let b=$(id);b.addEventListener('pointerdown',e=>{e.preventDefault();if(paused)return;b.setPointerCapture(e.pointerId);on();b.classList.add('pressed');});for(let evt of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(evt,()=>{off();b.classList.remove('pressed');});}
holdButton('attack',()=>{attackHeld=true;attack();},()=>attackHeld=false);holdButton('block',()=>blocking=stamina>0,()=>blocking=false);
$('sound-toggle').onclick=()=>{SFX.toggle();updateSoundButton();};
function updateSoundButton(){let b=$('sound-toggle');b.textContent=SFX.enabled?'🔊':'🔇';b.title=SFX.enabled?'Выключить звуки':'Включить звуки';b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(SFX.enabled));}updateSoundButton();
$('interact').onclick=interact;$('potion').onclick=quickPotion;$('inventory').onclick=inventory;$('journal').onclick=journal;
function resize(){let mobile=innerWidth<650;view.w=mobile?560:960;view.h=mobile?500:540;let r=settings.resolution==='auto'?(mobile?[720,643]:[1280,720]):settings.resolution.split('x').map(Number);canvas.width=r[0];canvas.height=mobile&&settings.resolution!=='auto'?Math.round(r[0]*view.h/view.w):r[1];ctx.imageSmoothingEnabled=false;updateCamera();}
$('menu').onclick=showMainMenu;$('world-map').onclick=()=>{if(s)mapMenu();};$('village').onclick=()=>{if(s)villageMenu();};$('craft').onclick=()=>{if(s)craftMenu();};$('chat').onclick=chatMenu;
window.addEventListener('resize',resize);
initWorld();resize();if(s)ui();showMainMenu();frameId=requestAnimationFrame(loop);
