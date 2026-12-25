// Writes a hash of the cached files into sw.js, so devices pick up a new release.
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const root=new URL('../',import.meta.url),sw=new URL('sw.js',root);
export function stamps(){
  const src=readFileSync(sw,'utf8'),hash=createHash('sha256');
  const files=[...src.match(/FILES=\[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map(m=>m[1]==='./'?'index.html':m[1]);
  for(const f of files)hash.update(f).update(readFileSync(new URL(f,root)));
  return{src,have:src.match(/VERSION='([^']*)'/)[1],want:hash.digest('hex').slice(0,12)};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const{src,want}=stamps();
  writeFileSync(sw,src.replace(/VERSION='[^']*'/,`VERSION='${want}'`));
  console.log('sw.js version',want);
}
