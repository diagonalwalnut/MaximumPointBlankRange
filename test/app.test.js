import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {air, fly, mpbr, zeroAt} from '../js/ballistics.js';
import {clean, setVelocity, useVelocity, shotStats, parseShots} from '../js/loads.js';
import {good, combine, coefficient, search} from '../js/bullets.js';
import {trajectory, flySlope, drift, tempFit, stationPressure, angleOf} from '../js/shot.js';
import {from14, open, merge, fits, guess, applyBullet, cleanAll} from '../js/library.js';
import {readReport, getWeather} from '../js/weather.js';
import {stamps} from '../tools/stamp.mjs';

test('the math gives the numbers the original page’s code gave',()=>{
  const want=JSON.parse(readFileSync(new URL('reference.json',import.meta.url)));
  const close=(a,b,what)=>assert.ok(a===b||Math.abs(a-b)<1e-6,`${what}: ${a} vs ${b}`);
  for(const w of want){
    const L=w.load,r=mpbr(L),f=fly(L,r.angle,500),name=`${L.model} ${L.bc} at ${L.mv}`;
    for(const k of ['angle','near','far','max','peakAt','enter'])close(r[k],w[k],`${name} ${k}`);
    [100,200,300,400,500].forEach((y,j)=>close(f.h[y],w.drop[j],`${name} drop at ${y}`));
    [100,300,500].forEach((y,j)=>close(f.v[y],w.speed[j],`${name} speed at ${y}`));
  }
});

test('matches the published 200 yard zero tables at 300 yards',()=>{
  const ASM={rho:.0751,c:1120.27},STD=air(0,59);
  for(const [name,model,bc,mv,a,h300] of [
    ['Hornady 6.5 CM 143 ELD-X','G7',.314,2700,STD,-7.9],['Hornady 6.5 CM 129 SST','G1',.485,2950,ASM,-6.8],
    ['Barnes 6.5 CM 127 LRX','G1',.468,2850,STD,-7.5],['Hornady .243 90 ELD-X','G7',.206,3150,STD,-6.1],
    ['Hornady .22 CM 80 ELD-X','G7',.244,3285,STD,-5.3],['Hornady .223 55 V-MAX','G1',.255,3240,ASM,-7],
    ['Federal .30-06 165 Trophy Bonded Tip','G1',.45,2800,ASM,-7.9]]){
    const L={model,bc,mv,air:a,sight:1.5},h=fly(L,zeroAt(L,200),300).h[300];
    assert.ok(Math.abs(h-h300)<=.15,`${name}: ${h.toFixed(2)} vs published ${h300}`);
  }
});

const near=(a,b,by,what)=>assert.ok(Math.abs(a-b)<=by,`${what}: ${a} vs ${b}`);
const G7={model:'G7',bc:.28,mv:2800,wt:150,sight:1.75,zone:6},SEA={alt:0,temp:59};

test('with every addition off, the results are exactly 1.4’s',()=>{
  for(const w of JSON.parse(readFileSync(new URL('reference.json',import.meta.url)))){
    if(w.load.air)continue;
    const r=mpbr(w.load),t=trajectory(w.load,{alt:w.load.alt,temp:w.load.temp,pressure:null,humidity:null}).r;
    for(const k of ['angle','near','far','max','peakAt','enter'])assert.equal(t[k],r[k],k);
  }
});

test('wind, slopes and measured air match the plan’s worked figures',()=>{
  const t=trajectory(G7,SEA),level=flySlope({...G7,...SEA},t.r.angle,600,null,0);
  near(Math.abs(drift(level,2800,284,10,3)),5,.05,'drift at 284');
  near(Math.abs(drift(level,2800,500,10,3)),16.6,.05,'drift at 500');
  assert.ok(drift(level,2800,284,10,3)<0,'wind from the right pushes left');
  near(drift(level,2800,284,10,12),0,1e-9,'headwind');
  for(const [deg,up] of [[30,2.7],[-30,2.7],[45,5.9]])near(flySlope({...G7,...SEA},t.r.angle,600,null,deg).h[284]-level.h[284],up,.05,`${deg} degrees`);
  near(trajectory(G7,{...SEA,pressure:29.4213}).r.max-t.r.max,.4,.1,'half an inch of pressure');
  near(trajectory(G7,{...SEA,humidity:100}).r.max-t.r.max,.1,.05,'humidity');
  near(stationPressure(29.9213,5280),24.63,.02,'pressure at a mile up');
  near(angleOf(1.0472,100,'MOA'),1,1e-4,'MOA');near(angleOf(3.6,100,'MIL'),1,1e-9,'MIL');
});

test('My zero gives the plan’s ranges and stays put when the day changes',()=>{
  const L={model:'G7',bc:.314,mv:2650,wt:143,sight:1.5,zone:6},day={alt:750,temp:50};
  for(const [yd,max,top] of [[100,184,.1],[200,246,2.1],[229,269,3],[250,87,3.8]]){
    const r=trajectory(L,day,{zero:{yd,...day}}).r;
    near(r.max,max,.7,`range from a ${yd} yard zero`);near(r.top,top,.06,`top from a ${yd} yard zero`);
  }
  assert.ok(trajectory(L,day,{zero:{yd:250,...day}}).r.over);
  const hot=trajectory(L,{alt:7000,temp:90},{zero:{yd:200,...day}}).r;
  assert.ok(hot.far>200.5,'thin air carries the same angle farther');
});

test('powder temperature needs measured results at two temperatures',()=>{
  const v=(mv,tempF,src='measured')=>({mv,tempF,src});
  assert.equal(tempFit([v(2700,40)]),null);
  assert.equal(tempFit([v(2700,40),v(2750,90,'estimated')]),null);
  assert.equal(tempFit([v(2700,40),v(2702,42)]),null);
  const f=tempFit([v(2700,40),v(2750,90)]);
  near(f.slope,1,1e-9,'slope');assert.deepEqual([f.lo,f.hi],[40,90]);
});

const old=(o={})=>({id:'a',name:'Deer load',model:'G7',bc:.28,mv:2800,wt:150,zone:6,sight:1.5,si:100,...o});
const bul={id:'b1',name:'My 150',weight_gr:150,bc:{g7:.28}};

test('ammo from 1.4 moves over with nothing lost or changed',()=>{
  const loads=[
    old({rifle:'Bergara',powder:'H4350',charge:'41 gr',notes:'n',history:[{mv:2700,src:'estimated',date:'2026-01-01'}]}),
    old({id:'b',name:'Two',rifle:'bergara'}),
    old({id:'c',name:'Three',rifle:'Bergara',sight:1.9}),
    old({id:'d',name:'.308 Win loose',bulletName:'My 150'}),
    old({id:'e',name:'Loose, other scope',sight:2})];
  const got=from14(loads,[bul]);
  assert.equal(got.ammo.length,5);assert.equal(got.bad,0);
  assert.equal(got.rifles.length,3,'one for each different setup');
  for(const g of loads){
    const l=got.ammo.find(l=>l.id===g.id),s=got.rifles.find(r=>r.id===l.rifleId)??got.loose;
    for(const k of ['mv','bc','wt','zone','model','name','powder','charge','notes'])assert.equal(l[k],g[k],k);
    assert.equal(s.sight,g.sight);assert.equal(s.si,g.si);
  }
  assert.equal(got.ammo.find(l=>l.id==='a').history.length,1);
  assert.equal(got.ammo.find(l=>l.id==='d').bulletId,'b1');
  assert.equal(got.ammo.find(l=>l.id==='d').chambering,'.308 Win');
});

test('1.4 backups restore, and restoring twice adds nothing',()=>{
  const file={app:'mpbr',version:2,loads:[old({rifle:'Bergara'}),old({id:'z',name:'Bad',bc:9})],bullets:[bul]},none=cleanAll(null);
  const first=merge(none,open(file));
  assert.equal(first.added,3);assert.equal(open(file).bad,1);
  assert.equal(first.ammo[0].rifleId,first.rifles[0].id);
  const second=merge(first,open(file,first.loose));
  assert.equal(second.added,0);assert.equal(second.ammo.length,1);
  const changed=merge(first,open({...file,loads:[old({rifle:'Bergara',mv:2851})]},first.loose));
  assert.equal(changed.ammo[1].name,'Deer load (2)');assert.equal(changed.ammo[0].mv,2800);
  const v3=JSON.parse(JSON.stringify({app:'mpbr',version:3,...first}));
  assert.equal(merge(none,open(v3)).added,3);
  assert.equal(open({hello:1}),null);
});

test('rifles show ammo that fits, and never 5.56 in a .223',()=>{
  assert.ok(fits({chambering:'308 Winchester'},{chambering:'.308 Win'}));
  assert.ok(fits({chambering:'5.56 NATO'},{chambering:'.223 Rem'}));
  assert.ok(!fits({chambering:'.223 Rem'},{chambering:'5.56 NATO'}));
  assert.ok(fits({chambering:'.308 Win'},{}));assert.ok(fits(null,{chambering:'.308 Win'}));
  assert.equal(guess('Hornady 6.5 Creedmoor 143'),'6.5 Creedmoor');assert.equal(guess('Deer load'),'');
});

test('correcting a shared bullet corrects all ammo that uses it',()=>{
  const l=[old({bulletId:'b1'}),old({id:'b',bulletId:'b1',mv:2600}),old({id:'c'})].map(clean);
  assert.deepEqual(applyBullet(l,{...bul,bc:{g7:.3}}).map(x=>x.bc),[.3,.3,.28]);
  assert.equal(l[0].bulletId,'b1','the link survives a restart');
});

test('weather: units, gaps, old reports, rounding and outside the US',async()=>{
  const q=(unitCode,value)=>({unitCode:`wmoUnit:${unitCode}`,value}),time=new Date().toISOString();
  const full={timestamp:time,temperature:q('degC',4.2),windSpeed:q('km_h-1',16.1),windGust:q('km_h-1',null),windDirection:q('degree_(angle)',340),barometricPressure:q('Pa',101020),relativeHumidity:q('percent',31.1)};
  const r=readReport(full);
  assert.deepEqual([r.tempF,r.wind,r.gust,r.humidity],[40,10,null,31]);
  assert.equal(readReport({...full,timestamp:'2020-01-01T00:00:00Z'}),null);
  assert.equal(readReport({...full,temperature:q('degC',null)}),null);
  const asked=[],st=(id,x)=>({geometry:{coordinates:[x,39.7]},properties:{stationIdentifier:id,name:id}});
  const get=async url=>{asked.push(url);const body=url.includes('/points/')?{properties:{forecast:'f',observationStations:'s'}}:url==='f'?{properties:{elevation:q('m',1587)}}:url==='s'?{features:[st('GAPS',-105),st('GOOD',-104.8)]}:{properties:url.includes('GAPS')?{...full,windSpeed:q('km_h-1',null)}:full};return{ok:true,status:200,json:async()=>body}};
  const w=await getWeather(39.73921,-104.99034,get);
  assert.equal(w.station,'GOOD');assert.equal(w.alt,5207);near(w.pressure,24.63,.03,'station pressure');
  assert.ok(asked[0].endsWith('/points/39.74,-105.00'),asked[0]);
  await assert.rejects(getWeather(51.5,-.1,async()=>({status:404})),e=>e.outside===true);
});

const factory=JSON.parse(readFileSync(new URL('../data/factory.json',import.meta.url)));
test('every factory load is complete and says where it was checked',()=>{
  assert.equal(new Set(factory.loads.map(l=>l.id)).size,factory.loads.length);
  for(const l of factory.loads)assert.ok(l.name&&l.cartridge&&l.dia&&['G1','G7'].includes(l.model)&&l.bc>0&&l.wt>0&&l.mv>500&&l.barrel>0&&l.page?.startsWith('https://'),l.id);
});

test('a new velocity keeps the old one, and you can switch back',()=>{
  const l={id:'a',name:'x',mv:2650,src:'estimated',date:'2026-12-01',history:[]};
  const next=setVelocity(l,{mv:2851,src:'measured',date:'2026-12-24',shots:[2695,2707]});
  assert.equal(next.mv,2851);
  assert.deepEqual(next.history,[{mv:2650,src:'estimated',date:'2026-12-01'}]);
  const back=useVelocity(next,0);
  assert.equal(back.mv,2650);
  assert.equal(back.shots,undefined);
  assert.deepEqual(back.history,[{mv:2851,src:'measured',date:'2026-12-24',shots:[2695,2707]}]);
});

test('chronograph shots give average, spread and standard deviation',()=>{
  assert.deepEqual(parseShots('2641, 2655\n2638  '),[2641,2655,2638]);
  const s=shotStats([2641,2655,2638]);
  assert.equal(s.es,17);
  assert.ok(Math.abs(s.avg-2644.6667)<.001);
  assert.ok(Math.abs(s.sd-9.0738)<.001);
  assert.equal(shotStats([]),null);
  const named={id:'a',name:'Hornady 143 gr ELD-X, 2,700 fps',autoName:true,mv:2700,src:'estimated',date:'',history:[]};
  assert.equal(setVelocity(named,{mv:2645}).name,'Hornady 143 gr ELD-X, 2,645 fps');
});

const lib=JSON.parse(readFileSync(new URL('../data/bullets.json',import.meta.url)));

test('every bullet in the library is usable',()=>{
  assert.deepEqual(lib.bullets.filter(b=>!good(b)),[]);
  assert.equal(new Set(lib.bullets.map(b=>b.id)).size,lib.bullets.length);
});

test('bullet search and speed ranges',()=>{
  assert.ok(search(lib.bullets,'hornady 143 eld-x',null).some(b=>b.bc.g7===.315));
  assert.ok(search(lib.bullets,'6.5 lrx 127',null).length);
  const b={bc:{g1:.5},g1_by_speed:[[2800,.505],[1800,.496],[0,.485]]};
  assert.equal(coefficient(b,2900).bc,.505);
  assert.equal(coefficient(b,2000).bc,.496);
  assert.equal(coefficient(b,900).bc,.485);
});

test('an online list only replaces the shipped one when it is newer and whole',()=>{
  const newer={...lib,version:lib.version+1,bullets:lib.bullets.filter(b=>!b.extra)};
  assert.equal(combine(lib,newer).bullets.length,lib.bullets.length);
  assert.equal(combine(lib,{...newer,version:lib.version}),lib);
  assert.equal(combine(lib,{...newer,bullets:newer.bullets.slice(0,5)}),lib);
  assert.equal(combine(lib,null),lib);
});

test('sw.js version matches the files it caches',()=>{
  const{have,want}=stamps();
  assert.equal(have,want,'run `npm run stamp`');
});
