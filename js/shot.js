// What goes around the solver: measured air, the sights' zero, wind drift, powder temperature and dialing.
// With none of these filled in, every number is the one the solver gives on its own.
import {air, fly, at, cross, mpbr, zeroAt} from './ballistics.js';

const set=x=>typeof x==='number'&&!Number.isNaN(x);

// Standard pressure in inHg at an altitude, the same curve the solver uses.
const standardPressure=altFt=>29.9213*Math.pow(1-6.8756e-6*altFt,5.2559);
// Air from a weather meter: pressure where you stand (inHg) and relative humidity (%). Blank ones are
// the standard pressure for the altitude, and dry air.
function measuredAir(altFt,tempF,inHg,humidity){
  const p=set(inHg)?inHg:standardPressure(altFt),c=(tempF-32)/1.8;
  // Water vapor is lighter than air, and sound travels a little faster in it.
  const vapor=(set(humidity)?humidity:0)/100*6.112*Math.exp(17.62*c/(243.12+c))*0.02953,share=0.378*vapor/p;
  return{rho:0.0764742*(p/29.9213)*(518.67/(tempF+459.67))*(1-share),c:49.0223*Math.sqrt((tempF+459.67)*(1+share))};
}
const measured=L=>set(L.press)||set(L.hum)?measuredAir(L.alt,L.temp,L.press,L.hum):undefined;

// Feet per second of change for each degree, from chronograph results at different temperatures.
const SPREAD=10;
function powderSlope(load){
  const pts=[load,...(load.history??[])].filter(v=>v.src==='measured'&&set(v.shotTemp));
  if(pts.length<2)return{why:'few'};
  const temps=pts.map(v=>v.shotTemp),lo=Math.min(...temps),hi=Math.max(...temps);
  if(hi-lo<SPREAD)return{why:'close'};
  const n=pts.length,mt=temps.reduce((a,b)=>a+b)/n,mv=pts.reduce((a,v)=>a+v.mv,0)/n;
  const slope=pts.reduce((a,v)=>a+(v.shotTemp-mt)*(v.mv-mv),0)/temps.reduce((a,t)=>a+(t-mt)**2,0);
  // Powder does not change by more than this, so something else differs between the results.
  if(Math.abs(slope)>5)return{why:'odd'};
  return{slope,lo,hi,n};
}
// The velocity to expect at a temperature, starting from the one in use.
function velocityAt(load,tempF,mv=load.mv){
  const p=load.powderTemp?powderSlope(load):null;
  if(!p||p.why||!set(load.shotTemp))return mv;
  return Math.round(mv+p.slope*(tempF-load.shotTemp));
}

// Where a path with a given aim stays inside the zone. `over` is set when it climbs out of the top first.
const SLACK=0.1;
function hold(L,angle){
  const r=L.zone/2,path=fly(L,angle,3000,-r),h=path.h,top=Math.max(...h);
  const low=cross(h,-r,false),over=top>r+SLACK?cross(h,r,true):null;
  return{angle,path,near:cross(h,0,true),far:cross(h,0,false),low,over,max:over??low,top,peakAt:h.indexOf(top),enter:L.sight>r?cross(h,-r,true):0};
}

// The shot: the load as it is today, and the aim the sights are set to.
// Sights are set on level ground, so a slope never moves the zero.
function solve(L,load){
  const mv=load?velocityAt(load,L.temp,L.mv):L.mv,today={...L,mv,air:measured(L),slope:set(L.slope)?L.slope:0};
  let angle;
  if(set(L.zero)){
    const alt=set(L.zeroAlt)?L.zeroAlt:L.alt,temp=set(L.zeroTemp)?L.zeroTemp:L.temp;
    angle=zeroAt({...L,mv:load?velocityAt(load,temp,L.mv):L.mv,alt,temp,air:undefined,slope:0},L.zero);
  }else angle=mpbr({...today,slope:0}).angle;
  return{L:today,r:hold(today,angle)};
}

// Sideways push in inches from a crosswind, by the usual lag rule: how much longer the flight
// takes than it would with no drag, times the wind speed.
function drift(path,mv,yd,crossMph){
  return crossMph*17.6*(at(path.t,yd)-3*yd/mv);
}
// The part of a wind that blows across the shot. The clock hour is where it comes from, with the target at 12.
// Positive pushes the path to the right, so a wind from 9 o'clock is positive.
const across=(mph,clock)=>-mph*Math.round(Math.sin(clock*Math.PI/6)*1000)/1000;

// Inches at a distance as an angle, and as clicks on a turret.
const PER={MOA:0.0104719755,MIL:0.036};
function dial(inches,yd,unit,click){
  const angle=inches/(yd*PER[unit]);
  return{angle,clicks:Math.round(Math.abs(angle)/click)};
}

export {standardPressure, measuredAir, powderSlope, velocityAt, hold, solve, drift, across, dial};

// What to set on the scope for a target at a known distance. L carries the slope to it.
function scope(L,load,yd,{unit,click,wind,clock}){
  const{L:today,r}=solve(L,load),long=fly(today,r.angle,Math.ceil(yd)+1);
  if(!(yd<=long.h.length-1))return null;
  const h=at(long.h,yd),side=wind?drift(long,today.mv,yd,clock?across(wind,clock):wind):0;
  return{h,v:at(long.v,yd),max:Math.floor(r.max),over:r.over,up:dial(-h,yd,unit,click),side,across:wind?dial(-side,yd,unit,click):null};
}
export {scope};
