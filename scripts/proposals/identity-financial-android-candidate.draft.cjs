'use strict';
// In-process synthetic harness composition ONLY. Not a production mobile
// architecture: server authority and financial fixtures stay out of the APK.
// This module must not be imported by App.js, Metro entry points or a release.
// No provider, database, actual credentials, network or money movement.
const {createSyntheticLabFinancialReadRuntime} = require('./identity-lab-financial-read-runtime.draft.cjs');
const {createSyntheticFinancialPresentationHost} = require('./identity-financial-presentation-host.draft.cjs');
const {createSyntheticFinancialAndroidScreen} = require('./identity-financial-android-screen.draft.cjs');
const exact = (v,keys) => !!v && typeof v === 'object' &&
  [Object.prototype,null].includes(Object.getPrototypeOf(v)) &&
  Reflect.ownKeys(v).length === keys.length &&
  keys.every(k => Object.hasOwn(Object.getOwnPropertyDescriptor(v,k) || {},'value'));
function createSyntheticFinancialAndroidCandidate(config) {
  if (!exact(config,['environment','React','Native','locale','financial']) ||
      config.environment!=='synthetic' || !['es','en'].includes(config.locale) ||
      config.financial?.environment!=='synthetic') throw Error('INVALID_SYNTHETIC_CANDIDATE');
  const {React,Native,locale,financial}=config;
  const Screen=createSyntheticFinancialAndroidScreen({React,Native,environment:'synthetic',locale});
  const runtime=createSyntheticLabFinancialReadRuntime(financial);
  // One trust authority, clock and repository across the read scopes.
  // Keep the host alive across view remounts so a retired session is not
  // silently reopened by a new presentation host.
  const host=createSyntheticFinancialPresentationHost({environment:'synthetic',
    runtime,trust:financial.trust,clock:financial.clock,locale});
  const h=React.createElement,{useLayoutEffect,useState,useRef}=React;
  let owner=null,disposed=false;
  function Candidate({handle=null,onSessionEnd}={}) {
    const lease=useRef(null),[granted,setGranted]=useState(false);
    useLayoutEffect(()=>{
      const token=Object.freeze({});
      if(disposed||owner!==null)return;
      owner=token;lease.current=token;setGranted(true);
      return ()=>{
        if(owner===token){host.closeLocal();owner=null;}
        lease.current=null;
      };
    },[]);
    // Only one mounted screen can control a candidate host at a time.
    // Rejected concurrent mounts do not receive the handle or host.
    if(!granted||disposed||lease.current===null||owner!==lease.current)return null;
    return h(Screen,{host,handle,onSessionEnd});
  }
  function dispose(){
    disposed=true;
    owner=null;
    host.dispose();
  }
  // Disposal permanently closes this candidate; caller must also unmount
  // it. The harness must retire session handles at its own authority.
  return Object.freeze({Screen:Candidate,dispose});
}
module.exports=Object.freeze({createSyntheticFinancialAndroidCandidate});
