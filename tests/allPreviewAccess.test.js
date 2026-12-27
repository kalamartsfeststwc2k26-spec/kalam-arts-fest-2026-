import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
test('all-results preview is super-admin gated, hides while locked and does not publish', async()=>{
 const s=await readFile(new URL('../src/pages/AllResultsPreviewPage.jsx',import.meta.url),'utf8');
 assert.match(s,/access\.profile\?\.role === 'super_admin'/);
 assert.match(s,/hidden=\{locked\}/);
 assert.match(s,/node\.inert = locked/);
 assert.match(s,/q => q\.eq\('status','draft'\)/);
 assert.doesNotMatch(s,/\.rpc\(/);
 assert.doesNotMatch(s,/\.update\(|\.insert\(|\.delete\(/);
});
