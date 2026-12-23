#!/usr/bin/env node
// Apply only in a disposable npm-ci staging directory, never to tracked application files.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const root = fs.realpathSync(process.argv[2]);
const cli = path.join(root, 'node_modules/expo/node_modules/@expo/cli');
const target = path.join(cli, 'build/src/utils/npm.js');
assert.equal(JSON.parse(fs.readFileSync(path.join(cli,'package.json'))).version,'54.0.28');
assert.equal(JSON.parse(fs.readFileSync(path.join(root,'node_modules/tar/package.json'))).version,'8.0.2');
assert.equal(fs.realpathSync(target),target);
const before = fs.readFileSync(target,'utf8');
// Match the compiled SDK54 call, preserving the original extraction options and
// file selection. Fail closed on any unexpected upstream layout.
const pattern = /await pipeline\(\s*stream,\s*transformStream,\s*(\(0,\s*[^;\n]*?\.extract\))\(\s*(\{[\s\S]*?\})\s*,\s*fileList\s*\)\s*\);/g;
const matches = [...before.matchAll(pattern)];
assert.equal(matches.length,1,'expected exactly one legacy extraction call');
const [old, extract, options] = matches[0];
assert.match(options,/\bcwd\b/);
assert.match(options,/\bfilter\b/);
assert.match(options,/\bonentry\s*:/);
assert.match(options,/\bstrip\s*:\s*strip\s*\?\?\s*1/);
assert.equal((options.match(/\binput\s*:/g)||[]).length,0);
const start=before.lastIndexOf('async function extractNpmTarballAsync(',matches[0].index);
assert.ok(start>=0,'unexpected function boundary');
const prefix=before.slice(start,matches[0].index);
const passthrough=/const transformStream\s*=\s*new\s+[^;]+;\s*transformStream\.on\(['"]data['"],\s*\(chunk\)\s*=>\s*\{\s*hash\.update\(chunk\);\s*\}\);\s*$/;
assert.match(prefix,passthrough);
const replacement='const input = (async function* () { for await (const chunk of stream) { hash.update(chunk); yield chunk; } })();\n    await '+extract+'({ input, strict: true, preservePaths: false, ...'+options+' }, fileList);';
const after=before.slice(0,start)+prefix.replace(passthrough,'')+replacement+before.slice(matches[0].index+old.length);
assert.notEqual(after,before);
fs.writeFileSync(target,after);
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
console.log(JSON.stringify({cli:'54.0.28',tar:'8.0.2',before:sha(before),after:sha(after),changedCalls:1}));
