import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {air, fly, mpbr, zeroAt} from '../js/ballistics.js';
import {P} from '../js/presets.js';
import {merge} from '../js/loads.js';
import {stamps} from '../tools/stamp.mjs';

test('every preset gives the numbers the original page gave',()=>{
  const want=JSON.parse(readFileSync(new URL('original-page.json',import.meta.url)));
  const close=(a,b,what)=>assert.ok(a===b||Math.abs(a-b)<1e-6,`${what}: ${a} vs ${b}`);
  assert.equal(P.length,want.length);
  P.forEach((L,i)=>{
    const w=want[i],r=mpbr(L),f=fly(L,r.angle,500);
    assert.equal(L.name,w.name);
    for(const k of ['angle','near','far','max','peakAt','enter'])close(r[k],w[k],`${L.name} ${k}`);
    [100,200,300,400,500].forEach((y,j)=>close(f.h[y],w.drop[j],`${L.name} drop at ${y}`));
    [100,300,500].forEach((y,j)=>close(f.v[y],w.speed[j],`${L.name} speed at ${y}`));
  });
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

test('restoring a backup adds loads and never overwrites one',()=>{
  const l={id:'a',name:'Deer rifle',model:'G7',bc:.314,mv:2650,wt:143,zone:6,sight:1.5,si:100,alt:750,temp:50};
  assert.deepEqual(merge([l],[l]),{add:[],same:1,bad:0});
  const other=merge([l],[{...l,mv:2701}]);
  assert.equal(other.add[0].name,'Deer rifle (2)');
  assert.equal(other.add[0].mv,2701);
  assert.equal(merge([l,...other.add],[{...l,mv:2701}]).same,1);
  assert.equal(merge([],[null,{},{...l,mv:'2650'},{...l,bc:9}]).bad,4);
});

test('sw.js version matches the files it caches',()=>{
  const{have,want}=stamps();
  assert.equal(have,want,'run `npm run stamp`');
});
