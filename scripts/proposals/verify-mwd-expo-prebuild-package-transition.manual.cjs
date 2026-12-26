'use strict';
// Unexecuted proposal. Accept only the documented candidate's anticipated
// Expo run-script normalization, never a dependency or other metadata change.
const fs=require('node:fs');
const {isDeepStrictEqual}=require('node:util');
if(process.argv.length!==5||process.argv[2]!=='MWD_PREBUILD_PACKAGE_TRANSITION_AUTHORIZED')
  throw Error('Explicit owner authorization required');
function read(path){
  const st=fs.lstatSync(path);
  if(!st.isFile()||st.isSymbolicLink()||st.size>65536)throw Error('Invalid manifest file');
  const result=JSON.parse(fs.readFileSync(path,'utf8'));
  if(!result||Object.getPrototypeOf(result)!==Object.prototype)throw Error('Invalid manifest');
  return result;
}
const before=read(process.argv[3]),after=read(process.argv[4]);
if(!isDeepStrictEqual(before.scripts,{start:'expo start',android:'expo start --android'}))
  throw Error('Unexpected original script set');
const permitted=[
  before.scripts,
  {start:'expo start',android:'expo run:android'},
  {start:'expo start',android:'expo run:android',ios:'expo run:ios'}
];
if(!permitted.some(s=>isDeepStrictEqual(s,after.scripts)))
  throw Error('Unexpected generated script changes; investigate before building');
const {scripts:oldScripts,...oldRest}=before;
const {scripts:newScripts,...newRest}=after;
if(!isDeepStrictEqual(oldRest,newRest))
  throw Error('Unexpected dependency or manifest metadata change');
console.log('Accepted exact script transition:',JSON.stringify({before:oldScripts,after:newScripts}));
console.log('Dependency declarations, overrides and other manifest fields unchanged.');
