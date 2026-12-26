// Standard drag functions: Mach, Cd pairs.
const DRAG={
G1:[0,0.2629,0.05,0.2558,0.1,0.2487,0.15,0.2413,0.2,0.2344,0.25,0.2278,0.3,0.2214,0.35,0.2155,0.4,0.2104,0.45,0.2061,0.5,0.2032,0.55,0.2020,0.6,0.2034,0.7,0.2165,0.725,0.2230,0.75,0.2313,0.775,0.2417,0.8,0.2546,0.825,0.2706,0.85,0.2901,0.875,0.3136,0.9,0.3415,0.925,0.3734,0.95,0.4084,0.975,0.4448,1,0.4805,1.025,0.5136,1.05,0.5427,1.075,0.5677,1.1,0.5883,1.125,0.6053,1.15,0.6191,1.2,0.6393,1.25,0.6518,1.3,0.6589,1.35,0.6621,1.4,0.6625,1.45,0.6607,1.5,0.6573,1.55,0.6528,1.6,0.6474,1.65,0.6413,1.7,0.6347,1.75,0.6280,1.8,0.6210,1.85,0.6141,1.9,0.6072,1.95,0.6003,2,0.5934,2.05,0.5867,2.1,0.5804,2.15,0.5743,2.2,0.5685,2.25,0.5630,2.3,0.5577,2.35,0.5527,2.4,0.5481,2.45,0.5438,2.5,0.5397,2.6,0.5325,2.7,0.5264,2.8,0.5211,2.9,0.5168,3,0.5133,3.1,0.5105,3.2,0.5084,3.3,0.5067,3.4,0.5054,3.5,0.5040,3.6,0.5030,3.7,0.5022,3.8,0.5016,3.9,0.5010,4,0.5006,4.2,0.4998,4.4,0.4995,4.6,0.4992,4.8,0.4990,5,0.4988],
G7:[0,0.1198,0.05,0.1197,0.1,0.1196,0.15,0.1194,0.2,0.1193,0.25,0.1194,0.3,0.1194,0.35,0.1194,0.4,0.1193,0.45,0.1193,0.5,0.1194,0.55,0.1193,0.6,0.1194,0.65,0.1197,0.7,0.1202,0.725,0.1207,0.75,0.1215,0.775,0.1226,0.8,0.1242,0.825,0.1266,0.85,0.1306,0.875,0.1368,0.9,0.1464,0.925,0.1660,0.95,0.2054,0.975,0.2993,1,0.3803,1.025,0.4015,1.05,0.4043,1.075,0.4034,1.1,0.4014,1.125,0.3987,1.15,0.3955,1.2,0.3884,1.25,0.3810,1.3,0.3732,1.35,0.3657,1.4,0.3580,1.5,0.3440,1.55,0.3376,1.6,0.3315,1.65,0.3260,1.7,0.3209,1.75,0.3160,1.8,0.3117,1.85,0.3078,1.9,0.3042,1.95,0.3010,2,0.2980,2.05,0.2951,2.1,0.2922,2.15,0.2892,2.2,0.2864,2.25,0.2835,2.3,0.2807,2.35,0.2779,2.4,0.2752,2.45,0.2725,2.5,0.2697,2.55,0.2670,2.6,0.2643,2.65,0.2615,2.7,0.2588,2.75,0.2561,2.8,0.2533,2.85,0.2506,2.9,0.2479,2.95,0.2451,3,0.2424,3.1,0.2368,3.2,0.2313,3.3,0.2258,3.4,0.2205,3.5,0.2154,3.6,0.2106,3.7,0.2060,3.8,0.2017,3.9,0.1975,4,0.1935,4.2,0.1861,4.4,0.1793,4.6,0.1730,4.8,0.1672,5,0.1618]};

// Air density (lb/ft3) and speed of sound (ft/s). Pressure follows the standard atmosphere for the altitude; air is taken as dry.
function air(altFt,tempF){
  const inHg=29.9213*Math.pow(1-6.8756e-6*altFt,5.2559);
  return{rho:0.0764742*(inHg/29.9213)*(518.67/(tempF+459.67)),c:49.0223*Math.sqrt(tempF+459.67)};
}
function cd(table,m){
  let lo=0,hi=table.length/2-1;
  if(m>=table[2*hi])return table[2*hi+1];
  while(hi-lo>1){const mid=(lo+hi)>>1;if(table[2*mid]<=m)lo=mid;else hi=mid}
  const a=table[2*lo],b=table[2*hi];
  return table[2*lo+1]+(table[2*hi+1]-table[2*lo+1])*(m-a)/(b-a);
}
// Point-mass flight, RK4 in one-yard steps. Heights are inches from a level line of sight; index = yards.
function fly(L,angle,maxYd,floorIn){
  const T=DRAG[L.model],A=L.air||air(L.alt,L.temp),K=A.rho*Math.PI/(8*144*L.bc),G=32.174,h=3;
  // On a slope, distance runs along the line of sight and gravity splits into a part along it and a part across it.
  const slope=(L.slope||0)*Math.PI/180,gx=G*Math.sin(slope),gy=G*Math.cos(slope);
  const f=(vx,vy)=>{const v=Math.hypot(vx,vy),d=K*v*cd(T,v/A.c);return[-d-gx/vx,(-d*vy-gy)/vx,vy/vx,1/vx]};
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
const at=(a,yd)=>{const i=Math.floor(yd);return i+1<a.length?a[i]+(a[i+1]-a[i])*(yd-i):a[a.length-1]};
function cross(h,level,up){ // first yard where the path crosses level, going up or down
  for(let i=1;i<h.length;i++)if(up?h[i-1]<level&&h[i]>=level:h[i-1]>=level&&h[i]<level)return i-1+(level-h[i-1])/(h[i]-h[i-1]);
  return null;
}
// Aim the bore so the highest point of the path just touches the top of the target zone.
function mpbr(L){
  const r=L.zone/2;let lo=0,hi=0.15;
  for(let n=0;n<44;n++){const m=(lo+hi)/2;Math.max(...fly(L,m,3000,-r).h)>r?hi=m:lo=m}
  const p=fly(L,lo,3000,-r),top=Math.max(...p.h);
  return{angle:lo,path:p,near:cross(p.h,0,true),far:cross(p.h,0,false),max:cross(p.h,-r,false),
    peakAt:p.h.indexOf(top),enter:L.sight>r?cross(p.h,-r,true):0};
}
function zeroAt(L,yd){let lo=-0.05,hi=0.15;for(let n=0;n<44;n++){const m=(lo+hi)/2;at(fly(L,m,Math.ceil(yd)+1).h,yd)>0?hi=m:lo=m}return lo}

export {DRAG, air, fly, at, cross, mpbr, zeroAt};
