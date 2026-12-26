// Saved ammo: the fields, the range each one may take, and velocity history.
const LIM={mv:[400,5000,'Muzzle velocity'],wt:[5,1000,'Bullet weight'],bc:[.03,1.5,'Ballistic coefficient'],zone:[.5,30,'Target zone'],sight:[0,6,'Sight height'],si:[10,1000,'Sight-in distance'],alt:[-1000,15000,'Altitude'],temp:[-60,130,'Temperature'],
  pressure:[15,32,'Pressure where you are'],humidity:[0,100,'Humidity'],wind:[0,80,'Wind'],gust:[0,120,'Gusts'],clock:[1,12,'Wind direction'],slope:[-60,60,'Slope'],zero:[10,1000,'Your zero'],dist:[10,1500,'Distance'],barrel:[2,40,'Barrel length'],dia:[.1,1,'Bullet diameter'],tempF:[-60,130,'Temperature'],lat:[-90,90,'Latitude'],lon:[-180,180,'Longitude']};
// What is saved with the ammo, what belongs to the rifle, and what describes the day.
const AMMO=['mv','wt','bc','zone'],RIFLE=['sight','si'],DAY=['alt','temp'],MAYBE=['pressure','humidity','wind','gust'];
const N=[...AMMO,...RIFLE,...DAY];
// Optional notes on an ammo entry. The app never reads them back into the math.
const TEXT={chambering:40,kind:10,product:80,powder:60,charge:30,primer:60,brass:60,oal:30,notes:500,bulletName:80,box:40};
const HISTORY=50;

const inRange=(k,v)=>typeof v==='number'&&v>=LIM[k][0]&&v<=LIM[k][1];
const ok=l=>!!l&&typeof l==='object'&&typeof l.name==='string'&&l.name.trim()!==''&&(l.model==='G1'||l.model==='G7')&&AMMO.every(k=>inRange(k,l[k]));
const newId=()=>'l'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const today=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;

const SRC=['measured','box'];
// One velocity: the speed, how it was found, when, the temperature that day, and the chronograph shots if there were any.
function velocity(v){
  if(!v||!inRange('mv',v.mv))return null;
  const o={mv:v.mv,src:SRC.includes(v.src)?v.src:'estimated',date:/^\d{4}-\d\d-\d\d$/.test(v.date)?v.date:''};
  if(inRange('tempF',v.tempF))o.tempF=v.tempF;
  if(Array.isArray(v.shots)){const s=v.shots.filter(x=>inRange('mv',x)).slice(0,100);if(s.length>1)o.shots=s}
  return o;
}
// A copy with only known fields, each of them checked.
function clean(g){
  const l={id:typeof g.id==='string'?g.id:newId(),name:g.name.trim().slice(0,80),model:g.model,...Object.fromEntries(AMMO.map(k=>[k,g[k]]))};
  for(const [k,max] of Object.entries(TEXT))if(typeof g[k]==='string'&&g[k].trim())l[k]=g[k].trim().slice(0,max);
  for(const k of ['bulletId','rifleId'])if(typeof g[k]==='string'&&g[k])l[k]=g[k].slice(0,100);
  if(g.autoName===true)l.autoName=true;
  // A zero you have, with the conditions on the day you set it.
  const z=g.zero;
  if(z&&inRange('zero',z.yd)&&DAY.every(k=>inRange(k,z[k]))){
    l.zero={yd:z.yd,alt:z.alt,temp:z.temp,date:/^\d{4}-\d\d-\d\d$/.test(z.date)?z.date:''};
    for(const k of ['pressure','humidity'])if(inRange(k,z[k]))l.zero[k]=z[k];
  }
  const now=velocity(g);
  l.src=now.src;l.date=now.date;
  if(now.shots)l.shots=now.shots;
  if('tempF' in now)l.tempF=now.tempF;
  l.history=(Array.isArray(g.history)?g.history:[]).map(velocity).filter(Boolean).slice(0,HISTORY);
  return l;
}

const current=l=>velocity(l);
// A new velocity takes over; the one it replaces goes to the top of the history.
function setVelocity(l,v){
  const next=velocity(v),was=current(l),out={...l,...next,history:[was,...(l.history??[])].slice(0,HISTORY)};
  for(const k of ['shots','tempF'])if(!(k in next))delete out[k];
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

export {LIM, N, DAY, MAYBE, AMMO, RIFLE, TEXT, inRange, ok, clean, newId, today, velocity, setVelocity, useVelocity, shotStats, parseShots, taken, freeName};
