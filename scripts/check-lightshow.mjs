import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {createCity} from '../src/city.js';
import {buildingLightSeed,windowOnset,windowGain,referenceWindowProgress,LIGHTSHOW} from '../src/window-lights.js';

const model=createCity(),materials=Object.values(model.materials);
assert.ok(materials.filter(m=>m.userData.architecturalWhite).length>100);
assert.ok(materials.filter(m=>m.userData.architecturalWhite).every(m=>m.color.getHex()===0xffffff&&m.metalness===0),'All architecture must have a white, non-metallic base');
const seedKeys=new Set();
model.root.traverse(o=>{
  if(!o.isMesh||!o.material.userData?.facade)return;
  const seeds=o.geometry.getAttribute('aLightSeed');assert.ok(seeds,'Merged facade lost its per-building seed');
  for(let i=0;i<seeds.count;i++)seedKeys.add(`${seeds.getX(i)},${seeds.getY(i)}`);
});
for(const b of model.buildingRecords){
  const s=buildingLightSeed(b.id);
  // School and apartment have hand-authored facade details, as well as recorded bodies.
  assert.ok(seedKeys.has(`${s[0]},${s[1]}`),`Missing facade seed for ${b.id}`);
  assert.ok(new Set(Array.from({length:8},(_,x)=>windowOnset(s,x,0))).size===8,'A whole floor shares one ignition time');
}
const distribution=[];
for(const progress of [0,.05,.10,.18,.40,.65,1]){
  let lit=0,buildingsLit=0;
  for(const b of model.buildingRecords){
    const seed=buildingLightSeed(b.id);let count=0;
    for(let y=0;y<8;y++)for(let x=0;x<8;x++)if(windowGain(seed,x,y,progress)>.5)count++;
    lit+=count;if(count)buildingsLit++;
    if(progress===1)assert.equal(count,64,'Some buildings never finish illuminating');
  }
  distribution.push({progress,windowsLit:lit,totalWindows:557*64,buildingsLit});
}
assert.equal(distribution[0].windowsLit,0);
assert.ok(distribution[1].windowsLit>0&&distribution[1].windowsLit<557*64*.01,'Initial light points are not sparse');
assert.ok(distribution[2].buildingsLit<557*.5,'All buildings light too early');
assert.equal(distribution.at(-1).buildingsLit,557);
for(let i=1;i<distribution.length;i++)assert.ok(distribution[i].windowsLit>distribution[i-1].windowsLit);
assert.equal(referenceWindowProgress(LIGHTSHOW.firstLights),0);
assert.equal(referenceWindowProgress(LIGHTSHOW.fullyLit),1);
let previous=0;for(let t=0;t<=40;t+=.1){const p=referenceWindowProgress(t);assert.ok(p>=previous);previous=p;}
const result={passed:true,whiteArchitecture:true,uniqueFacadeSeeds:seedKeys.size,individualWindowTiming:true,allBuildingsEventuallyLit:true,distribution,timingSeconds:LIGHTSHOW,browserVisualReview:'Unavailable: browser connection timed out. Distribution tests do not establish visual identity with the reference.'};
await writeFile(new URL('../qa/lightshow-verification.json',import.meta.url),JSON.stringify(result,null,2));
console.log(JSON.stringify(result));
