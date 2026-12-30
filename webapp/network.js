'use strict';
// WebSocket transport for co-operative rooms. The Python server owns shared NPC HP,
// targets, attacks, projectiles and kill rewards. Inventory and settlement remain local.
let socket=null,netReady=false,netId=null,netRoom='',netSendClock=0,netConnectTimeout=null,netPlayers=new Map(),netVillages=[],netSeason=0,netDay=.38;
const networkActive=()=>netReady;
const networkDay=()=>netDay,networkSeason=()=>netSeason;
function onlineVillages(){return netReady?netVillages:[];}
function onlinePlayers(){return netReady?[...netPlayers.values()]:[];}
function sendNet(data){if(socket&&socket.readyState===1){try{socket.send(JSON.stringify(data));return true;}catch{}}return false;}
function netProfile(){let locationPoint=interior!==null?returnPoint:p;return {x:locationPoint?.x??p.x,y:locationPoint?.y??p.y,race:s.race,level:s.level,weapon:s.weapon,armor:s.armor,face:p.face,angle:p.angle,phase:p.phase,sailing:!!s.sailing,ship:s.ship,inside:interior!==null,blocking:!!blocking,guard:guardTime>0,rage:rageTime>0,kills:s.kills,relics:s.relics,village:s.village?{name:s.village.name,x:s.village.x,y:s.village.y,level:s.village.level,pop:s.village.pop,army:s.village.army,buildings:s.village.buildings}:null};}
function disconnectNetwork(notifyUser=false){let old=socket;socket=null;netReady=false;netId=null;netPlayers.clear();netVillages=[];if(netConnectTimeout){clearTimeout(netConnectTimeout);netConnectTimeout=null;}if(old){old.onclose=null;old.onerror=null;old.onmessage=null;try{old.close();}catch{}enemies=[];shots=[];spawnTimer=.5;}if(notifyUser&&s)notice('Отключено от сервера.');}
function networkFailure(msg){disconnectNetwork(false);if(s)save();mainMenuOpen=true;let m=modal('Сервер недоступен',false);para(m,msg);para(m,'Проверь адрес, запущен ли Python-сервер и соответствует ли протокол WebSocket. Прогресс сохранён.','muted');m.append(button('Вернуться к серверам',serverMenu),button('Играть офлайн',()=>{pendingServer=null;mainMenuOpen=false;closeModal();}));}
function connectNetwork(config){
 disconnectNetwork(false);pendingServer=null;mainMenuOpen=true;let m=modal('Подключение к серверу',false);para(m,'Комната: '+(config.room==='dawn'?'Рассвет':'Сумерки'));para(m,config.endpoint,'muted');m.append(button('Отмена',()=>{disconnectNetwork(false);serverMenu();}));
 if(typeof WebSocket==='undefined'){networkFailure('В этом браузере нет поддержки WebSocket.');return;}
 try{let ws=new WebSocket(config.endpoint);socket=ws;netConnectTimeout=setTimeout(()=>{if(socket===ws&&!netReady)networkFailure('Сервер не ответил за 8 секунд.');},8000);ws.onopen=()=>sendNet({type:'join',version:5,room:config.room,name:config.name,profile:netProfile()});ws.onmessage=ev=>{if(socket!==ws)return;try{receiveNet(JSON.parse(ev.data));}catch(e){console.warn('Invalid server message',e);}};ws.onerror=()=>{if(socket===ws)networkFailure('Не удалось установить соединение.');};ws.onclose=()=>{if(socket===ws)networkFailure(netReady?'Соединение с сервером потеряно.':'Сервер отказался подключить игрока.');};}
 catch{networkFailure('Некорректный адрес сервера.');}
}
function receiveNet(m){
 if(m.type==='error'){networkFailure(String(m.message||'Ошибка сервера'));return;}
 if(m.type==='welcome'){clearTimeout(netConnectTimeout);netReady=true;netId=m.id;netRoom=m.room;mainMenuOpen=false;enemies=[];shots=[];loot=[];closeModal();notice('Ты в совместном мире! Другие игроки появятся рядом.');return;}
 if(!netReady)return;
 if(m.type==='snapshot'){
  netDay=Number.isFinite(m.time)?m.time:netDay;netSeason=Number.isInteger(m.season)?clamp(m.season,0,3):0;netVillages=Array.isArray(m.villages)?m.villages:[];
  let current=new Set();for(let r of m.players||[]){if(r.id===netId||r.inside)continue;current.add(r.id);let old=netPlayers.get(r.id);if(!old)netPlayers.set(r.id,{...r,targetX:r.x,targetY:r.y});else{let x=old.x,y=old.y;Object.assign(old,r,{x,y,targetX:r.x,targetY:r.y});}}
  for(let id of netPlayers.keys())if(!current.has(id))netPlayers.delete(id);
  if(interior===null&&!s.sailing){let old=new Map(enemies.map(e=>[e.id,e]));enemies=(m.enemies||[]).filter(e=>CLASSES[e.cls]).map(e=>({...e,phase:(old.get(e.id)?.phase||0)+Math.hypot(e.x-(old.get(e.id)?.x??e.x),e.y-(old.get(e.id)?.y??e.y))*.18,idle:e.idle||0,flash:Math.max(0,(old.get(e.id)?.hp??e.hp)>e.hp?.2:0),moving:!!old.get(e.id)&&Math.hypot(e.x-old.get(e.id).x,e.y-old.get(e.id).y)>1}));shots=m.shots||[];}else{enemies=[];shots=[];}
  $('online-status').textContent='● '+m.count+' онлайн';return;
 }
 if(m.type==='reward'){if(m.enemy&&RARITIES[m.enemy.r])reward(m.enemy);return;}
 if(m.type==='hurt'){if(!s.sailing&&interior===null)hurt(Number(m.damage)||0);return;}
 if(m.type==='chat'){let log=$('chat-log'),line=document.createElement('div');line.textContent=String(m.name).slice(0,24)+': '+String(m.text).slice(0,160);log.append(line);while(log.children.length>8)log.children[0].remove();let thread=document.getElementById('chat-thread');if(thread){let copy=document.createElement('div');copy.textContent=line.textContent;thread.append(copy);while(thread.children.length>24)thread.children[0].remove();}return;}
}
function networkTick(dt){if(!netReady||!s)return;netSendClock+=dt;for(let r of netPlayers.values()){let k=Math.min(1,dt*13);r.x+=(r.targetX-r.x)*k;r.y+=(r.targetY-r.y)*k;}if(netSendClock>=.10){netSendClock=0;sendNet({type:'state',profile:netProfile()});}}
function netTeleport(){if(netReady&&s)sendNet({type:'state',profile:netProfile(),transition:true});}
function netAttack(a){if(netReady)sendNet({type:'attack',angle:a,profile:netProfile()});}
function netSkill(i){if(netReady)sendNet({type:'skill',index:i,profile:netProfile()});}
function chatMenu(){if(!networkActive()){notice('Чат доступен только на сервере.');return;}let m=modal('Чат команды');let log=$('chat-log');para(m,'Сообщения комнаты видны всем подключённым игрокам.');let inp=document.createElement('input');inp.type='text';inp.maxLength=160;inp.className='game-input';inp.placeholder='Сообщение…';m.append(inp,button('Отправить',()=>{let text=inp.value.trim();if(text){sendNet({type:'chat',text});inp.value='';}}));let copy=document.createElement('div');copy.id='chat-thread';for(let el of log.children)para(copy,el.textContent);m.append(copy);}
