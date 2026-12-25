// The fields of a load, and the range each one may take.
const LIM={mv:[400,5000,'Muzzle velocity'],wt:[5,1000,'Bullet weight'],bc:[.03,1.5,'Ballistic coefficient'],zone:[.5,30,'Vital zone'],sight:[0,6,'Sight height'],si:[10,1000,'Sight-in distance'],alt:[-1000,15000,'Altitude'],temp:[-60,130,'Temperature']};
const N=Object.keys(LIM);

const FIELDS=['name','model',...N];
const ok=l=>!!l&&typeof l==='object'&&typeof l.name==='string'&&l.name.trim()!==''&&(l.model==='G1'||l.model==='G7')&&N.every(k=>typeof l[k]==='number'&&l[k]>=LIM[k][0]&&l[k]<=LIM[k][1]);
const newId=()=>'l'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);

// Work out what a backup adds. A load whose name is taken by a different load gets a numbered name.
function merge(mine,got){
  const add=[];let same=0,bad=0;
  const key=l=>[l.model,...N.map(k=>l[k])].join(),base=s=>s.toLowerCase().replace(/ \(\d+\)$/,'');
  for(const g of got){
    if(!ok(g)){bad++;continue}
    const all=[...mine,...add],l={id:newId(),...Object.fromEntries(FIELDS.map(k=>[k,g[k]]))};
    l.name=l.name.trim().slice(0,60);
    if(all.some(m=>key(m)===key(l)&&base(m.name)===base(l.name))){same++;continue}
    const name=l.name;
    for(let n=2;all.some(m=>m.name.toLowerCase()===l.name.toLowerCase());n++)l.name=`${name.slice(0,54)} (${n})`;
    add.push(l);
  }
  return{add,same,bad};
}

export {LIM, N, newId, merge};
