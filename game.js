(() => {
"use strict";
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const W = canvas.width, H = canvas.height;
const $ = id => document.getElementById(id);
const keys = Object.create(null);
let last = 0, toastTimer = 0, gameState = "playing";
let zone = 0, cameraX = 0, logLines = [];
const zones = [
  {name:"Wald von Eldoria", area:"Wald", width:1900, sky:"#172e43", ground:"#47634b", description:"Ein friedlicher Wald, in dem Schleime und Goblins lauern."},
  {name:"Kristallhöhle", area:"Höhle", width:2100, sky:"#202846", ground:"#4c526f", description:"Eine geheimnisvolle Höhle voller Kristalle und Skelette."},
  {name:"Finsterburg", area:"Burg", width:2300, sky:"#30263c", ground:"#51404a", description:"Die Festung des Schattenkönigs. Hier wartet der Endgegner."}
];
const player = {x:90,y:300,w:32,h:48,vx:0,vy:0,face:1,onGround:false,hp:100,maxHp:100,xp:0,level:1,gold:0,mana:100,attack:12,defense:0,weapon:"Holzschwert",armor:"Reisekleidung",invuln:0,attackTime:0,attackCd:0,anim:0};
const inventory = [
  {id:"potion",name:"Heiltrank",icon:"🧪",qty:2,desc:"Stellt 35 Lebenspunkte wieder her.",type:"consumable"},
  {id:"wood",name:"Holzschwert",icon:"🗡️",qty:1,desc:"+0 Angriff · Startwaffe",type:"weapon",power:0},
  {id:"leather",name:"Lederweste",icon:"🥋",qty:1,desc:"+3 Verteidigung",type:"armor",power:3}
];
const enemies = [];
const chests = [];
const particles = [];
const platforms = [];
const questState = {slimes:0, chests:0, caveBoss:false, key:false, castleBoss:false};
const quests = [
  {id:"slimes",title:"Wald säubern",desc:"Besiege 3 Schleime.",goal:3,get:()=>questState.slimes,reward:"40 Gold + 30 XP"},
  {id:"chests",title:"Verborgene Schätze",desc:"Öffne 2 Schatztruhen.",goal:2,get:()=>questState.chests,reward:"Heiltrank + 20 XP"},
  {id:"caveBoss",title:"Der Höhlenwächter",desc:"Besiege den Kristallwächter.",goal:1,get:()=>+questState.caveBoss,reward:"Kristallschlüssel"},
  {id:"castleBoss",title:"Das Ende der Finsternis",desc:"Besiege den Schattenkönig.",goal:1,get:()=>+questState.castleBoss,reward:"Königreich gerettet"}
];
function say(msg){logLines.unshift(msg);logLines=logLines.slice(0,8);$("log").innerHTML=logLines.map(x=>`<div class="log-entry">${x}</div>`).join("");}
function toast(msg){const el=$("toast");el.textContent=msg;el.classList.add("show");toastTimer=2.2;}
function addItem(id,name,icon,desc,type,power=0,qty=1){let it=inventory.find(x=>x.id===id);if(it)it.qty+=qty;else inventory.push({id,name,icon,desc,type,power,qty});renderInventory();}
function groundY(){return 470;}
function buildZone(){
  enemies.length=0;chests.length=0;platforms.length=0;particles.length=0;
  const z=zones[zone];
  for(let x=0;x<z.width;x+=220) platforms.push({x,y:groundY(),w:220,h:70});
  for(let i=0;i<7;i++) platforms.push({x:260+i*245,y:370-(i%3)*55,w:100+(i%2)*30,h:16});
  const make=(type,x,y,min,max,hp)=>enemies.push({type,x,y,w:type==="boss"?64:34,h:type==="boss"?66:38,min,max,hp,maxHp:hp,dir:1,speed:type==="boss"?0.85:0.65+Math.random()*.5,attackCd:0,dead:false});
  if(zone===0){make("slime",370,432,320,520,28);make("goblin",690,432,640,850,45);make("slime",1050,432,980,1170,28);make("slime",1380,432,1320,1480,28);make("forestBoss",1600,404,1500,1700,180);}
  if(zone===1){make("skeleton",350,432,300,500,48);make("skeleton",850,432,780,990,48);make("slime",1250,432,1180,1370,35);make("caveBoss",1770,404,1650,1900,240);}
  if(zone===2){make("goblin",380,432,300,530,65);make("skeleton",900,432,820,1060,65);make("castleBoss",1780,390,1680,1900,360);}
  const chestPositions=zone===0?[550,1220]:zone===1?[600,1430]:[750];
  chestPositions.forEach((x,i)=>chests.push({x,y:426,opened:false,loot:i%2?"armor":"potion"}));
  player.x=80;player.y=330;player.vx=0;player.vy=0;cameraX=0;
  $("zoneName").textContent=z.name;$("areaStat").textContent=z.area;$("worldDescription").textContent=z.description;
  updateMap();
}
function updateMap(){
  ["mapForest","mapCave","mapCastle"].forEach((id,i)=>{$(id).classList.toggle("current",i===zone);$(id).classList.toggle("locked",i>zone);});
  $("travelButton").disabled=zone===2 || (zone===0 && !enemies.some(e=>e.type==="forestBoss"&&!e.dead))===false;
  $("travelButton").textContent=zone===0?"Zur Kristallhöhle reisen":zone===1?"Nach Finsterburg reisen":"Alle Gebiete erkundet";
  $("travelButton").disabled=(zone===0&&!questState.slimes>=3) || (zone===1&&!questState.key) || zone===2;
  // Boss victory is the actual unlock condition.
  $("travelButton").disabled=zone===0?!questState.forestBoss:zone===1?!questState.key:true;
}
function addXP(n){player.xp+=n;while(player.xp>=player.level*100){player.xp-=player.level*100;player.level++;player.maxHp+=12;player.hp=player.maxHp;player.attack+=3;toast("Levelaufstieg! Du bist jetzt Level "+player.level+".");say("Levelaufstieg auf Level "+player.level+"!");}renderUI();}
function damageEnemy(e,n){if(e.dead)return;e.hp-=n;for(let i=0;i<5;i++)particles.push({x:e.x+e.w/2,y:e.y+12,vx:(Math.random()-.5)*4,vy:-Math.random()*3,life:.45,color:"#ffd36e"});if(e.hp<=0){e.dead=true;player.gold+=e.type.includes("Boss")||e.type==="forestBoss"?100:8;addXP(e.type.includes("Boss")||e.type==="forestBoss"?100:18);if(e.type==="slime")questState.slimes++;if(e.type==="forestBoss"){questState.forestBoss=true;toast("Waldwächter besiegt! Die Höhle ist offen.");say("Der Waldwächter ist gefallen. Der Weg zur Höhle ist frei.");}if(e.type==="caveBoss"){questState.caveBoss=true;questState.key=true;addItem("key","Kristallschlüssel","🔑","Öffnet das Tor nach Finsterburg.","key");toast("Kristallschlüssel erhalten!");say("Der Kristallwächter ließ einen Schlüssel zurück.");}if(e.type==="castleBoss"){questState.castleBoss=true;gameState="won";toast("Das Königreich ist gerettet!");say("Du hast den Schattenkönig besiegt!");}say("Gegner besiegt: +Gold und Erfahrung.");renderUI();}}
function attack(special=false){if(gameState!=="playing"||player.attackCd>0)return;if(special&&player.mana<35){toast("Nicht genug Spezialenergie!");return;}if(special)player.mana-=35;player.attackTime=special?.38:.22;player.attackCd=special?.65:.36;const range=special?112:58;const hit={x:player.face===1?player.x+player.w:player.x-range,y:player.y+3,w:range,h:player.h};enemies.forEach(e=>{if(!e.dead&&hit.x<e.x+e.w&&hit.x+hit.w>e.x&&hit.y<e.y+e.h&&hit.y+hit.h>e.y)damageEnemy(e,player.attack+(special?22:0));});renderUI();}
function interact(){let c=chests.find(c=>!c.opened&&Math.abs((c.x+18)-(player.x+16))<65);if(c){c.opened=true;questState.chests++;if(c.loot==="potion"){addItem("potion","Heiltrank","🧪","Stellt 35 Lebenspunkte wieder her.","consumable",0,1);say("Truhe geöffnet: Heiltrank gefunden.");}else{addItem("ironarmor","Eisenrüstung","🛡️","+7 Verteidigung.","armor",7);say("Truhe geöffnet: Eisenrüstung gefunden.");}player.gold+=15;toast("Schatz gefunden! +15 Gold");renderUI();return;}toast("Hier gibt es nichts zum Interagieren.");}
function useItem(id){const it=inventory.find(x=>x.id===id&&x.qty>0);if(!it)return;if(it.type==="consumable"){if(player.hp===player.maxHp){toast("Deine Lebenspunkte sind bereits voll.");return;}player.hp=Math.min(player.maxHp,player.hp+35);it.qty--;say("Heiltrank benutzt: +35 Leben.");}else if(it.type==="weapon"){player.weapon=it.name;player.attack=12+it.power+(player.level-1)*3;say(it.name+" ausgerüstet.");}else if(it.type==="armor"){player.armor=it.name;player.defense=it.power;say(it.name+" ausgerüstet.");}renderInventory();renderUI();}
function renderInventory(){$("inventoryList").innerHTML=inventory.filter(i=>i.qty>0).map(i=>`<div class="item"><span class="emoji">${i.icon}</span><div class="item-info"><strong>${i.name} ×${i.qty}</strong><small>${i.desc}</small></div><button data-use="${i.id}">${i.type==="consumable"?"Nutzen":i.type==="weapon"||i.type==="armor"?"Anlegen":"Info"}</button></div>`).join("")||"<p class='hint'>Dein Rucksack ist leer.</p>";document.querySelectorAll("[data-use]").forEach(b=>b.addEventListener("click",()=>useItem(b.dataset.use)));$("weaponName").textContent=player.weapon;$("armorName").textContent=player.armor;$("weaponSlot").textContent=player.weapon;$("armorSlot").textContent=player.armor;}
function renderQuests(){$("questList").innerHTML=quests.map(q=>{let n=q.get(),done=n>=q.goal;return `<div class="quest"><strong>${done?"✓ ":""}${q.title}</strong><p>${q.desc} · ${q.reward}</p><div class="q-progress"><i style="width:${Math.min(100,n/q.goal*100)}%"></i></div><p>${Math.min(n,q.goal)} / ${q.goal}</p></div>`}).join("");}
function renderUI(){$("hpText").textContent=`${Math.ceil(player.hp)} / ${player.maxHp}`;$("hpBar").style.width=Math.max(0,player.hp/player.maxHp*100)+"%";$("xpText").textContent=`${player.xp} / ${player.level*100}`;$("xpBar").style.width=player.xp/(player.level*100)*100+"%";$("manaText").textContent=Math.floor(player.mana)+"%";$("manaBar").style.width=player.mana+"%";$("levelLabel").textContent="Level "+player.level;$("goldLabel").textContent=player.gold+" Gold";$("heroLevel").textContent=`Level ${player.level} · ${player.xp} XP`;$("attackStat").textContent=player.attack;$("defenseStat").textContent=player.defense;$("goldStat").textContent=player.gold;renderQuests();}
function update(dt){if(gameState!=="playing")return;const s=dt/16.667;player.anim+=dt;player.vx=0;if(keys.a||keys.arrowleft){player.vx=-3.6;player.face=-1;}if(keys.d||keys.arrowright){player.vx=3.6;player.face=1;}if((keys[" "]||keys.w||keys.arrowup)&&player.onGround){player.vy=-12;player.onGround=false;}player.x=Math.max(0,Math.min(zones[zone].width-player.w,player.x+player.vx*s));let old=player.y;player.vy+=.58*s;player.y+=player.vy*s;player.onGround=false;if(player.y+player.h>=groundY()&&old+player.h<=groundY()+12){player.y=groundY()-player.h;player.vy=0;player.onGround=true;}platforms.forEach(p=>{if(player.vy>=0&&old+player.h<=p.y&&player.y+player.h>=p.y&&player.x+player.w>p.x&&player.x<p.x+p.w){player.y=p.y-player.h;player.vy=0;player.onGround=true;}});if(player.y>H+100){player.hp=0;}player.attackTime=Math.max(0,player.attackTime-dt/1000);player.attackCd=Math.max(0,player.attackCd-dt/1000);player.invuln=Math.max(0,player.invuln-dt/1000);player.mana=Math.min(100,player.mana+dt*.006);
 enemies.forEach(e=>{if(e.dead)return;e.attackCd-=dt/1000;if(Math.abs(player.x-e.x)<260){e.x+=e.speed*e.dir*s;if(e.x<e.min||e.x>e.max)e.dir*=-1;}if(Math.abs((player.x+16)-(e.x+e.w/2))<35&&Math.abs(player.y-e.y)<48&&e.attackCd<=0&&player.invuln<=0){player.hp=Math.max(0,player.hp-Math.max(4,10-player.defense));player.invuln=.8;player.vy=-4;e.attackCd=1.1;say("Du wurdest getroffen!");renderUI();}});
 particles.forEach(p=>{p.x+=p.vx*s;p.y+=p.vy*s;p.vy+=.12*s;p.life-=dt/1000;});for(let i=particles.length-1;i>=0;i--)if(particles[i].life<=0)particles.splice(i,1);
 if(player.hp<=0){gameState="dead";toast("Du bist besiegt. Drücke R für einen Neustart.");}
 cameraX=Math.max(0,Math.min(zones[zone].width-W,player.x-W*.38));if(toastTimer>0){toastTimer-=dt/1000;if(toastTimer<=0)$("toast").classList.remove("show");}
}
function draw(){const z=zones[zone];let g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,z.sky);g.addColorStop(1,"#243c42");ctx.fillStyle=g;ctx.fillRect(0,0,W,H);ctx.save();ctx.translate(-cameraX,0);
 // background hills and trees
 for(let i=0;i<Math.ceil(z.width/240);i++){let x=i*240;ctx.fillStyle=zone===1?"#333d60":zone===2?"#443345":"#263f4c";ctx.beginPath();ctx.moveTo(x-40,groundY());ctx.lineTo(x+95,210+(i%3)*45);ctx.lineTo(x+230,groundY());ctx.fill();if(zone===0){ctx.fillStyle="#1d493d";ctx.fillRect(x+35,300,14,140);ctx.beginPath();ctx.moveTo(x+42,205);ctx.lineTo(x-5,315);ctx.lineTo(x+90,315);ctx.fill();}}
 platforms.forEach(p=>{ctx.fillStyle=z.ground;ctx.fillRect(p.x,p.y,p.w,p.h);ctx.fillStyle=zone===1?"#9b9ac4":"#79a45c";ctx.fillRect(p.x,p.y,p.w,7);});
 chests.forEach(c=>{ctx.fillStyle=c.opened?"#66533a":"#a87532";ctx.fillRect(c.x,c.y,34,27);ctx.fillStyle="#e9c66c";ctx.fillRect(c.x+14,c.y+7,6,9);ctx.fillStyle="#593d28";ctx.fillRect(c.x,c.y,34,5);if(!c.opened){ctx.fillStyle="#fff";ctx.font="12px sans-serif";ctx.fillText("E",c.x+12,c.y-8);}});
 enemies.forEach(e=>{if(e.dead)return;ctx.fillStyle=e.type.includes("Boss")||e.type==="forestBoss"?"#713e70":e.type==="slime"?"#58bb83":e.type==="skeleton"?"#d5d4c8":"#b56b4f";ctx.fillRect(e.x,e.y,e.w,e.h);ctx.fillStyle="#f5e9d8";ctx.fillRect(e.x+7,e.y+10,6,6);ctx.fillRect(e.x+e.w-13,e.y+10,6,6);ctx.fillStyle="#261e2b";ctx.fillRect(e.x,e.y-12,e.w,5);ctx.fillStyle="#e45c65";ctx.fillRect(e.x,e.y-12,e.w*Math.max(0,e.hp/e.maxHp),5);ctx.fillStyle="#fff";ctx.font="10px sans-serif";if(e.type.includes("Boss")||e.type==="forestBoss")ctx.fillText(e.type==="forestBoss"?"Waldwächter":e.type==="caveBoss"?"Kristallwächter":"Schattenkönig",e.x-8,e.y-18);});
 // hero sprite, simple animated pixel character
 if(!(player.invuln>0&&Math.floor(performance.now()/90)%2)){let bob=player.onGround&&Math.abs(player.vx)>0?Math.sin(player.anim/65)*2:0;ctx.fillStyle="#2e74c8";ctx.fillRect(player.x+5,player.y+16+bob,23,26);ctx.fillStyle="#f0c49a";ctx.fillRect(player.x+7,player.y+bob,19,19);ctx.fillStyle="#563725";ctx.fillRect(player.x+6,player.y+bob,21,7);ctx.fillStyle="#1e3049";ctx.fillRect(player.x+6,player.y+41+bob,8,7);ctx.fillRect(player.x+19,player.y+41+bob,8,7);ctx.fillStyle="#dbe8f2";if(player.attackTime>0){ctx.fillRect(player.face===1?player.x+27:player.x-48,player.y+21,48,6);}else{ctx.fillRect(player.face===1?player.x+27:player.x,player.y+22,5,23);}}
 particles.forEach(p=>{ctx.globalAlpha=Math.max(0,p.life*2);ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,4,4);ctx.globalAlpha=1;});ctx.restore();
 if(gameState==="dead"||gameState==="won"){ctx.fillStyle="#07101bd9";ctx.fillRect(0,0,W,H);ctx.textAlign="center";ctx.fillStyle=gameState==="won"?"#f2c66d":"#f17b7b";ctx.font="bold 42px sans-serif";ctx.fillText(gameState==="won"?"KÖNIGREICH GERETTET!":"ABENTEUER BEENDET",W/2,235);ctx.fillStyle="#fff";ctx.font="18px sans-serif";ctx.fillText(gameState==="won"?"Du hast Eldoria befreit.":"Drücke R, um erneut zu starten.",W/2,280);ctx.textAlign="left";}
}
function loop(t){let dt=Math.min(40,t-last||16);last=t;update(dt);draw();requestAnimationFrame(loop);}
window.addEventListener("keydown",e=>{let k=e.key.toLowerCase();if([" ","arrowleft","arrowright","arrowup"].includes(k))e.preventDefault();keys[k]=true;if(k==="j")attack(false);if(k==="k")attack(true);if(k==="e")interact();if(k==="i")document.querySelector('[data-panel="inventoryPanel"]').click();if(k==="r"&&(gameState==="dead"||gameState==="won")){player.hp=player.maxHp;player.gold=0;player.xp=0;player.level=1;player.attack=12;player.defense=0;player.weapon="Holzschwert";player.armor="Reisekleidung";questState.slimes=0;questState.chests=0;questState.forestBoss=false;questState.caveBoss=false;questState.key=false;questState.castleBoss=false;zone=0;gameState="playing";buildZone();renderUI();say("Ein neues Abenteuer beginnt.");}});
window.addEventListener("keyup",e=>keys[e.key.toLowerCase()]=false);
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".tab,.panel").forEach(x=>x.classList.remove("active"));b.classList.add("active");$(b.dataset.panel).classList.add("active");}));
$("travelButton").addEventListener("click",()=>{if(zone===0&&questState.forestBoss){zone=1;buildZone();say("Du betrittst die Kristallhöhle.");}else if(zone===1&&questState.key){zone=2;buildZone();say("Das Tor nach Finsterburg öffnet sich.");}renderUI();});
document.querySelectorAll("[data-hold]").forEach(b=>{let k=b.dataset.hold;b.addEventListener("pointerdown",e=>{e.preventDefault();keys[k]=true;});["pointerup","pointerleave","pointercancel"].forEach(ev=>b.addEventListener(ev,()=>keys[k]=false));});
document.querySelectorAll("[data-tap]").forEach(b=>b.addEventListener("click",()=>{if(b.dataset.tap==="jump")keys[" "]=true,setTimeout(()=>keys[" "]=false,100);if(b.dataset.tap==="attack")attack(false);if(b.dataset.tap==="special")attack(true);}));
buildZone();renderInventory();renderUI();say("Dein Abenteuer beginnt im Wald von Eldoria.");requestAnimationFrame(loop);
})();