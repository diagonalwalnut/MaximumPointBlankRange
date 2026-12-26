// Current weather from the US National Weather Service. It needs no key and is asked only when you tap Get weather.
import {stationPressure} from './shot.js';

const API='https://api.weather.gov';
// About 2 km, so the exact spot never leaves the phone.
const coarse=x=>(Math.round(x/.02)*.02).toFixed(2);
const val=(q,...units)=>q&&typeof q.value==='number'&&units.some(u=>String(q.unitCode).endsWith(u))?q.value:null;
const feet=q=>{const v=val(q,':m');return v==null?null:v*3.28084};
const round=(x,d=0)=>x==null?null:Number(x.toFixed(d));
function miles(a,b,c,d){
  const r=Math.PI/180,h=Math.sin((c-a)*r/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin((d-b)*r/2)**2;
  return 3958.8*2*Math.asin(Math.sqrt(h));
}
const COMPASS=['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
const compass=deg=>deg==null?'':COMPASS[Math.round(deg/22.5)%16];

// One station report in the app's units. Null when it lacks a temperature or is over three hours old.
function readReport(p,now=Date.now()){
  const c=val(p?.temperature,'degC'),time=Date.parse(p?.timestamp);
  if(c==null||!(now-time<3*36e5))return null;
  const speed=q=>{const k=val(q,'km_h-1');return k==null?null:k/1.609344},pa=val(p.barometricPressure,':Pa')??val(p.seaLevelPressure,':Pa');
  return{time,tempF:round(c*1.8+32),humidity:round(val(p.relativeHumidity,'percent')),wind:round(speed(p.windSpeed)),gust:round(speed(p.windGust)),from:val(p.windDirection,'(angle)'),seaLevel:pa==null?null:pa/3386.389};
}

async function getWeather(lat,lon,get=fetch){
  const ask=async url=>{
    const res=await get(url,{headers:{Accept:'application/geo+json'},signal:AbortSignal.timeout(20000)});
    if(res.status===404)throw Object.assign(new Error('outside'),{outside:true});
    if(!res.ok)throw new Error(`weather ${res.status}`);
    return res.json();
  };
  const la=coarse(lat),lo=coarse(lon),{properties:p}=await ask(`${API}/points/${la},${lo}`);
  if(!p?.observationStations)throw Object.assign(new Error('outside'),{outside:true});
  const [ground,near]=await Promise.all([ask(p.forecast).catch(()=>null),ask(p.observationStations)]);
  let found=null,at=null;
  // Small stations often leave readings out. Take the nearest full report, or the best partial one.
  for(const s of near.features.slice(0,5)){
    const r=await ask(`${API}/stations/${encodeURIComponent(s.properties.stationIdentifier)}/observations/latest`).then(o=>readReport(o.properties)).catch(()=>null);
    if(!r)continue;
    if(!found){found=r;at=s}
    if(r.wind!=null&&r.seaLevel!=null){found=r;at=s;break}
  }
  if(!found)throw new Error('no report');
  const alt=feet(ground?.properties?.elevation),[x,y]=at.geometry.coordinates,place=p.relativeLocation?.properties;
  return{...found,alt:round(alt),pressure:found.seaLevel==null||alt==null?null:round(stationPressure(found.seaLevel,alt),2),
    station:String(at.properties.name).slice(0,80),miles:round(miles(+la,+lo,y,x)),place:place?`${place.city}, ${place.state}`.slice(0,80):''};
}

export {coarse, compass, readReport, getWeather};
