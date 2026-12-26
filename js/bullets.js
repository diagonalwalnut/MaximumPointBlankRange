// The bullet library: the copy in the app, newer copies fetched online, and your own bullets.
const UPDATE_URL='https://krzysztofgw-pl.github.io/ballistics-bullets/v1/bullets.json';

const CAL={.172:'.17',.204:'.20',.224:'.22 / .223',.243:'.243 / 6mm',.257:'.25',.264:'6.5mm',.277:'.270 / 6.8mm',.284:'7mm',.308:'.30',.338:'.338'};
const calName=d=>CAL[d]??`.${d.toFixed(3).slice(2)}`;

const num=(x,lo,hi)=>typeof x==='number'&&x>=lo&&x<=hi;
const str=(x,max=80)=>typeof x==='string'&&x.trim()!==''&&x.length<=max;
const good=b=>!!b&&str(b.id)&&str(b.maker,40)&&str(b.name)&&num(b.diameter_in,.1,1)&&num(b.weight_gr,5,1000)&&!!b.bc&&(num(b.bc.g1,.03,1.5)||num(b.bc.g7,.03,1.5));

// The shipped list plus a downloaded one. The download wins, and the bullets added here (extra) stay.
function combine(shipped,got){
  if(!got||got.format!==1||!Array.isArray(got.bullets)||!(got.version>shipped.version))return shipped;
  const fresh=got.bullets.filter(good);
  // A list that lost most of its bullets is a broken download, not an update.
  if(fresh.length<shipped.bullets.filter(b=>!b.extra).length/2)return shipped;
  const ids=new Set(fresh.map(b=>b.id)),same=(a,b)=>a.maker===b.maker&&a.diameter_in===b.diameter_in&&a.weight_gr===b.weight_gr&&a.name.split(' ')[0]===b.name.split(' ')[0];
  return{...got,bullets:[...fresh,...shipped.bullets.filter(b=>b.extra&&!ids.has(b.id)&&!fresh.some(f=>same(f,b)))]};
}

// The number to use for a bullet at a muzzle velocity. G7 when the maker gives one.
function coefficient(b,mv){
  if(b.bc.g7)return{model:'G7',bc:b.bc.g7,approx:false};
  const band=b.g1_by_speed&&mv>0&&(b.g1_by_speed.find(([from])=>mv>=from)??b.g1_by_speed.at(-1));
  return{model:'G1',bc:band?band[1]:b.bc.g1,approx:!!b.g1_by_speed};
}

const label=b=>`${b.maker} ${b.weight_gr} gr ${b.name}`;
const plain=s=>s.toLowerCase().replace(/[^a-z0-9.]+/g,'');

// Every word typed has to appear. A number also matches the weight or the caliber.
function search(list,text,diameter){
  const words=text.toLowerCase().split(/\s+/).map(plain).filter(Boolean);
  return list.filter(b=>{
    if(diameter&&b.diameter_in!==diameter)return false;
    // Your own bullets have no maker or caliber on record.
    const d=b.diameter_in,hay=plain(`${b.maker??''} ${b.name} ${b.weight_gr}gr ${d?`${calName(d)} .${d.toFixed(3).slice(2)}`:''}`);
    return words.every(w=>hay.includes(w));
  });
}

// Factory loads are found the same way, by cartridge, weight, bullet or item number.
const factoryLabel=f=>`${f.maker} ${f.weight_gr} gr ${f.bullet}`;
function searchFactory(list,text,diameter){
  const words=text.toLowerCase().split(/\s+/).map(plain).filter(Boolean);
  return list.filter(f=>{
    if(diameter&&f.diameter_in!==diameter)return false;
    const hay=plain(`${f.cartridge} ${f.maker} ${f.weight_gr}gr ${f.bullet} ${f.item??''}`);
    return words.every(w=>hay.includes(w));
  });
}

export {UPDATE_URL, calName, good, combine, coefficient, label, search, factoryLabel, searchFactory};
