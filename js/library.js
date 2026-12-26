// Rifles, ammo and your own bullets, how they fit together, and moving them in and out of the app.
//   A rifle shoots any ammo in its cartridge. Ammo holds one bullet by id, so many can share it.
//   Ammo also keeps a copy of the bullet's numbers, so it still works if a library bullet goes away.
import {inRange, ok, clean, newId, freeName} from './loads.js';

// Common cartridges and the bullet diameter each takes, in inches.
const DIA={'.17 HMR':.172,'.204 Ruger':.204,'.22 LR':.223,'.22 WMR':.224,'.223 Rem':.224,'5.56 NATO':.224,'.224 Valkyrie':.224,'.22-250 Rem':.224,'.22 Creedmoor':.224,'.243 Win':.243,'6mm ARC':.243,'6mm Creedmoor':.243,'.25-06 Rem':.257,'25 Creedmoor':.257,'.257 Weatherby':.257,'6.5 Grendel':.264,'6.5 Creedmoor':.264,'6.5 PRC':.264,'6.5x55 Swedish':.264,'.260 Rem':.264,'.270 Win':.277,'.270 WSM':.277,'6.8 SPC':.277,'6.8 Western':.277,'7mm-08 Rem':.284,'.280 Rem':.284,'.280 Ackley':.284,'7mm Rem Mag':.284,'7mm PRC':.284,'28 Nosler':.284,'300 Blackout':.308,'.30-30 Win':.308,'.308 Win':.308,'.30-06':.308,'.300 WSM':.308,'.300 Win Mag':.308,'.300 PRC':.308,'.300 Weatherby':.308,'7.62x39':.310,'.303 British':.311,'.338 Federal':.338,'.338 Win Mag':.338,'.338 Lapua':.338,'.350 Legend':.355,'.35 Rem':.358,'.375 H&H':.375,'.450 Bushmaster':.452,'.45-70 Govt':.458,'.458 SOCOM':.458};
// ".223 Remington" and "223 Rem" are the same cartridge.
const norm=s=>String(s??'').toLowerCase().replace(/remington/g,'rem').replace(/winchester/g,'win').replace(/magnum/g,'mag').replace(/government/g,'govt').replace(/\bblk\b/g,'blackout').replace(/springfield|nato|\baac\b/g,'').replace(/[^a-z0-9]/g,'');
const byNorm=new Map(Object.keys(DIA).map(k=>[norm(k),k]));
const diameter=c=>DIA[byNorm.get(norm(c))]??null;
const LONGEST=[...byNorm.keys()].sort((a,b)=>b.length-a.length);
// The cartridge named somewhere in a piece of text, or ''.
const guess=text=>{const t=norm(text),k=LONGEST.find(k=>t.includes(k));return k?byNorm.get(k):''};

// 5.56 chambers also take .223. The reverse is not safe. If either side is blank the ammo is shown, so nothing hides.
function fits(rifle,l){
  const a=norm(rifle?.chambering),b=norm(l.chambering);
  return !a||!b||a===b||(a==='556'&&b==='223rem');
}

const CLICKS={'0.25 MOA':['MOA',.25],'0.125 MOA':['MOA',.125],'0.5 MOA':['MOA',.5],'1 MOA':['MOA',1],'0.1 MIL':['MIL',.1],'0.05 MIL':['MIL',.05]};
const LOOSE={sight:1.5,si:100,click:'0.25 MOA'};
const text=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
// Sight height, sight-in distance and scope clicks: a rifle's, or the shared ones used when no rifle is picked.
function cleanSetup(g){return{sight:inRange('sight',g?.sight)?g.sight:LOOSE.sight,si:inRange('si',g?.si)?g.si:LOOSE.si,click:g?.click in CLICKS?g.click:LOOSE.click}}
function cleanRifle(g){
  if(!g||!text(g.name,60))return null;
  const r={id:text(g.id,100)||newId(),name:text(g.name,60),chambering:text(g.chambering,40),...cleanSetup(g)};
  if(inRange('barrel',g.barrel))r.barrel=g.barrel;
  if(typeof g.last==='string')r.last=g.last;
  return r;
}
function cleanBullet(b){
  if(!b||!text(b.name,80)||!inRange('wt',b.weight_gr))return null;
  const bc=inRange('bc',b.bc?.g7)?{g7:b.bc.g7}:inRange('bc',b.bc?.g1)?{g1:b.bc.g1}:null;if(!bc)return null;
  const o={id:text(b.id,100)||newId(),name:text(b.name,80),weight_gr:b.weight_gr,bc};
  if(inRange('dia',b.diameter_in))o.diameter_in=b.diameter_in;
  return o;
}
const list=x=>Array.isArray(x)?x:[];
// Everything saved, with anything damaged left out.
function cleanAll(g){
  return{rifles:list(g?.rifles).map(cleanRifle).filter(Boolean),ammo:list(g?.ammo).filter(ok).map(clean),bullets:list(g?.bullets).map(cleanBullet).filter(Boolean),loose:cleanSetup(g?.loose)};
}

// One of your own bullets and a set of numbers agree.
const matches=(b,l)=>b.weight_gr===l.wt&&(l.model==='G7'?b.bc.g7:b.bc.g1)===l.bc&&!(l.model==='G1'&&b.bc.g7);
const numbers=b=>({wt:b.weight_gr,model:b.bc.g7?'G7':'G1',bc:b.bc.g7??b.bc.g1});
// Correcting one of your own bullets corrects all ammo that uses it.
const applyBullet=(ammo,b)=>ammo.map(l=>l.bulletId===b.id?{...l,...numbers(b),bulletName:b.name}:l);

// Up to 1.4, ammo carried its own sight height, sight-in distance and a rifle's name as text. Give each
// different combination a rifle, so every result stays the same. Ammo with no rifle uses the shared setup.
function from14(loads,bullets,loose=null){
  const own=list(bullets).map(cleanBullet).filter(Boolean),rifles=[],ammo=[];let bad=0,setup=loose;
  const old=list(loads).filter(l=>{const fine=ok(l);if(!fine)bad++;return fine});
  const groups=new Map();
  for(const g of old){
    const name=text(g.rifle,60),s=cleanSetup(g),key=JSON.stringify([name.toLowerCase(),s.sight,s.si]);
    if(!groups.has(key))groups.set(key,{name,s,loads:[]});
    groups.get(key).loads.push(g);
  }
  for(const {name,s,loads} of groups.values()){
    let id=null;const kinds=loads.map(g=>guess(g.name)||guess(g.rifle)),one=new Set(kinds).size===1?kinds[0]:'';
    if(!name&&!setup)setup=s;
    if(name||setup.sight!==s.sight||setup.si!==s.si){
      id=newId();
      const r={id,name:'',chambering:guess(name)||one,...s};
      r.name=freeName(rifles,name||`Rifle with ${s.sight} in sight, ${s.si} yd`,id);rifles.push(r);
    }
    loads.forEach((g,i)=>{
      const l=clean(g),b=!l.bulletId&&own.find(b=>b.name===l.bulletName&&matches(b,l));
      if(kinds[i])l.chambering=kinds[i];
      if(b)l.bulletId=b.id;
      if(id){l.rifleId=id;rifles.at(-1).last??=l.id}
      ammo.push(l);
    });
  }
  return{rifles,ammo,bullets:own,loose:setup??{...LOOSE},bad};
}

// The one test version of rifles and cartridges that was handed out kept them in another shape.
function fromTest(g){
  const own=list(g.bullets).map(b=>cleanBullet({id:b?.id,name:b?.name,weight_gr:b?.wt,diameter_in:b?.dia,bc:{[b?.model==='G7'?'g7':'g1']:b?.bc}})).filter(Boolean);
  const rifles=list(g.rifles).map(r=>cleanRifle(r)).filter(Boolean),zone=c=>list(g.rifles).find(r=>r&&fits(r,c))?.zone??6;
  const ammo=[];let bad=0;
  for(const c of list(g.cartridges)){
    const b=own.find(b=>b.id===c?.bulletId);if(!b){bad++;continue}
    const l={...c,...numbers(b),bulletName:b.name,zone:zone(c),name:c.name||`${b.weight_gr} gr ${b.name}`,kind:c.kind==='factory'?'Factory':'Handload',charge:c.charge?`${c.charge} gr`:'',src:'estimated'};
    if(ok(l))ammo.push(clean(l));else bad++;
  }
  return{rifles,ammo,bullets:own,loose:{...LOOSE},bad};
}

// Any backup file this app has made, in today's shape. Null if it isn't one.
function open(file,loose){
  if(Array.isArray(file?.ammo)){const c=cleanAll(file);return{...c,bad:file.ammo.length-c.ammo.length+list(file.rifles).length-c.rifles.length}}
  if(Array.isArray(file?.loads))return from14(file.loads,file.bullets,loose);
  if(Array.isArray(file?.cartridges))return fromTest(file);
  return null;
}

// Add a backup to what is here. Nothing here is ever changed; a different thing with the same name gets a number.
function merge(here,got){
  const out={rifles:[...here.rifles],ammo:[...here.ammo],bullets:[...here.bullets],loose:here.loose},ids={};
  const base=s=>s.toLowerCase().replace(/ \(\d+\)$/,'');
  let added=0,same=0;
  const bring=(kind,g,key)=>{
    const twin=out[kind].find(x=>key(x)===key(g)&&base(x.name)===base(g.name));
    if(twin){ids[g.id]=twin.id;same++;return}
    const id=newId();ids[g.id]=id;
    out[kind].push({...g,id,name:freeName(out[kind],g.name,id)});added++;
  };
  for(const b of got.bullets)bring('bullets',b,b=>JSON.stringify([b.weight_gr,b.bc.g7??0,b.bc.g1??0]));
  for(const r of got.rifles)bring('rifles',r,r=>JSON.stringify([norm(r.chambering),r.sight,r.si,r.barrel??0]));
  for(const l of got.ammo){
    const o={...l};
    if(o.bulletId in ids)o.bulletId=ids[o.bulletId];
    if(o.rifleId)if(o.rifleId in ids)o.rifleId=ids[o.rifleId];else delete o.rifleId;
    bring('ammo',o,l=>[l.model,l.mv,l.wt,l.bc,l.zone].join());
  }
  out.rifles=out.rifles.map(r=>here.rifles.includes(r)||!r.last?r:{...r,last:ids[r.last]});
  if(!here.ammo.length&&!here.rifles.length)out.loose=got.loose;
  return{...out,added,same};
}

export {DIA, CLICKS, LOOSE, norm, diameter, guess, fits, cleanRifle, cleanBullet, cleanAll, matches, numbers, applyBullet, from14, open, merge};
