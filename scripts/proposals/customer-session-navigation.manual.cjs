'use strict';
// Draft session presentation adapter. Not imported by the installed APK.
// verifySession MUST be a trusted server-backed adapter bound to the exact
// supplied session and sandbox issuer; it must check live session and service
// enrollment. This controller cannot establish authorization by itself.
// Never implement verifySession by decoding a JWT or comparing email addresses.
const {projectCustomerNavigation}=require('./customer-navigation-contract.manual.cjs');
function createCustomerSessionNavigation({environment,locale='es',verifySession}={}){
 if(environment!=='sandbox'||!['es','en'].includes(locale)||typeof verifySession!=='function')throw Error('INVALID_NAVIGATION_HOST');
 const closed=state=>projectCustomerNavigation({environment,locale,sessionState:state,services:null});
 let view=closed('signed_out'),generation=0,pending=null,disposed=false;
 function reset(state){
  const revision=++generation,old=pending;
  pending=null;view=closed(state);
  old?.abort();
  return revision;
 }
 async function replaceSession(session){
  if(disposed)return view;
  // Session replacement always erases the old navigation before verifying.
  // The handle is passed only to the verifier, never stored or returned.
  const valid=typeof session==='string'&&session.length>0&&session.length<=8192&&/^[A-Za-z0-9._~-]+$/.test(session);
  const revision=reset(session===null?'signed_out':valid?'verifying':'locked');
  if(!valid||disposed||generation!==revision)return view;
  const controller=new AbortController();pending=controller;
  try{
   const result=await verifySession(session,controller.signal);
   if(disposed||generation!==revision||controller.signal.aborted)return view;
   const next=projectCustomerNavigation(result);
   view=next.sessionState==='verified'&&next.locale===locale?next:closed('locked');
  }catch{
   if(!disposed&&generation===revision)view=closed('locked');
  }finally{
   if(pending===controller)pending=null;
  }
  return view;
 }
 function invalidate(){if(!disposed)reset('locked');return view;}
 function signOut(){if(!disposed)reset('signed_out');return view;}
 function dispose(){if(!disposed){disposed=true;reset('signed_out');}}
 // A stale press must not open a view after logout or account replacement.
 // Every actual read still requires independent server authorization.
 function canOpenReadOnlyView(snapshot,id){
  return !disposed&&snapshot===view&&view.sessionState==='verified'&&
   view.services.some(s=>s.id===id&&s.canOpenReadOnlyView===true);
 }
 return Object.freeze({current:()=>view,replaceSession,invalidate,signOut,dispose,canOpenReadOnlyView});
}
module.exports=Object.freeze({createCustomerSessionNavigation});
