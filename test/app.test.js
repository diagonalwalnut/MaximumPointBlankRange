import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {air, fly, mpbr, zeroAt} from '../js/ballistics.js';
import {seed} from '../js/presets.js';
import {clean, merge, fromFlatLoads, fits, cartridgesFor, byId, solverLoad} from '../js/library.js';
import {stamps} from '../tools/stamp.mjs';

test('every preset gives the numbers the original page gave',()=>{
  const want=JSON.parse(readFileSync(new URL('original-page.json',import.meta.url)));
  const close=(a,b,what)=>assert.ok(a===b||Math.abs(a-b)<1e-6,`${what}: ${a} vs ${b}`);
  const lib=seed();assert.equal(lib.cartridges.length,want.length);
  lib.cartridges.forEach((c,i)=>{
    const L=solverLoad(lib,lib.rifles.find(r=>fits(r,c)),c,{alt:750,temp:50});
    const w=want[i],r=mpbr(L),f=fly(L,r.angle,500);
    for(const k of ['angle','near','far','max','peakAt','enter'])close(r[k],w[k],`${w.name} ${k}`);
    [100,200,300,400,500].forEach((y,j)=>close(f.h[y],w.drop[j],`${w.name} drop at ${y}`));
    [100,300,500].forEach((y,j)=>close(f.v[y],w.speed[j],`${w.name} speed at ${y}`));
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

test('starting points are valid and every cartridge has a rifle',()=>{
  const lib=seed();
  assert.deepEqual(clean(lib),lib);
  for(const c of lib.cartridges)assert.ok(lib.rifles.some(r=>fits(r,c)),c.id);
  assert.equal(cartridgesFor(lib,byId(lib.rifles,'r-65cm')).length,4);
});

test('chamberings match however they are written, and .223 does not take 5.56',()=>{
  const f=(a,b)=>fits({chambering:a},{chambering:b});
  assert.ok(f('.30-06 Springfield','30-06'));assert.ok(f('.223 Remington','.223 Rem'));
  assert.ok(f('5.56 NATO','.223 Rem'));assert.ok(!f('.223 Rem','5.56 NATO'));assert.ok(!f('6.5 Creedmoor','6.5 PRC'));
});

test('a restore updates untouched starting points and never overwrites your changes',()=>{
  const theirs=seed();byId(theirs.cartridges,'c-0').mv=2712;byId(theirs.bullets,'b-140eh').bc=.311;
  let m=merge(seed(),theirs);
  assert.equal(m.updated,2);assert.equal(m.added,0);assert.equal(byId(m.lib.cartridges,'c-0').mv,2712);
  const mine=seed();byId(mine.cartridges,'c-0').mv=2690;byId(mine.bullets,'b-140eh').bc=.309;
  m=merge(mine,theirs);
  assert.equal(byId(m.lib.cartridges,'c-0').mv,2690);assert.equal(byId(m.lib.bullets,'b-140eh').bc,.309);
  assert.ok(m.lib.cartridges.some(c=>c.mv===2712));
  const again=merge(m.lib,theirs);
  assert.equal(again.added,0);assert.equal(again.lib.cartridges.length,m.lib.cartridges.length);
  assert.equal(merge(seed(),{rifles:[null,{id:'x'}],cartridges:[{id:'c',bulletId:'nope'}]}).bad,3);
});

test('loads saved by the first version keep their numbers',()=>{
  const l={id:'a',name:'Deer rifle',model:'G7',bc:.314,mv:2712,wt:143,zone:8,sight:1.7,si:100,alt:750,temp:50};
  const others=[{...l,name:'.308 Win, 150 SST',model:'G1',bc:.415,wt:150,mv:2800},{...l,name:'Mystery',bc:.222,wt:99}];
  const m=fromFlatLoads(seed(),[l,...others,{...l,mv:'2712'}]);
  assert.equal(m.added,3);assert.equal(m.bad,1);
  for(const o of [l,...others]){
    const c=m.lib.cartridges.find(c=>c.name===o.name),r=m.lib.rifles.find(r=>fits(r,c)),L=solverLoad(m.lib,r,c,o);
    for(const k of ['model','bc','mv','wt','zone','sight','si'])assert.equal(L[k],o[k],`${o.name} ${k}`);
  }
  assert.equal(m.lib.cartridges.find(c=>c.name==='Deer rifle').bulletId,'b-143eldx');
  assert.deepEqual(clean(m.lib),m.lib);
  assert.equal(fromFlatLoads(m.lib,[l,...others]).added,0);
});

test('sw.js version matches the files it caches',()=>{
  const{have,want}=stamps();
  assert.equal(have,want,'run `npm run stamp`');
});
