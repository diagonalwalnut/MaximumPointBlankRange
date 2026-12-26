import test from 'node:test';
import assert from 'node:assert/strict';
import {ground, sight, clockFrom, pair, elevation, tiles, placeOk, cleanPlace} from '../js/geo.js';
import {scope, solve, dial} from '../js/shot.js';
import {fly, at} from '../js/ballistics.js';

const here={lat:39,lon:-94};
const close=(a,b,slack)=>assert.ok(Math.abs(a-b)<=slack,`${a} vs ${b}`);

test('distance, direction and slope between two spots',()=>{
  // A thousandth of a degree of latitude is 111.2 meters.
  const north={lat:39.001,lon:-94};
  close(ground(here,north),121.6,0.2);
  const up=sight({...here,elev:900},{...north,elev:1083});
  close(up.bearing,0,0.01);close(up.slope,Math.atan(61/121.6)*180/Math.PI,0.1);close(up.yd,Math.hypot(121.6,61),0.3);
  assert.ok(sight({...here,elev:1083},{...north,elev:900}).slope<0);
  const flat=sight(here,{lat:39,lon:-93.999});
  close(flat.bearing,90,0.01);assert.equal(flat.slope,0);assert.ok(flat.level);
});
test('a compass wind is turned to the shooter’s clock',()=>{
  assert.equal(clockFrom(0,0),12);assert.equal(clockFrom(90,0),3);assert.equal(clockFrom(0,90),9);assert.equal(clockFrom(350,10),11);
});
test('typed coordinates',()=>{
  assert.deepEqual(pair('39.05, -94.6'),{lat:39.05,lon:-94.6});
  for(const bad of ['','Kansas City','91, 0','39.05','123 Main St'])assert.equal(pair(bad),null,bad);
});
test('elevation answers',async()=>{
  const answer=value=>elevation(here,async()=>({ok:true,json:async()=>({value})}));
  assert.equal(await answer('912.6'),913);assert.equal(await answer(912.4),912);
  assert.equal(await answer('-1000000'),null);assert.equal(await answer(null),null);
  await assert.rejects(elevation(here,async()=>({ok:false,status:500})));
});
test('scope settings at a distance agree with the path',()=>{
  const L={model:'G7',bc:.28,mv:2800,wt:150,sight:1.75,zone:6,si:100,alt:0,temp:59,slope:0};
  const r=scope(L,null,400,{unit:'MOA',click:.25,wind:10,clock:9});
  const{r:s,L:today}=solve(L,null),h=at(fly(today,s.angle,401).h,400);
  close(r.h,h,1e-9);assert.deepEqual(r.up,dial(-h,400,'MOA',.25));assert.equal(r.max,Math.floor(s.max));
  assert.ok(r.up.angle>0&&r.side>0&&r.across.angle<0,'a wind from the left pushes right, so dial left');
  assert.ok(scope({...L,slope:30},null,400,{unit:'MOA',click:.25}).h>r.h,'a slope strikes higher');
});
test('saved places are checked, and map pictures are limited',()=>{
  const m={name:' Back field ',you:{...here,elev:900,junk:1},target:{lat:39.004,lon:-94},yd:487};
  assert.ok(placeOk(m));assert.ok(!placeOk({...m,target:{lat:200,lon:0}}));
  assert.deepEqual(cleanPlace(m),{name:'Back field',you:{...here,elev:900},target:{lat:39.004,lon:-94},yd:487});
  const near=tiles([m.you,m.target]);assert.ok(near.length>20&&near.length<=150);
  assert.ok(tiles([here,{lat:40,lon:-94}]).length<=150);
});
