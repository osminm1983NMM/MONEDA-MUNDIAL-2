'use strict';
// Build-time connection gate; empty reviewed origins deliberately block all networking.
// Only a reviewed, dedicated HTTPS LAB gateway may be added. Configuration is
// not authorization: each request must still be authenticated by the gateway.
const REVIEWED_LAB_ORIGINS=Object.freeze([]);
function resolveLabOrigin(config){
  if(!config||typeof config!=='object'||Array.isArray(config)||
     Object.keys(config).sort().join(',')!=='enabled,origin'||
     config.enabled!==true||typeof config.origin!=='string'||
     !REVIEWED_LAB_ORIGINS.includes(config.origin))return null;
  try{
    const u=new URL(config.origin);
    if(u.protocol!=='https:'||u.origin!==config.origin||u.username||u.password||u.port||
       !/^(lab|sandbox|test)(-[a-z0-9-]+)?\./.test(u.hostname)||
       /(?:^|\.)(supabase\.co|supabase\.in|supabase\.com|localhost|local|invalid|test|example)$/.test(u.hostname))
      return null;
    return u.origin;
  }catch{return null;}
}
module.exports=Object.freeze({resolveLabOrigin});
