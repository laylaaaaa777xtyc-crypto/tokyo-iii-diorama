import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const origin='http://127.0.0.1:5174';
const response=await fetch(origin+'/?view=underground&city=stored&lighting=day');assert.equal(response.status,200);
const html=await response.text();assert.match(html,/section-toggle/);assert.match(html,/V0\.6/);assert.match(html,/replay-lightshow/);assert.doesNotMatch(html,/landmark-card|labels-toggle/);
const assets=[...html.matchAll(/(?:src|href)="(\/assets\/[^\"]+)"/g)].map(m=>m[1]);
for(const asset of [...assets,'/textures/facade-ribbon-emissive.png']){const result=await fetch(origin+asset);assert.equal(result.status,200,asset);assert.ok((await result.arrayBuffer()).byteLength>0);}
const glbResponse=await fetch(origin+'/models/tokyo-iii.glb');assert.equal(glbResponse.status,200);
const remote=Buffer.from(await glbResponse.arrayBuffer()),local=await readFile(new URL('../public/models/tokyo-iii.glb',import.meta.url));
assert.equal(createHash('sha256').update(remote).digest('hex'),createHash('sha256').update(local).digest('hex'));
console.log(JSON.stringify({passed:true,index:200,compiledAssets:assets.length,nightTexture:200,servedGLBMatchesSource:true,glbBytes:remote.length,note:'HTTP asset verification; not an interactive browser or WebGL rendering test.'}));
