// Places on the Earth: the distance, direction and slope of a shot, and the lookups behind the map.
const rad=Math.PI/180,YARD=0.9144;

// Yards along the ground between two points.
function ground(a,b){
  const h=Math.sin((b.lat-a.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((b.lon-a.lon)*rad/2)**2;
  return 2*6371008.8*Math.asin(Math.sqrt(h))/YARD;
}
// Compass bearing from a to b, in degrees from north.
function bearing(a,b){
  const y=Math.sin((b.lon-a.lon)*rad)*Math.cos(b.lat*rad),
    x=Math.cos(a.lat*rad)*Math.sin(b.lat*rad)-Math.sin(a.lat*rad)*Math.cos(b.lat*rad)*Math.cos((b.lon-a.lon)*rad);
  return(Math.atan2(y,x)/rad+360)%360;
}
// The straight line to the target and its angle. With either elevation unknown the shot is taken as level.
function sight(a,b){
  const flat=ground(a,b),known=Number.isFinite(a.elev)&&Number.isFinite(b.elev),rise=known?(b.elev-a.elev)/3:0;
  return{yd:Math.hypot(flat,rise),slope:Math.atan2(rise,flat)/rad,level:!known,bearing:bearing(a,b)};
}
// Where on the clock a wind comes from, with the target at 12. `from` is its compass direction in degrees.
const clockFrom=(from,toTarget)=>Math.round((((from-toTarget)%360+360)%360)/30)%12||12;

// Reads "39.05, -94.6". Returns null for anything that is not a place on Earth.
function pair(text){
  const m=String(text).trim().match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/);
  if(!m)return null;
  const lat=Number(m[1]),lon=Number(m[2]);
  return Math.abs(lat)<=90&&Math.abs(lon)<=180?{lat,lon}:null;
}
const coords=p=>`${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}`;

// Ground height in feet from the US Geological Survey, or null where it has none.
async function elevation(p,fetcher=fetch){
  const res=await fetcher(`https://epqs.nationalmap.gov/v1/json?x=${p.lon.toFixed(5)}&y=${p.lat.toFixed(5)}&units=Feet&wkid=4326&includeDate=false`,{signal:AbortSignal.timeout(15000)});
  if(!res.ok)throw new Error(`elevation ${res.status}`);
  let v;try{v=(await res.json()).value}catch{return null}
  const ft=v===null||v===''?NaN:Number(v);
  return ft>-1500&&ft<21000?Math.round(ft):null;
}

// The map pictures around some points, so they can be kept for use with no signal.
const tileOf=(p,z)=>{const n=2**z,s=Math.sin(p.lat*rad);return{x:Math.floor((p.lon+180)/360*n),y:Math.floor((0.5-Math.log((1+s)/(1-s))/(4*Math.PI))*n)}};
function tiles(points,zooms=[13,14,15,16],most=150){
  const out=[];
  for(const z of zooms){
    const t=points.map(p=>tileOf(p,z)),level=[];
    // One extra picture all round.
    const x0=Math.min(...t.map(q=>q.x))-1,x1=Math.max(...t.map(q=>q.x))+1,y0=Math.min(...t.map(q=>q.y))-1,y1=Math.max(...t.map(q=>q.y))+1;
    if(out.length+(x1-x0+1)*(y1-y0+1)>most)break;
    for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)level.push({z,x,y});
    out.push(...level);
  }
  return out;
}

const spot=p=>!!p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
const keepSpot=p=>({lat:p.lat,lon:p.lon,...(Number.isFinite(p.elev)?{elev:p.elev}:{})});
const placeOk=m=>!!m&&typeof m.name==='string'&&m.name.trim()!==''&&spot(m.you)&&spot(m.target);
const cleanPlace=m=>({name:m.name.trim().slice(0,60),you:keepSpot(m.you),target:keepSpot(m.target),...(m.yd>=10&&m.yd<=1500?{yd:m.yd}:{})});

export {ground, bearing, sight, clockFrom, pair, coords, elevation, tiles, spot, placeOk, cleanPlace};
