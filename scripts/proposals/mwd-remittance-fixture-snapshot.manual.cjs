'use strict';
// Bounded synthetic data snapshot. Not a sandbox for hostile JavaScript Proxy objects.
// Ordinary JSON-like data only; no custom prototypes, accessors, hidden fields or sparse arrays.
function snapshotFixture(input){
  let remaining=100000;
  function copy(v,depth){
    if(--remaining<0||depth>12)throw new TypeError('fixture limit');
    if(v===null||typeof v==='boolean'||Number.isSafeInteger(v))return v;
    if(typeof v==='string'&&v.length<=1024)return v;
    if(!v||typeof v!=='object')throw new TypeError('fixture data required');
    if(Array.isArray(v)){
      if(Object.getPrototypeOf(v)!==Array.prototype)throw new TypeError('ordinary fixture array required');
      const length=Object.getOwnPropertyDescriptor(v,'length').value;
      if(!Number.isSafeInteger(length)||length<0||length>500||Reflect.ownKeys(v).length!==length+1)throw new TypeError('invalid fixture array');
      const out=[];
      for(let i=0;i<length;i++){
        const d=Object.getOwnPropertyDescriptor(v,String(i));
        if(!d||d.enumerable!==true||!Object.hasOwn(d,'value'))throw new TypeError('enumerable fixture data array required');
        out.push(copy(d.value,depth+1));
      }
      return out;
    }
    const keys=Reflect.ownKeys(v);
    if(Object.getPrototypeOf(v)!==Object.prototype||keys.length>32)throw new TypeError('invalid fixture record');
    return Object.fromEntries(keys.map(k=>{
      const d=Object.getOwnPropertyDescriptor(v,k);
      if(typeof k!=='string'||k.length>128||!d||d.enumerable!==true||!Object.hasOwn(d,'value'))throw new TypeError('enumerable fixture data fields required');
      return [k,copy(d.value,depth+1)];
    }));
  }
  return copy(input,0);
}
module.exports=Object.freeze({snapshotFixture});
