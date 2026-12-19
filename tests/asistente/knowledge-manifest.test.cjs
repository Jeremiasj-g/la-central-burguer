/* eslint-disable @typescript-eslint/no-require-imports -- Node tests use CommonJS. */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'docs/assistant/knowledge-manifest.json'),'utf8'));

test('documentación interna: manifiesto explícito y denegación de indexación',()=>{
 assert.equal(manifest.defaultPolicy,'deny');
 assert.equal(manifest.allowAutomaticIndexing,false);
 assert.match(manifest.sourceCommit,/^[a-f0-9]{40}$/);
 assert.ok(manifest.documents.length>0);
 const ids=new Set();
 for(const doc of manifest.documents){
  assert.ok(!ids.has(doc.id));ids.add(doc.id);
  assert.match(doc.path,/^docs\/[a-z0-9/._-]+\.md$/);
  assert.ok(!doc.path.split('/').includes('..'));
  assert.equal(doc.classification,'internal');
  assert.equal(doc.providerApproved,false);
  assert.equal(doc.index,false);
  assert.ok(fs.statSync(path.join(root,doc.path)).isFile());
 }
});
test('corpus gratuito no importa la documentación real automáticamente',()=>{
 const corpus=fs.readFileSync(path.join(root,'src/features/asistente/knowledge/synthetic-corpus.server.ts'),'utf8');
 assert.doesNotMatch(corpus,/from\s+['"][^'"]*docs\/|readFile|knowledge-manifest/);
 assert.match(corpus,/classification:\s*'synthetic'/);
});
