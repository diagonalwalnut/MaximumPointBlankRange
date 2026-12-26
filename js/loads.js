// Saved ammo: the fields, the range each one may take, velocity history and backups.
const LIM={mv:[400,5000,'Muzzle velocity'],wt:[5,1000,'Bullet weight'],bc:[.03,1.5,'Ballistic coefficient'],zone:[.5,30,'Target zone'],sight:[0,6,'Sight height'],si:[10,1000,'Sight-in distance'],alt:[-1000,15000,'Altitude'],temp:[-60,130,'Temperature'],
  press:[15,32,'Air pressure'],hum:[0,100,'Humidity'],wind:[0,60,'Wind speed'],gust:[0,90,'Gust speed'],slope:[-60,60,'Slope angle'],
  zero:[10,600,'Your zero'],zeroAlt:[-1000,15000,'Altitude when zeroed'],zeroTemp:[-60,130,'Temperature when zeroed']};
// Today's conditions that may be left blank, and the optional record of how the sights are set.
const EXTRA=['press','hum','wind','gust','slope'],ZERO=['zero','zeroAlt','zeroTemp'];
const N=Object.keys(LIM).filter(k=>!EXTRA.includes(k)&&!ZERO.includes(k));
// Altitude and temperature describe the day, so they are not saved with the ammo.
const DAY=['alt','temp'],AMMO=N.filter(k=>!DAY.includes(k));
// Optional notes on an ammo entry. The app never reads them back into the math.
const TEXT={rifle:60,kind:10,powder:60,charge:30,primer:60,brass:60,oal:30,notes:500,bulletName:80};
const HISTORY=50;

const inRange=(k,v)=>typeof v==='number'&&v>=LIM[k][0]&&v<=LIM[k][1];
const ok=l=>!!l&&typeof l==='object'&&typeof l.name==='string'&&l.name.trim()!==''&&(l.model==='G1'||l.model==='G7')&&AMMO.every(k=>inRange(k,l[k]));
const newId=()=>'l'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const today=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;

// One velocity: the speed, how it was found, when, and the chronograph shots if there were any.
function velocity(v){
  if(!v||!inRange('mv',v.mv))return null;
  const o={mv:v.mv,src:v.src==='measured'||v.src==='box'?v.src:'estimated',date:/^\d{4}-\d\d-\d\d$/.test(v.date)?v.date:''};
  // The temperature it was shot at, used to work out how the powder changes.
  if(inRange('temp',v.shotTemp))o.shotTemp=v.shotTemp;
  if(Array.isArray(v.shots)){const s=v.shots.filter(x=>inRange('mv',x)).slice(0,100);if(s.length>1)o.shots=s}
  return o;
}
// A copy with only known fields, each of them checked.
function clean(g){
  const l={id:typeof g.id==='string'?g.id:newId(),name:g.name.trim().slice(0,80),model:g.model,...Object.fromEntries(AMMO.map(k=>[k,g[k]]))};
  for(const [k,max] of Object.entries(TEXT))if(typeof g[k]==='string'&&g[k].trim())l[k]=g[k].trim().slice(0,max);
  if(g.autoName===true)l.autoName=true;
  const now=velocity(g);
  l.src=now.src;l.date=now.date;
  if(now.shots)l.shots=now.shots;
  if('shotTemp' in now)l.shotTemp=now.shotTemp;
  if(inRange('zero',g.zero))for(const k of ZERO)if(inRange(k,g[k]))l[k]=g[k];
  if(g.powderTemp===true)l.powderTemp=true;
  // The test barrel a box speed was measured in.
  if(g.barrel>=5&&g.barrel<=40)l.barrel=g.barrel;
  l.history=(Array.isArray(g.history)?g.history:[]).map(velocity).filter(Boolean).slice(0,HISTORY);
  return l;
}

const current=l=>velocity(l);
// A new velocity takes over; the one it replaces goes to the top of the history.
function setVelocity(l,v){
  const next=velocity(v),was=current(l),out={...l,...next,history:[was,...(l.history??[])].slice(0,HISTORY)};
  if(!next.shots)delete out.shots;
  if(!('shotTemp' in next))delete out.shotTemp;
  // A name the app made carries the velocity, so it follows it.
  if(out.autoName)out.name=out.name.replace(/[\d,]+ fps/,`${next.mv.toLocaleString('en-US')} fps`);
  return out;
}
// Put an old velocity back in use. It leaves the history and the current one goes in.
function useVelocity(l,i){
  const old=l.history[i];
  return setVelocity({...l,history:l.history.filter((_,j)=>j!==i)},old);
}

// Average, extreme spread and standard deviation of chronograph shots.
function shotStats(shots){
  const n=shots.length;if(!n)return null;
  const avg=shots.reduce((a,b)=>a+b,0)/n;
  return{n,avg,es:Math.max(...shots)-Math.min(...shots),sd:n>1?Math.sqrt(shots.reduce((a,x)=>a+(x-avg)**2,0)/(n-1)):null};
}
const parseShots=text=>text.split(/[^0-9.]+/).filter(Boolean).map(Number);

const taken=(list,name,id)=>list.find(m=>m.id!==id&&m.name.toLowerCase()===name.toLowerCase());
function freeName(list,name,id){
  let out=name;
  for(let n=2;taken(list,out,id);n++)out=`${name.slice(0,74)} (${n})`;
  return out;
}

// Work out what a backup adds. An entry whose name is taken by a different one gets a numbered name.
function merge(mine,got){
  const add=[];let same=0,bad=0;
  const key=l=>[l.model,...AMMO.map(k=>l[k]),...ZERO.map(k=>l[k]??'')].join(),base=s=>s.toLowerCase().replace(/ \(\d+\)$/,'');
  for(const g of got){
    if(!ok(g)){bad++;continue}
    const all=[...mine,...add],l={...clean(g),id:newId()};
    if(all.some(m=>key(m)===key(l)&&base(m.name)===base(l.name))){same++;continue}
    l.name=freeName(all,l.name,l.id);
    add.push(l);
  }
  return{add,same,bad};
}

// A rifle remembers what is the same for every load fired from it.
const rifleOk=r=>!!r&&typeof r.name==='string'&&r.name.trim()!==''&&r.name.length<=60&&inRange('sight',r.sight)&&inRange('si',r.si);
// Adds the rifle, or brings the one with that name up to date.
function keepRifle(list,r){
  const name=r.name.trim().slice(0,60),next={name,sight:r.sight,si:r.si};
  return[...list.filter(o=>o.name.toLowerCase()!==name.toLowerCase()),next].sort((a,b)=>a.name.localeCompare(b.name));
}

export {LIM, N, DAY, AMMO, EXTRA, ZERO, rifleOk, keepRifle, inRange, TEXT, ok, clean, newId, today, velocity, setVelocity, useVelocity, shotStats, parseShots, taken, freeName, merge};
