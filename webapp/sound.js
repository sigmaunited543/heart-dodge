'use strict';
// Original, short procedural sound effects. No audio files or external service.
// Audio unlocks only after a real user gesture, including Telegram mobile WebViews.
const SFX=(()=>{
 let ac=null,master=null,noise=null,lastHit=-1,enabled=true;
 try{enabled=localStorage.getItem('heart-dodge-sound')!=='off';}catch{}
 function unlock(){
  if(!enabled)return;
  try{
   if(!ac){const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;ac=new Audio();master=ac.createGain();master.gain.value=.28;master.connect(ac.destination);noise=ac.createBuffer(1,ac.sampleRate*.45,ac.sampleRate);const data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;}
   if(ac.state==='suspended')ac.resume().catch(()=>{});
  }catch{}
 }
 function tone(t,f,end,d,vol=.16,type='triangle'){
  const o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,end),t+d);g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(vol,t+.008);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g);g.connect(master);o.start(t);o.stop(t+d+.03);
 }
 function air(t,d,f,end,vol=.25){
  const n=ac.createBufferSource(),g=ac.createGain(),filter=ac.createBiquadFilter();n.buffer=noise;filter.type='bandpass';filter.Q.value=.8;filter.frequency.setValueAtTime(f,t);filter.frequency.exponentialRampToValueAtTime(Math.max(40,end),t+d);g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(vol,t+.014);g.gain.exponentialRampToValueAtTime(.001,t+d);n.connect(filter);filter.connect(g);g.connect(master);n.start(t);n.stop(t+d+.02);
 }
 function play(id){
  if(!enabled||!ac||ac.state!=='running')return;
  try{const t=ac.currentTime;
   switch(id){
    case 'sword':air(t,.15,2600,650,.31);tone(t+.035,820,460,.1,.09);break;
    case 'spear':air(t,.14,3900,1250,.23);tone(t,650,240,.12,.08);break;
    case 'axe':air(t,.23,1400,210,.43);tone(t+.10,145,54,.18,.19);break;
    case 'hammer':air(t,.12,900,140,.38);tone(t+.08,105,34,.24,.3,'sine');break;
    case 'daggers':air(t,.08,4000,1100,.23);air(t+.10,.08,3800,900,.21);break;
    case 'bow':tone(t,240,83,.12,.22,'triangle');air(t+.025,.16,2800,500,.17);break;
    case 'crossbow':air(t,.075,1600,290,.48);tone(t,160,63,.12,.18,'square');air(t+.06,.13,4100,800,.15);break;
    case 'staff':tone(t,220,570,.24,.18,'sine');tone(t+.035,440,1070,.27,.12,'sine');break;
    case 'hit':if(t-lastHit<.07)break;lastHit=t;air(t,.07,950,155,.32);tone(t,92,42,.08,.17);break;
    case 'block':tone(t,750,210,.16,.17,'triangle');air(t,.08,3300,900,.2);break;
    case 'hurt':tone(t,155,60,.19,.24);air(t,.1,420,120,.2);break;
    case 'kill':tone(t,340,185,.14,.12);break;
    case 'level':tone(t,440,530,.13,.14,'sine');tone(t+.12,660,780,.23,.15,'sine');break;
    case 'heal':tone(t,210,630,.28,.16,'sine');break;
    case 'buy':tone(t,610,970,.16,.15);break;
    case 'alert':tone(t,245,165,.13,.10);break;
   }
  }catch{}
 }
 function toggle(){enabled=!enabled;try{localStorage.setItem('heart-dodge-sound',enabled?'on':'off');}catch{}if(master)master.gain.value=enabled?.28:0;if(enabled)unlock();return enabled;}
 for(const ev of ['pointerdown','touchend','keydown'])window.addEventListener(ev,unlock,{passive:true});
 return {play,toggle,unlock,get enabled(){return enabled;}};
})();
