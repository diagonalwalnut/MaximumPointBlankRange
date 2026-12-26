import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {searchFactory} from '../js/bullets.js';
import {air, fly, mpbr, at} from '../js/ballistics.js';
import {measuredAir, standardPressure, powderSlope, velocityAt, solve, drift, across, dial} from '../js/shot.js';
import {reading, weather, parsePlace, NoWeather} from '../js/weather.js';
import {clean, merge, keepRifle, setVelocity} from '../js/loads.js';

// A made-up example load.
const L={model:'G7',bc:.28,mv:2800,wt:150,zone:6,sight:1.75,si:100,alt:0,temp:59};
const near=(a,b,d,what='')=>assert.ok(Math.abs(a-b)<=d,`${what} ${a} vs ${b}`);

test('with nothing extra filled in, the answer is the solver’s own',()=>{
  const{r}=solve(L),was=mpbr(L);
  for(const k of ['angle','near','far','max','peakAt','enter'])assert.equal(r[k],was[k],k);
  assert.equal(r.over,null);
  assert.deepEqual(solve({...L,slope:0}).r.path,r.path);
});

test('a slope raises the path, uphill or down, and leaves the zero alone',()=>{
  const flat=solve(L).r;
  for(const slope of [30,-30]){
    const{r}=solve({...L,slope});
    assert.equal(r.angle,flat.angle);
    near(r.path.h[284]-flat.path.h[284],2.7,.1,'30 degrees');
    assert.ok(r.over>50&&r.over<r.low,'climbs out of the top first');
  }
});

test('dry standard pressure matches the built-in air, and water vapor thins it a little',()=>{
  for(const [alt,temp] of [[0,59],[5000,30]]){
    const a=measuredAir(alt,temp,standardPressure(alt),0),b=air(alt,temp);
    near(a.rho,b.rho,1e-6);near(a.c,b.c,1e-9);
  }
  near(measuredAir(0,59,29.9213,100).rho/air(0,59).rho,.9937,.0005);
  near(solve({...L,hum:100}).r.max-solve(L).r.max,.1,.1,'humidity');
});

test('a zero of your own stays put when the day changes',()=>{
  const home={...L,zero:200,zeroAlt:0,zeroTemp:59};
  const a=solve(home).r,b=solve({...home,alt:8000,temp:20}).r;
  near(a.far,200,.01);
  assert.equal(a.angle,b.angle);
  const far=solve({...home,zero:300}).r;
  assert.ok(far.over<far.low&&far.top>3,'too far a zero goes over the top');
});

test('crosswind drift and which way it pushes',()=>{
  const{r}=solve(L),f=fly(L,r.angle,500);
  near(Math.abs(drift(f,L.mv,284,10)),5.0,.1);
  near(drift(f,L.mv,500,10),16.6,.1);
  assert.equal(across(10,3),-10);assert.equal(across(10,9),10);
  assert.ok(Math.abs(across(10,12))===0&&Math.abs(across(10,6))===0);
  near(across(10,1),-5,.01);
});

test('powder temperature needs results at different temperatures',()=>{
  const load={mv:2800,src:'measured',shotTemp:70,powderTemp:true,history:[{mv:2760,src:'measured',shotTemp:30}]};
  assert.equal(powderSlope(load).slope,1);
  assert.equal(velocityAt(load,20),2750);
  assert.equal(velocityAt({...load,powderTemp:false},20),2800);
  assert.equal(powderSlope({...load,history:[]}).why,'few');
  assert.equal(powderSlope({...load,history:[{mv:2790,src:'measured',shotTemp:65}]}).why,'close');
  assert.equal(powderSlope({...load,history:[{mv:2400,src:'measured',shotTemp:30}]}).why,'odd');
  assert.equal(powderSlope({...load,history:[{mv:2760,src:'estimated',shotTemp:30}]}).why,'few');
});

test('dialing in MOA and MIL',()=>{
  assert.equal(dial(10.47,100,'MOA',.25).clicks,40);
  assert.equal(dial(-18,500,'MIL',.1).clicks,10);
});

test('new fields are kept, and old backups still restore',()=>{
  const old={id:'a',name:'x',model:'G7',bc:.28,mv:2800,wt:150,zone:6,sight:1.5,si:100};
  const c=clean(old);
  for(const k of ['zero','powderTemp','shotTemp'])assert.ok(!(k in c),k);
  const more=clean({...old,zero:200,zeroAlt:500,zeroTemp:40,powderTemp:true,shotTemp:55});
  assert.deepEqual([more.zero,more.zeroAlt,more.zeroTemp,more.powderTemp,more.shotTemp],[200,500,40,true,55]);
  assert.equal(merge([c],[{...old,zero:200}]).add.length,1);
  assert.equal(setVelocity(more,{mv:2810}).shotTemp,undefined);
  assert.deepEqual(keepRifle(keepRifle([],{name:'Seven',sight:1.5,si:100}),{name:'seven',sight:1.8,si:200}),[{name:'seven',sight:1.8,si:200}]);
});

test('a station report turns into the app’s units, with pressure at the place',()=>{
  const q=(value,unitCode)=>({value,unitCode:'wmoUnit:'+unitCode});
  const obs={timestamp:'2026-12-26T01:30:00+00:00',temperature:q(8,'degC'),relativeHumidity:q(45.75,'percent'),windSpeed:q(14.832,'km_h-1'),windDirection:q(200,'degree_(angle)'),windGust:q(null,'km_h-1'),barometricPressure:q(101557.8,'Pa')};
  const r=reading(obs,5000);
  assert.deepEqual([r.temp,r.hum,r.wind,r.gust,r.from],[46,46,9,null,'SSW']);
  near(r.press,24.92,.05);
  assert.deepEqual(parsePlace('39.05',' -94.6 '),{lat:39.05,lon:-94.6});
  assert.equal(parsePlace('',''),null);assert.equal(parsePlace('99','0'),null);
});

test('the weather comes from the nearest recent station, and the place is rounded before it is sent',async()=>{
  const now=Date.parse('2026-12-26T02:00:00Z'),asked=[];
  const q=(value,unitCode)=>({value,unitCode:'wmoUnit:'+unitCode});
  const obs=t=>({properties:{timestamp:t,temperature:q(0,'degC'),windSpeed:q(0,'km_h-1')}});
  const site=id=>({geometry:{coordinates:[-94.6,39.1]},properties:{stationIdentifier:id,name:id}});
  const answers={'/points/39.06,-94.58':{properties:{forecastHourly:'H',observationStations:'S'}},H:{properties:{elevation:q(274,'m')}},S:{features:[site('OLD'),site('NEW')]},'/stations/OLD/observations/latest':obs('2026-12-25T01:00:00Z'),'/stations/NEW/observations/latest':obs('2026-12-26T01:30:00Z')};
  const fetcher=async url=>{const k=url.replace('https://api.weather.gov','');asked.push(k);return{ok:k in answers,status:k in answers?200:404,json:async()=>answers[k]}};
  const w=await weather({lat:39.0567,lon:-94.5833},fetcher,now);
  assert.deepEqual([w.station,w.temp,w.alt,w.wind,w.from],['NEW',32,899,0,null]);
  assert.ok(!asked.join().includes('39.0567'));
  await assert.rejects(weather({lat:51.5,lon:0},fetcher,now),NoWeather);
});

test('every factory load is usable and can be found by cartridge and weight',()=>{
  const{loads}=JSON.parse(readFileSync(new URL('../data/factory.json',import.meta.url)));
  assert.equal(new Set(loads.map(f=>f.id)).size,loads.length);
  for(const f of loads)assert.ok(f.mv>=1000&&f.mv<=4500&&f.bc>=.1&&f.bc<=.8&&(f.model==='G1'||f.model==='G7'),f.id);
  for(const q of ['6.5 creedmoor 143','243 90','30-06 178','223 55','300 blackout','22 creedmoor'])assert.ok(searchFactory(loads,q,null).length,q);
  assert.equal(clean({id:'a',name:'x',model:'G7',bc:.315,mv:2700,wt:143,zone:6,sight:1.5,si:100,src:'box',barrel:24}).src,'box');
});
