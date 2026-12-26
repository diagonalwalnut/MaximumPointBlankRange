// Current weather for a place, from the US National Weather Service. No key and no account.
import {standardPressure} from './shot.js';

const API='https://api.weather.gov';
// About 2 km: close enough for weather, and no closer than that leaves the phone.
const STEP=0.02;
const round=x=>+(Math.round(x/STEP)*STEP).toFixed(2);
// Reads "39.05, -94.6". Returns null for anything that is not a place on Earth.
function parsePlace(lat,lon){
  const a=String(lat).trim(),b=String(lon).trim(),y=Number(a),x=Number(b);
  return a&&b&&Math.abs(y)<=90&&Math.abs(x)<=180?{lat:y,lon:x}:null;
}

function miles(a,b){
  const rad=Math.PI/180,dy=(b.lat-a.lat)*rad,dx=(b.lon-a.lon)*rad;
  const h=Math.sin(dy/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dx/2)**2;
  return 7917.5*Math.asin(Math.sqrt(h));
}
const POINTS=['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
const compass=deg=>POINTS[Math.round(deg/22.5)%16];

// A reading in the unit the app uses, or nothing when the station did not report it.
const UNIT={
  'wmoUnit:degC':v=>v*9/5+32,'wmoUnit:degF':v=>v,
  'wmoUnit:km_h-1':v=>v*0.621371,'wmoUnit:m_s-1':v=>v*2.236936,
  'wmoUnit:Pa':v=>v/3386.389,'wmoUnit:percent':v=>v,'wmoUnit:degree_(angle)':v=>v,'wmoUnit:m':v=>v*3.28084
};
const value=(q,digits=0)=>{
  if(typeof q?.value!=='number'||!UNIT[q.unitCode])return null;
  return +UNIT[q.unitCode](q.value).toFixed(digits);
};

// One station report as the app's own numbers. altFt is the ground height at the place asked about.
function reading(obs,altFt){
  const temp=value(obs.temperature),altimeter=value(obs.barometricPressure,3),dir=value(obs.windDirection),wind=value(obs.windSpeed);
  return{
    time:Date.parse(obs.timestamp),temp,hum:value(obs.relativeHumidity),wind,gust:value(obs.windGust),
    from:dir==null||wind===0?null:compass(dir),
    fromDeg:dir==null||wind===0?null:dir,
    // Reports give pressure adjusted to sea level. This takes it back to the height of the place.
    press:altimeter==null?null:+(altimeter*standardPressure(altFt)/29.9213).toFixed(2)
  };
}

const OLD=2*3600e3;
class NoWeather extends Error{}
async function get(url,fetcher){
  const res=await fetcher(url,{signal:AbortSignal.timeout(15000)});
  if(res.status===404)throw new NoWeather('Weather is only available for places in the United States. Type it in instead.');
  if(!res.ok)throw new Error(`weather ${res.status}`);
  return res.json();
}

// The latest report from the nearest station that has a recent one.
async function weather(place,fetcher=fetch,now=Date.now()){
  const at={lat:round(place.lat),lon:round(place.lon)};
  const point=(await get(`${API}/points/${at.lat},${at.lon}`,fetcher)).properties;
  const [hours,list]=await Promise.all([get(point.forecastHourly,fetcher),get(point.observationStations,fetcher)]);
  const altFt=value(hours.properties.elevation);
  if(altFt==null)throw new Error('no elevation');
  for(const s of list.features.slice(0,4)){
    let r;
    try{r=reading((await get(`${API}/stations/${s.properties.stationIdentifier}/observations/latest`,fetcher)).properties,altFt)}catch{continue}
    if(r.temp==null||r.wind==null||!(now-r.time<OLD))continue;
    const [lon,lat]=s.geometry.coordinates;
    return{...r,alt:Math.round(altFt),station:s.properties.name,miles:+miles(at,{lat,lon}).toFixed(0),at};
  }
  throw new NoWeather('No station near there has a recent report. Type the weather in instead.');
}

export {parsePlace, miles, compass, reading, weather, NoWeather, round};
