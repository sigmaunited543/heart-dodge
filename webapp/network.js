'use strict';
// V6 protocol: browser sends intentions, server owns progression and coordinates.
let socket=null,netReady=false,netId=null,netRoom='',netSendClock=0,netConnectTimeout=null,netPlayers=new Map(),netVillages=[],netSeason=0,netDay=.38,netOffline=null,netTarget=null,netMaxHP=100,netArena=null,netRating=null,netConfig={blueprintGold:5,treasuryLimit:10},netSocial={},netRequest=0,netCallbacks=new Map(),netEndpoint='',netBrowserToken='';
const networkActive=()=>netReady;
const networkDay=()=>netDay,networkSeason=()=>netSeason;
function onlineVillages(){return netReady?netVillages:[];}
function onlinePlayers(){return netReady?[...netPlayers.values()]:[];}
function sendNet(data){if(socket&&socket.readyState===1){try{socket.send(JSON.stringify(data));return true;}catch{}}return false;}
function tokenKey(endpoint){return 'heart-dodge-account-v6:'+endpoint;}
function storedToken(endpoint){try{return localStorage.getItem(tokenKey(endpoint))||'';}catch{return '';}}
function disconnectNetwork(notifyUser=false){let old=socket;socket=null;netReady=false;netId=null;netPlayers.clear();netVillages=[];netCallbacks.clear();netArena=null;netRating=null;netTarget=null;netSocial={};if(netConnectTimeout){clearTimeout(netConnectTimeout);netConnectTimeout=null;}if(old){old.onclose=null;old.onerror=null;old.onmessage=null;try{old.close();}catch{}enemies=[];shots=[];spawnTimer=.5;}
 if(netOffline){s=netOffline.s;p=netOffline.p;netOffline=null;interior=null;hotbarRace=null;attackAnim=null;clearInput();}if(notifyUser&&s)notice(tr('disconnected'));}
function networkFailure(msg){disconnectNetwork(false);mainMenuOpen=true;let m=modal(tr('connectionError'),false);para(m,msg);para(m,tr('offlineSeparate'),'muted');m.append(button(tr('servers'),serverMenu),button(tr('mainMenu'),showMainMenu));}
function connectNetwork(config){
 disconnectNetwork(false);pendingServer=null;mainMenuOpen=true;let m=modal(tr('connecting'),false);para(m,config.room);para(m,config.endpoint,'muted');m.append(button(tr('cancel'),()=>{disconnectNetwork(false);serverMenu();}));
 if(typeof WebSocket==='undefined'){networkFailure('WebSocket unavailable');return;}
 netOffline={s,p:{...p}};netEndpoint=config.endpoint;netBrowserToken='';
 try{let ws=new WebSocket(config.endpoint);socket=ws;netConnectTimeout=setTimeout(()=>{if(socket===ws&&!netReady)networkFailure('Connection timeout');},8000);ws.onopen=()=>{
  // Telegram credentials are automatically sent only to the same HTTPS origin.
  let sameOrigin=config.endpoint===localEndpoint(),initData=sameOrigin&&config.endpoint.startsWith('wss:')&&!config.browser?tg?.initData||'':'';
  sendNet({type:'join',version:6,room:config.room,name:config.name,race:config.race||s?.race||'human',initData,token:initData?'':config.token||''});
 };ws.onmessage=ev=>{if(socket!==ws)return;try{receiveNet(JSON.parse(ev.data));}catch(e){console.warn('Invalid server message',e);}};ws.onerror=()=>{if(socket===ws)networkFailure('Connection failed');};ws.onclose=()=>{if(socket===ws)networkFailure('Connection closed');};}
 catch{networkFailure('Invalid server address');}
}
function applyNetProfile(profile,hp){if(!profile)return;let was=s?.sailing,old=s?.level;s=profile;guardTime=s.guard?1:0;rageTime=s.rage?1:0;netMaxHP=hp||netMaxHP;if(!netTarget||was!==s.sailing||dist(p,s)>260){p.x=s.x;p.y=s.y;touchTarget=null;}netTarget={x:s.x,y:s.y};p.face=s.face||p.face;p.phase=s.phase||0;interior=null;if(old&&s.level>old)SFX.play('level');}
function receiveNet(m){
 if(m.type==='error'){networkFailure(String(m.message||'Server error'));return;}
 if(m.type==='welcome'){clearTimeout(netConnectTimeout);netReady=true;netId=m.id;netRoom=m.room;netConfig=m.config||netConfig;netBrowserToken=m.token||storedToken(netEndpoint);if(m.token)try{localStorage.setItem(tokenKey(netEndpoint),m.token);}catch{}mainMenuOpen=false;enemies=[];shots=[];loot=[];applyNetProfile(m.profile,m.maxHP);closeModal();notice(tr('onlineWelcome'));return;}
 if(!netReady)return;
 if(m.type==='snapshot'){
  applyNetProfile(m.self,m.maxHP);stamina=m.stamina;netArena=m.arena;netRating=m.rating;netDay=Number.isFinite(m.time)?m.time:netDay;netSeason=Number.isInteger(m.season)?clamp(m.season,0,3):0;netVillages=Array.isArray(m.villages)?m.villages:[];
  let current=new Set();for(let r of m.players||[]){if(r.id===netId||r.inside)continue;current.add(r.id);let old=netPlayers.get(r.id);if(!old)netPlayers.set(r.id,{...r,targetX:r.x,targetY:r.y});else{let x=old.x,y=old.y;Object.assign(old,r,{x,y,targetX:r.x,targetY:r.y});}}
  for(let id of netPlayers.keys())if(!current.has(id))netPlayers.delete(id);
  if(!s.sailing){let old=new Map(enemies.map(e=>[e.id,e]));enemies=(m.enemies||[]).filter(e=>CLASSES[e.cls]).map(e=>({...e,phase:(old.get(e.id)?.phase||0)+Math.hypot(e.x-(old.get(e.id)?.x??e.x),e.y-(old.get(e.id)?.y??e.y))*.18,idle:e.idle||0,flash:Math.max(0,(old.get(e.id)?.hp??e.hp)>e.hp?.2:0),moving:!!old.get(e.id)&&Math.hypot(e.x-old.get(e.id).x,e.y-old.get(e.id).y)>1}));shots=m.shots||[];}else{enemies=[];shots=[];}
  $('online-status').textContent='● '+m.count+' '+tr('online')+(netRating?' · '+netRating.rating+' ELO':'');return;
 }
 if(m.type==='action_result'){let cb=netCallbacks.get(m.req);netCallbacks.delete(m.req);if(m.ok){applyNetProfile(m.profile,m.maxHP);if(cb)cb();SFX.play('buy');ui();}else {notice(m.message||tr('denied'),5);if(paused){let old=document.getElementById('action-error');if(old)old.remove();let err=para($('modal'),m.message||tr('denied'),'action-error');err.id='action-error';}}return;}
 if(m.type==='social'){netSocial=m;let cb=netCallbacks.get(m.req);if(cb){netCallbacks.delete(m.req);cb();}return;}
 if(m.type==='reward'){SFX.play('kill');floatText('+'+m.gold+' ◈  +'+m.xp+' XP',m.enemy.x,m.enemy.y-30,'#f6d28e');return;}
 if(m.type==='hurt'){SFX.play('hurt');floatText('−'+m.damage,p.x,p.y-27,'#f69b97');return;}
 if(m.type==='notice'){notice(m.message,6);return;}
 if(m.type==='chat'){let log=$('chat-log'),line=document.createElement('div');line.textContent=String(m.name).slice(0,24)+': '+String(m.text).slice(0,160);log.append(line);while(log.children.length>8)log.children[0].remove();let thread=document.getElementById('chat-thread');if(thread){let copy=document.createElement('div');copy.textContent=line.textContent;thread.append(copy);while(thread.children.length>24)thread.children[0].remove();}}
}
function onlineAction(op,args={},callback=null){if(!netReady)return false;if(netCallbacks.size>24){notice(tr('wait'));return false;}let req=++netRequest;if(callback)netCallbacks.set(req,callback);sendNet({type:'action',req,op,...args});return false;}
function networkTick(dt){if(!netReady||!s)return;netSendClock+=dt;for(let r of netPlayers.values()){let k=Math.min(1,dt*13);r.x+=(r.targetX-r.x)*k;r.y+=(r.targetY-r.y)*k;}if(netTarget){let k=Math.min(1,dt*17);p.x+=(netTarget.x-p.x)*k;p.y+=(netTarget.y-p.y)*k;}if(netSendClock>=.10){netSendClock=0;let v=paused?{dx:0,dy:0}:inputVector();sendNet({type:'input',...v,angle:p.angle,block:!paused&&blocking});}}
function netTeleport(){}
function netAttack(a){if(netReady)sendNet({type:'attack',angle:a});}
function netSkill(i){if(netReady)sendNet({type:'skill',index:i});}
function chatMenu(){if(!networkActive()){notice(tr('onlineOnly'));return;}let m=modal(tr('chat'));let log=$('chat-log');para(m,tr('chatInfo'));let inp=document.createElement('input');inp.type='text';inp.maxLength=160;inp.className='game-input';inp.placeholder=tr('message');m.append(inp,button(tr('send'),()=>{let text=inp.value.trim();if(text){sendNet({type:'chat',text});inp.value='';}}));let copy=document.createElement('div');copy.id='chat-thread';for(let el of log.children)para(copy,el.textContent);m.append(copy);}
