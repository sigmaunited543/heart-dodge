'use strict';
const LEVELS=[5,15,35,65,100];
const ZW=2600,ZH=4000,STRIDE=ZW,MAIN_W=ZW*4,COAST_R=360;
const WORLD_BOUNDS={left:-2500,top:-2400,right:MAIN_W+2500,bottom:ZH+2500};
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
 pirate:{name:'Морской пират',kind:'melee',weapon:'сабля',speed:103,range:60,color:'#c79870',sprite:'pirate'},
 pirateArcher:{name:'Пират-стрелок',kind:'ranged',weapon:'лук',speed:82,range:210,color:'#b99583',sprite:'pirateArcher'},
 tideBoss:{name:'Владыка прилива',kind:'boss',weapon:'трезубец',speed:76,range:255,color:'#73d6d5',sprite:'boss'},
 emberBoss:{name:'Капитан Пепла',kind:'boss',weapon:'пламенная сабля',speed:87,range:230,color:'#ffae6d',sprite:'boss'},
 frostBoss:{name:'Ледяной адмирал',kind:'boss',weapon:'ледяные сферы',speed:68,range:270,color:'#b3dffa',sprite:'boss'},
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
const ITEMS={wood:{name:'Древесина',color:'#b48c59',icon:'◈'},stone:{name:'Камень',color:'#a9abb0',icon:'◆'},ore:{name:'Железная руда',color:'#adb6c9',icon:'⛏'},fiber:{name:'Льняное волокно',color:'#d9c68c',icon:'❋'},berries:{name:'Лесные ягоды',color:'#c9718b',icon:'✿'},fish:{name:'Рыба',color:'#91d8db',icon:'◂'},plank:{name:'Доски',color:'#cb9c64',icon:'▰'},rope:{name:'Канат',color:'#d5b97b',icon:'◎'},ingot:{name:'Железный слиток',color:'#d2dbe3',icon:'▣'},food:{name:'Припасы',color:'#e4c078',icon:'✚'},pearl:{name:'Морская жемчужина',color:'#f5e1e9',icon:'●'},cloth:{name:'Ткань',color:'#b9a2c6',icon:'▱'},small:{name:'Малое зелье',hp:35,color:'#d98987'},large:{name:'Большое зелье',hp:85,color:'#d881ae'},heart:{name:'Целебное сердце',hp:99999,color:'#f0b3c2'},herb:{name:'Лунная трава',color:'#9cda99'}};
const needXP=l=>Math.round(65*Math.pow(l,1.28)+2*(l-1));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const angleDiff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));

const DOCKS=[
 {id:'northwest',name:'Пристань Рассвета',captain:'Капитан Марен',x:480,y:85,waterX:480,waterY:-65,side:'north'},
 {id:'northeast',name:'Гавань Северной звезды',captain:'Капитан Сайла',x:MAIN_W-480,y:85,waterX:MAIN_W-480,waterY:-65,side:'north'},
 {id:'southwest',name:'Южный маяк',captain:'Капитан Бранн',x:480,y:ZH-85,waterX:480,waterY:ZH+65,side:'south'},
 {id:'southeast',name:'Гавань Заката',captain:'Капитан Нери',x:MAIN_W-480,y:ZH-85,waterX:MAIN_W-480,waterY:ZH+65,side:'south'}
];
const ISLANDS=[
 {id:'mist',name:'Остров Туманных парусов',x:1300,y:-1080,rx:510,ry:340,zone:0,waterX:1300,waterY:-680,landX:1300,landY:-820,side:'south',gold:45,pearl:2},
 {id:'amber',name:'Янтарный остров',x:9100,y:-1260,rx:570,ry:400,zone:2,waterX:9100,waterY:-800,landX:9100,landY:-940,side:'south',gold:110,pearl:4},
 {id:'cove',name:'Бухта Вольных',x:1350,y:5220,rx:590,ry:400,zone:1,waterX:1350,waterY:4760,landX:1350,landY:4900,side:'north',gold:75,pearl:3},
 {id:'skull',name:'Остров Чёрного флага',x:9050,y:5200,rx:640,ry:450,zone:3,waterX:9050,waterY:4690,landX:9050,landY:4830,side:'north',gold:160,pearl:5},
 {id:'west',name:'Жемчужный риф',x:-1390,y:2050,rx:500,ry:420,zone:0,waterX:-830,waterY:2050,landX:-970,landY:2050,side:'east',gold:55,pearl:3},
 {id:'east',name:'Остров Бурь',x:MAIN_W+1370,y:2100,rx:520,ry:410,zone:2,waterX:MAIN_W+790,waterY:2100,landX:MAIN_W+930,landY:2100,side:'west',gold:125,pearl:4}
];
const SEASONS=[
 {name:'Весна',icon:'❀',grass:['#477b53','#38684d','#6d7962','#645e83'],light:'#b8d799',leaf:['#397747','#619750','#95bc69'],detail:'#d7a6bb'},
 {name:'Лето',icon:'☀',grass:['#54794b','#386644','#777a55','#696383'],light:'#cfdf8c',leaf:['#2e693f','#518545','#92b65c'],detail:'#e5d38c'},
 {name:'Осень',icon:'🍂',grass:['#777149','#626740','#827054','#795b74'],light:'#dfc385',leaf:['#8f593b','#bd793e','#dbaa53'],detail:'#d78b51'},
 {name:'Зима',icon:'❄',grass:['#aebebe','#9caeb1','#bbb9b0','#a4a8bd'],light:'#e5eff0',leaf:['#426375','#6f929e','#d9e7ea'],detail:'#f2f6f7'}
];
const RECIPES={
 plank:{name:'Доски ×2',cost:{wood:3},out:{plank:2}},
 rope:{name:'Канат ×2',cost:{fiber:3},out:{rope:2}},
 ingot:{name:'Железный слиток',cost:{ore:3,wood:1},out:{ingot:1}},
 cloth:{name:'Ткань ×2',cost:{fiber:4},out:{cloth:2}},
 food:{name:'Припасы ×3',cost:{berries:3,fish:2},out:{food:3}},
 bread:{name:'Ягодные припасы ×2',cost:{berries:4,wood:1},out:{food:2}},
 small:{name:'Малое зелье',cost:{herb:2,berries:1},out:{small:1}},
 large:{name:'Большое зелье',cost:{small:2,herb:2},out:{large:1}}
};
const SHIPS=[
 null,
 {name:'Шлюп',speed:260,hp:100,cost:{plank:8,rope:4,cloth:2,gold:8}},
 {name:'Бригантина',speed:345,hp:170,cost:{plank:20,rope:10,ingot:8,cloth:6,gold:65}},
 {name:'Каравелла',speed:430,hp:260,cost:{plank:35,rope:16,ingot:15,cloth:12,pearl:3,gold:125}}
];
const VILLAGE_BUILDINGS={
 houses:{name:'Жилые дома',desc:'Увеличивают вместимость посёлка',cost:{plank:6,stone:5,cloth:2}},
 well:{name:'Колодец',desc:'Комфорт и питьевая вода',cost:{stone:8,rope:2}},
 farm:{name:'Ферма',desc:'Производит продовольствие',cost:{wood:8,stone:4,berries:3}},
 workshop:{name:'Мастерская',desc:'Производит древесину и руду',cost:{plank:8,stone:6,ingot:2}},
 tavern:{name:'Таверна',desc:'Комфорт и приток поселенцев',cost:{plank:8,stone:6,food:4}},
 barracks:{name:'Казармы',desc:'Позволяют нанимать бойцов и усиливать гарнизон',cost:{plank:10,stone:8,ingot:3}}
};
const NPC_QUESTS=[
 {text:'Принеси 8 древесины для восстановления посёлка.',cost:{wood:8},reward:{gold:8,herb:3},xp:35},
 {text:'Принеси 6 волокон и 4 ягоды для лекарей леса.',cost:{fiber:6,berries:4},reward:{gold:15,small:2},xp:70},
 {text:'Принеси 5 железных слитков для ремонтных работ.',cost:{ingot:5},reward:{gold:35,large:2},xp:125},
 {text:'Принеси 3 морские жемчужины для ритуала.',cost:{pearl:3},reward:{gold:70,heart:1},xp:220}
];
function monsterReward(e){let rarity=RARITIES[e.r],xp=2*Math.round(rarity.xp*(1+(needXP(e.lv)/65-1)*.16));return {xp:e.r===0?Math.max(1,Math.round(xp/3.5)):xp,gold:Math.max(1,Math.round(rarity.gold/2.5))};}
