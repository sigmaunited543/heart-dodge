'use strict';
const LEVELS=[5,15,35,65,100];
const ZW=2400,ZH=1200,GAP=240,STRIDE=ZW+GAP,BRIDGE_Y=550,BRIDGE_H=100;
const ZONES=[
 {name:'Забытый посёлок',ground:'#506754',dark:'#415b4c',grass:'#779064',path:'#9b9777',edge:'#344b40',min:1,story:'Эдгар ждёт тебя в посёлке. Узнай, что стало с Сердцем мира.',forge:'Кузница Торина'},
 {name:'Шепчущий лес',ground:'#365b49',dark:'#2f5141',grass:'#51795a',path:'#89916c',edge:'#234638',min:10,story:'В лесу скрывается первый хранитель осколка.',forge:'Лесная кузня'},
 {name:'Крепость Пепла',ground:'#655b56',dark:'#514944',grass:'#867567',path:'#a38f77',edge:'#3b3537',min:27,story:'Среди пепла бродят рыцари и колдуны. Найди второй осколок.',forge:'Горн Пепла'},
 {name:'Сердце Пустоты',ground:'#4e456b',dark:'#443c5d',grass:'#776488',path:'#8e7890',edge:'#30283f',min:48,story:'Третий осколок охраняет повелитель Пустоты.',forge:'Кузня рунического света'}
];
const RACES={
 human:{name:'Человек',icon:'✦',skin:'#e6b48c',hair:'#503b37',cloth:'#445e9d',accent:'#e4c78c',desc:'Универсальный боец. +10% опыта, торговцы дружелюбны.',hp:100,speed:178,damage:1,price:1,xp:1.1,skills:[
 ['✦','Решительный удар','cleave',8,1.9,'Широкий удар по врагам рядом.'],['✚','Второе дыхание','heal',24,.35,'Восстанавливает 35% здоровья.'],['▰','Стена щитов','guard',25,5,'5 сек. усиленной защиты.'],['⚡','Героический рывок','dash',15,2.1,'Рывок и удар впереди.'],['☀','Свет сердца','nova',36,4.2,'Мощная волна в большом радиусе.']]},
 elf:{name:'Эльф',icon:'❧',skin:'#ebd1ac',hair:'#d8e6ab',cloth:'#3b8c71',accent:'#bfe2a3',desc:'Быстрое движение, магия природы. Меньше здоровья.',hp:88,speed:205,damage:1,price:1,xp:1,skills:[
 ['➶','Звёздная стрела','bolt',6,2.0,'Дальний удар по ближайшей цели.'],['❧','Лесное дыхание','heal',20,.42,'Восстанавливает 42% здоровья.'],['❄','Ледяные корни','snare',18,1.5,'Урон и замедление ближайших врагов.'],['◈','Шаг ветра','dash',10,1.8,'Быстрый рывок с ударом.'],['☾','Лунная буря','nova',32,4.5,'Вспышка лунной магии вокруг героя.']]},
 dwarf:{name:'Дварф',icon:'⚒',skin:'#d9a377',hair:'#a96640',cloth:'#8d7050',accent:'#e3ae68',desc:'+25 HP, крепкая защита, скидка 10% в кузнице.',hp:125,speed:158,damage:1.05,price:.9,xp:1,skills:[
 ['⚒','Удар молота','cleave',9,2.3,'Сильный удар по области.'],['▰','Каменная кожа','guard',20,7,'7 сек. усиленной защиты.'],['✚','Горное сердце','heal',24,.45,'Восстанавливает 45% здоровья.'],['◆','Землетрясение','snare',22,2.5,'Урон и замедление врагов.'],['☄','Гнев горы','nova',36,5,'Грозная ударная волна.']]},
 orc:{name:'Орк',icon:'⚔',skin:'#86ad70',hair:'#333e32',cloth:'#956146',accent:'#d7b171',desc:'+20 HP и +12% урона. NPC встречают настороженно (+10% к ценам в кузницах).',hp:120,speed:170,damage:1.12,price:1.1,xp:1,skills:[
 ['⚔','Яростный удар','cleave',7,2.4,'Мощный размашистый удар.'],['☄','Боевой натиск','dash',12,2.2,'Рывок к противнику.'],['✚','Воля орка','heal',25,.38,'Восстанавливает 38% здоровья.'],['⚡','Берсерк','rage',28,8,'8 сек. повышенного урона.'],['✸','Громовая ярость','nova',34,5.1,'Разрушительная волна вокруг героя.']]}
};
const RARITIES=[
 {name:'Обычный',hp:40,damage:5,gold:5,xp:27,color:'#b7d6ac'},
 {name:'Редкий',hp:80,damage:10,gold:15,xp:48,color:'#65bce6'},
 {name:'Эпический',hp:150,damage:15,gold:30,xp:83,color:'#bc95ef'},
 {name:'Легендарный',hp:250,damage:20,gold:60,xp:145,color:'#ffc176'},
 {name:'Мифический',hp:400,damage:30,gold:100,xp:230,color:'#f28d9b'}
];
const CLASSES={
 slime:{name:'Слизень',kind:'leap',weapon:'кислота',speed:76,range:105,color:'#72bc8a',sprite:'slime'},
 wolf:{name:'Теневой зверь',kind:'leap',weapon:'когти',speed:108,range:118,color:'#9b9db6',sprite:'beast'},
 raider:{name:'Разбойник',kind:'melee',weapon:'клинок',speed:95,range:51,color:'#ba8f70',sprite:'raider'},
 archer:{name:'Лесной лучник',kind:'ranged',weapon:'лук',speed:78,range:205,color:'#a8bb76',sprite:'archer'},
 guard:{name:'Пепельный страж',kind:'guard',weapon:'меч и щит',speed:63,range:64,color:'#aab9bd',sprite:'guard'},
 mage:{name:'Колдун Пустоты',kind:'magic',weapon:'посох',speed:64,range:235,color:'#bd91dc',sprite:'mage'},
 wraith:{name:'Ночной призрак',kind:'magic',weapon:'теневые сферы',speed:88,range:175,color:'#94bce0',sprite:'wraith'},
 boss:{name:'Повелитель Пустоты',kind:'boss',weapon:'рунический посох',speed:72,range:250,color:'#eaa5af',sprite:'boss'}
};
// Keep the first seven IDs unchanged: v3 saves store equipment by index.
const WEAPON_TYPES={
 sword:{name:'Меч',icon:'⚔',mode:'swing',cd:.43,duration:.32,arc:1.17,desc:'Быстрый широкий взмах'},
 spear:{name:'Копьё',icon:'➶',mode:'thrust',cd:.55,duration:.37,arc:.32,desc:'Длинный колющий удар'},
 axe:{name:'Секира',icon:'🪓',mode:'chop',cd:.79,duration:.52,arc:1.42,desc:'Медленный мощный удар по области'},
 bow:{name:'Лук',icon:'🏹',mode:'arrow',cd:.69,duration:.46,speed:460,desc:'Стрела поражает первую цель'},
 crossbow:{name:'Арбалет',icon:'➹',mode:'bolt',cd:1.08,duration:.62,speed:650,desc:'Мощный дальний выстрел'},
 hammer:{name:'Молот',icon:'⚒',mode:'slam',cd:.95,duration:.56,arc:1.05,desc:'Тяжёлый удар с кратким оглушением'},
 daggers:{name:'Кинжалы',icon:'✦',mode:'double',cd:.29,duration:.25,arc:.8,desc:'Два быстрых коротких удара'},
 staff:{name:'Посох',icon:'✧',mode:'orb',cd:.82,duration:.49,speed:310,desc:'Магическая сфера с уроном по области'}
};
const WEAPONS=[
 {name:'Деревянный меч',type:'sword',dmg:12,range:62,cost:0,level:1,color:'#bba37d'},
 {name:'Стальной меч',type:'sword',dmg:23,range:67,cost:25,level:3,color:'#d4dde2'},
 {name:'Клинок следопыта',type:'sword',dmg:34,range:70,cost:70,level:10,color:'#a8d7ba'},
 {name:'Пепельный топор',type:'axe',dmg:52,range:84,cost:150,level:20,color:'#f0aa76'},
 {name:'Рунический меч',type:'sword',dmg:75,range:80,cost:280,level:35,color:'#af9ce8'},
 {name:'Клинок звёзд',type:'sword',dmg:110,range:87,cost:520,level:60,color:'#f5d894'},
 {name:'Меч Сердца',type:'sword',dmg:160,range:94,cost:900,level:85,color:'#f5a7b3'},
 {name:'Охотничье копьё',type:'spear',dmg:18,range:118,cost:15,level:1,color:'#b6c8c0'},
 {name:'Лесной лук',type:'bow',dmg:16,range:280,cost:20,level:1,color:'#b4d68c'},
 {name:'Парные кинжалы',type:'daggers',dmg:16,range:50,cost:18,level:1,color:'#cdd8dd'},
 {name:'Железная секира',type:'axe',dmg:32,range:78,cost:35,level:3,color:'#c5c6cf'},
 {name:'Дорожный арбалет',type:'crossbow',dmg:35,range:330,cost:48,level:5,color:'#e6c095'},
 {name:'Боевой молот',type:'hammer',dmg:41,range:78,cost:75,level:8,color:'#a7bacb'},
 {name:'Посох странника',type:'staff',dmg:30,range:240,cost:65,level:8,color:'#b7a3ef'},
 {name:'Лунное копьё',type:'spear',dmg:52,range:136,cost:130,level:18,color:'#d3e2be'},
 {name:'Лук шёпота',type:'bow',dmg:48,range:310,cost:150,level:20,color:'#a4e6b9'},
 {name:'Кинжалы Пустоты',type:'daggers',dmg:51,range:58,cost:190,level:25,color:'#b395ed'},
 {name:'Арбалет хранителя',type:'crossbow',dmg:95,range:350,cost:300,level:35,color:'#e7ba77'},
 {name:'Грозовой молот',type:'hammer',dmg:113,range:92,cost:335,level:35,color:'#b8d7ed'},
 {name:'Посох Пустоты',type:'staff',dmg:72,range:280,cost:320,level:35,color:'#c390e7'},
 {name:'Секира звёзд',type:'axe',dmg:180,range:102,cost:680,level:65,color:'#f5cd8a'},
 {name:'Копьё Сердца',type:'spear',dmg:164,range:152,cost:900,level:85,color:'#f5a7b3'},
 {name:'Лук Сердца',type:'bow',dmg:136,range:345,cost:900,level:85,color:'#f5a7b3'},
 {name:'Арбалет Сердца',type:'crossbow',dmg:226,range:370,cost:960,level:85,color:'#f5a7b3'},
 {name:'Молот Сердца',type:'hammer',dmg:218,range:103,cost:950,level:85,color:'#f5a7b3'},
 {name:'Кинжалы Сердца',type:'daggers',dmg:114,range:62,cost:880,level:85,color:'#f5a7b3'},
 {name:'Посох Сердца',type:'staff',dmg:148,range:315,cost:930,level:85,color:'#f5a7b3'}
];
const SPAWN={day:9,night:13,interval:3.2,nightInterval:2.1,burst:3,near:215,far:460,despawn:790,leash:420,aggro:{leap:105,melee:110,guard:120,ranged:135,magic:145,boss:165}};
const ARMORS=[
 {name:'Дорожная одежда',def:0,cost:0,level:1,color:null},
 {name:'Кожаный доспех',def:.09,cost:20,level:2,color:'#98795a'},
 {name:'Кольчуга',def:.17,cost:60,level:8,color:'#9fa9ae'},
 {name:'Стальной доспех',def:.25,cost:130,level:18,color:'#b9c9cf'},
 {name:'Рунический панцирь',def:.34,cost:260,level:35,color:'#9d8bd4'},
 {name:'Доспех света',def:.44,cost:500,level:60,color:'#e3c88b'},
 {name:'Доспех Сердца',def:.53,cost:850,level:85,color:'#de969c'}
];
const ITEMS={small:{name:'Малое зелье',hp:35,color:'#d98987'},large:{name:'Большое зелье',hp:85,color:'#d881ae'},heart:{name:'Целебное сердце',hp:99999,color:'#f0b3c2'},herb:{name:'Лунная трава',color:'#9cda99'}};
const needXP=l=>Math.round(65*Math.pow(l,1.28)+2*(l-1));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const angleDiff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
