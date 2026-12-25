// Saving. In the Android app this is the phone's own app storage; in a browser it is localStorage.
const native=()=>globalThis.mpbrNative;
const store={
  async get(k,d){
    try{return JSON.parse(native()?await native().get(k):localStorage.getItem(k))??d}catch{return d}
  },
  async set(k,v){
    try{const s=JSON.stringify(v);if(native())await native().set(k,s);else localStorage.setItem(k,s);return true}catch{return false}
  }
};
export {store, native};
