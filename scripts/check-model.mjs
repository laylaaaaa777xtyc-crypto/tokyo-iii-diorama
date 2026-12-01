import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {NodeIO} from '@gltf-transform/core';
import * as THREE from 'three';
import {createCity,applyElevation,CITY_Y} from '../src/city.js';
import {riseLighting,windowActivation} from '../src/lighting.js';
import {GEOFRONT,applyCutaway} from '../src/geofront.js';

const model=createCity({optimized:true});
assert.ok(model.meta.buildings>250,'Whole-city building count is too low');
assert.equal(model.movingBlocks.length,model.covers.length);
const towers=model.buildingRecords.filter(b=>b.block.startsWith('LIFT_'));
assert.ok(Math.max(...towers.map(b=>b.height))/Math.min(...towers.map(b=>b.height))>7,'Tower height variation is too small');
assert.ok(new Set(towers.map(b=>b.width)).size>=6,'Tower widths are too uniform');
assert.ok(new Set(towers.map(b=>b.type)).size===8,'Missing varied tower silhouettes');
assert.ok(model.beaconRecords.length>100,'The skyline is missing red rooftop navigation lights');
const starts=model.movingBlocks.map(b=>new THREE.Box3().setFromObject(b.group));
for(const block of model.movingBlocks){
  assert.equal(block.mirror.visible,false,'Ceiling buildings must be absent before retraction');
  assert.equal(block.mirror.children.length,block.group.children.filter(c=>c.isMesh).length,'Mirror should contain only the source towers');
  assert.ok(!block.mirror.children.some(c=>c.name.includes('Moving_platform')),'Ceiling city must not include a mirrored street platform');
}
assert.ok(new THREE.Box3().setFromObject(model.armour).min.y>=GEOFRONT.ceilingY-1.5,'Permanent lift guides are hanging in the initially empty cavity');
for(const block of model.movingBlocks)block.group.traverse(o=>{
  if(!o.isMesh)return;const p=o.geometry.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=Math.abs(p.getX(i)-block.x),z=Math.abs(p.getZ(i)-block.z);
    assert.ok(x<100.01&&z<100.01&&x+z<177.01,`${block.id} intersects the octagonal elevator rim`);
  }
});
applyElevation(model,1);
for(const beacon of model.beaconRecords){
  const block=model.movingBlocks.find(b=>b.id===beacon.block);
  if(block)assert.ok(block.mirror.position.y+beacon.y*block.mirror.scale.y<=GEOFRONT.ceilingY,'A mirrored roof beacon is protruding into the ceiling');
}
for(const [i,block]of model.movingBlocks.entries()){
  assert.equal(block.group.visible,false,'The original upright towers must disappear below the surface');
  assert.equal(block.mirror.visible,true,'Ceiling reflection did not appear');
  assert.equal(block.mirror.scale.y,-1,'Ceiling towers are not vertically reflected');
  const box=new THREE.Box3().setFromObject(block.mirror);
  assert.ok(box.max.y<=GEOFRONT.ceilingY+.001,`${block.id} does not attach to the ceiling`);
  assert.ok(box.min.y>GEOFRONT.floorY+250,`${block.id} leaves too little open space over the cavern floor`);
  assert.ok(model.covers[i].visible,'Armor shutter did not close');
  const originals=block.group.children.filter(c=>c.isMesh);
  for(let m=0;m<originals.length;m++){
    const source=originals[m],copy=block.mirror.children[m],p=source.geometry.attributes.position;
    for(const j of [0,Math.floor(p.count/2),p.count-1]){
      const a=new THREE.Vector3().fromBufferAttribute(p,j).applyMatrix4(source.matrix);
      const mirrored=new THREE.Vector3().fromBufferAttribute(p,j).applyMatrix4(copy.matrixWorld);
      assert.ok(mirrored.distanceTo(new THREE.Vector3(a.x,GEOFRONT.ceilingY-(a.y-block.mirrorBaseY),a.z))<.0001,'Ceiling copy changed horizontal placement or failed the exact vertical reflection');
    }
  }
}
assert.ok(GEOFRONT.ceilingY-GEOFRONT.floorY>650,'Underground cavity is too shallow');
const sectionRay=new THREE.Raycaster(new THREE.Vector3(0,-500,0),new THREE.Vector3(1,0,1).normalize());
assert.equal(sectionRay.intersectObject(model.backShell,true).length,0,'The rear rock blocks the open front of the cavity');
assert.ok(sectionRay.intersectObject(model.frontShell,true).length>0,'The removable front does not close the cavity');
applyCutaway(model,1);assert.equal(model.frontShell.visible,false,'Cutaway did not open');
applyCutaway(model,0);assert.equal(model.frontShell.visible,true,'Cutaway did not close');
assert.ok(model.sectionMaterials.every(m=>m.opacity===1),'Rock section failed to restore its opacity');
applyElevation(model,.52);applyElevation(model,0);
for(const [i,block]of model.movingBlocks.entries()){
  const box=new THREE.Box3().setFromObject(block.group);assert.ok(box.min.distanceTo(starts[i].min)<.00001&&box.max.distanceTo(starts[i].max)<.00001,'Lift reset drift');
  assert.ok(!model.covers[i].visible,'Armor shutter did not reopen');
  assert.equal(block.mirror.visible,false,'Ceiling copy remained after the city was released');
  assert.equal(block.group.visible,true,'Source city did not return');
}
let invalid=0;model.root.traverse(o=>{if(o.isMesh){for(const n of o.geometry.attributes.position.array)if(!Number.isFinite(n))invalid++;}});assert.equal(invalid,0,'Non-finite geometry');
const file=new URL('../public/models/tokyo-iii.glb',import.meta.url);const bytes=await readFile(file);
assert.equal(bytes.readUInt32LE(0),0x46546c67);assert.equal(bytes.readUInt32LE(4),2);assert.equal(bytes.readUInt32LE(8),bytes.byteLength);
const doc=await new NodeIO().read(file.pathname),channels=doc.getRoot().listAnimations()[0].listChannels();assert.equal(channels.length,model.movingBlocks.length*4);
assert.ok(channels.every(c=>c.getSampler()?.getInput()&&c.getSampler()?.getOutput()),'GLB animation channel lost its sampler or keyframe data');
for(const channel of channels.filter(c=>c.getTargetNode().getName().endsWith('_CEILING_MIRROR')&&c.getTargetPath()==='scale')){
  assert.equal(channel.getSampler().getOutput().getArray()[24*3+1],-1,'GLB ceiling pose is not reflected at the fully retracted keyframe');
}
const exportedFront=doc.getRoot().listNodes().find(n=>n.getName()==='GEOFRONT_removable_front_rock');
assert.ok(exportedFront&&exportedFront.getScale().every(n=>n<.001),'Exported model should open with the GeoFront cutaway visible');
assert.ok(doc.getRoot().listMaterials().filter(m=>m.getEmissiveTexture()).length>50,'Export is missing window-light textures');
assert.equal(new Set(doc.getRoot().listMaterials().map(m=>m.getEmissiveTexture()).filter(Boolean)).size,2,'Missing separate office and residential lighting patterns');
assert.equal(windowActivation(riseLighting(1)),0,'Underground lamps should be off');
let previous=-1;
for(let i=0;i<=100;i++){const level=riseLighting(1-i/100);assert.ok(level>=previous,'Light should change continuously during the rise');previous=level;}
assert.ok(windowActivation(riseLighting(0,2))<windowActivation(riseLighting(0,9)),'Windows must continue lighting after arrival');
assert.ok(windowActivation(1,.12)<windowActivation(1,0),'Blocks should not light simultaneously');
console.log(JSON.stringify({passed:true,...model.meta,glbBytes:bytes.byteLength,animationChannels:channels.length,progressiveLighting:true,geofrontClearance:true,cutawayOpenClose:true,initialCeilingEmpty:true,exactVerticalMirror:true}));
