// Additions to the ballistics math for 1.5: measured air, a zero you already have, slopes, wind,
// dialing and powder temperature. With all of them off, trajectory() returns what mpbr() returns.
import {DRAG, air, cd, fly, at, cross, mpbr, zeroAt} from './ballistics.js';

const has=x=>typeof x==='number'&&Number.isFinite(x);

// The standard-atmosphere share of sea-level pressure at an altitude, as air() uses it.
const ratio=altFt=>Math.pow(1-6.8756e-6*altFt,5.2559);
// A weather report gives pressure as if at sea level. This is what a gauge would read where you stand, inHg.
const stationPressure=(seaLevel,altFt)=>seaLevel*ratio(altFt);
// Saturation vapor pressure of water, inHg (Tetens).
function vapor(tempF){const c=(tempF-32)/1.8;return .6108*Math.exp(17.27*c/(c+237.3))/3.38639}
// Density and speed of sound from measured pressure (where you stand, inHg) and humidity (%). Either may be missing.
function measuredAir({alt,temp,pressure,humidity}){
  const base=air(alt,temp);
  if(!has(pressure)&&!has(humidity))return base;
  const std=29.9213*ratio(alt),p=has(pressure)?pressure:std,e=vapor(temp)*(has(humidity)?humidity:0)/100;
  return{rho:base.rho*(p-.3783*e)/std,c:base.c*(1+.16*e/p)};
}

// Same flight as fly(), with gravity split along and across a line of sight that slopes by deg (+ up, − down).
function flySlope(L,angle,maxYd,floorIn,deg){
  if(!deg)return fly(L,angle,maxYd,floorIn);
  const T=DRAG[L.model],A=L.air||air(L.alt,L.temp),K=A.rho*Math.PI/(8*144*L.bc),h=3;
  const across=32.174*Math.cos(deg*Math.PI/180),along=32.174*Math.sin(deg*Math.PI/180);
  const f=(vx,vy)=>{const v=Math.hypot(vx,vy),d=K*v*cd(T,v/A.c);return[-d-along/vx,(-d*vy-across)/vx,vy/vx,1/vx]};
  let vx=L.mv*Math.cos(angle),vy=L.mv*Math.sin(angle),y=-L.sight/12,t=0;
  const H=[y*12],V=[L.mv],S=[0];
  for(let i=1;i<=maxYd;i++){
    const a=f(vx,vy),b=f(vx+h/2*a[0],vy+h/2*a[1]),c=f(vx+h/2*b[0],vy+h/2*b[1]),d=f(vx+h*c[0],vy+h*c[1]);
    const s=k=>h/6*(a[k]+2*b[k]+2*c[k]+d[k]);
    vx+=s(0);vy+=s(1);y+=s(2);t+=s(3);
    if(!(vx>150))break;
    H.push(y*12);V.push(Math.hypot(vx,vy));S.push(t);
    if(floorIn!=null&&vy<0&&y*12<floorIn)break;
  }
  return{h:H,v:V,t:S};
}

// How a barrel angle sits in the zone. The range ends where the path leaves it, out of the bottom or over the top.
// Going over by less than SLACK inches is reported (graze) but doesn't end the range: no rifle shoots that fine.
const SLACK=.25;
function reach(L,angle,deg){
  const r=L.zone/2,path=flySlope(L,angle,3000,-r,deg),h=path.h,top=Math.max(...h);
  const enter=L.sight>r?cross(h,-r,true):0,over=top>r+SLACK?cross(h,r,true):null,low=enter==null?null:cross(h,-r,false);
  return{angle,path,near:cross(h,0,true),far:cross(h,0,false),max:enter==null?null:over??low,over,low,graze:over==null&&top>r+.005?top-r:0,top,peakAt:h.indexOf(top),enter};
}

// L: model, bc, wt, mv, sight, zone. day: alt, temp, pressure, humidity.
// zero: null for the best zero, or {yd, alt, temp, pressure, humidity, mv} for one you have and the day you set it.
function trajectory(L,day,{zero=null,slope=0}={}){
  const now={...L,alt:day.alt,temp:day.temp};
  if(has(day.pressure)||has(day.humidity))now.air=measuredAir(day);
  if(!zero){
    const r=mpbr(now),best={...r,over:null,graze:0,low:r.max,top:Math.max(...r.path.h)};
    return{L:now,r:slope?reach(now,r.angle,slope):best,level:best};
  }
  const then={...L,alt:zero.alt,temp:zero.temp,mv:zero.mv??L.mv,air:measuredAir(zero)};
  const angle=zeroAt(then,zero.yd);
  return{L:now,r:reach(now,angle,slope),level:slope?reach(now,angle,0):null};
}

// Sideways push at a distance, inches, + to the right. The clock is where the wind comes from: 12 is the target.
// Lag rule: the wind acts for the time the bullet loses to drag.
function drift(path,mv,yd,mph,clock){
  const lag=at(path.t,yd)-yd*3/mv;
  return -12*lag*mph*(5280/3600)*Math.sin(clock*Math.PI/6);
}
// First yard where the drift is wider than half the zone, or null within the path.
function driftOut(path,mv,zone,mph,clock){
  for(let y=1;y<path.t.length;y++)if(Math.abs(drift(path,mv,y,mph,clock))>zone/2)return y;
  return null;
}

// Inches at a distance as an angle.
const MOA=.0104719755,MIL=.036;
const angleOf=(inches,yd,unit)=>inches/(yd*(unit==='MIL'?MIL:MOA));

// Velocity change per °F, by least squares over measured velocities that have a temperature.
function tempFit(list){
  const p=list.filter(v=>v&&v.src==='measured'&&has(v.tempF)),n=p.length;if(n<2)return null;
  const lo=Math.min(...p.map(v=>v.tempF)),hi=Math.max(...p.map(v=>v.tempF));if(hi-lo<5)return null;
  const mx=p.reduce((a,v)=>a+v.tempF,0)/n,my=p.reduce((a,v)=>a+v.mv,0)/n;
  const slope=p.reduce((a,v)=>a+(v.tempF-mx)*(v.mv-my),0)/p.reduce((a,v)=>a+(v.tempF-mx)**2,0);
  return{slope,lo,hi,n};
}

export {stationPressure, measuredAir, flySlope, reach, trajectory, drift, driftOut, angleOf, tempFit};
