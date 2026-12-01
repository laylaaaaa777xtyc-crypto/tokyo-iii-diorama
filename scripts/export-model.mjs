import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Document,NodeIO} from '@gltf-transform/core';
import {createCity,elevationPose} from '../src/city.js';
import {LIGHTSHOW} from '../src/window-lights.js';

const directory=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const model=createCity({optimized:false});
const document=new Document();
document.getRoot().setExtras({title:'TOKYO-III TV diorama',version:'0.6.0',researchDate:'2026-11-28',note:'Art-directed fan scene study; not a surveyed 1:1 city reconstruction. Individual progressive lights and sky are viewer effects.'});
const buffer=document.createBuffer('City_geometry');
const scene=document.createScene('TOKYO_III');
const texture=document.createTexture('Procedural_facade_day').setImage(await readFile(path.join(directory,'public/textures/facade-day.png'))).setMimeType('image/png');
const emissive=document.createTexture('Scattered_window_lights').setImage(await readFile(path.join(directory,'public/textures/facade-emissive.png'))).setMimeType('image/png');
const ribbonDay=document.createTexture('Residential_window_ribbons_day').setImage(await readFile(path.join(directory,'public/textures/facade-ribbon-day.png'))).setMimeType('image/png');
const ribbonEmissive=document.createTexture('Residential_cool_white_light_ribbons').setImage(await readFile(path.join(directory,'public/textures/facade-ribbon-emissive.png'))).setMimeType('image/png');
const materialMap=new Map(),meshMap=new Map(),nodeMap=new Map();
function accessor(name,type,array){return document.createAccessor(name).setType(type).setArray(array).setBuffer(buffer);}
function material(m){
  if(materialMap.has(m.uuid))return materialMap.get(m.uuid);
  const out=document.createMaterial(m.name).setBaseColorFactor([m.color.r,m.color.g,m.color.b,m.opacity]).setMetallicFactor(m.metalness??0).setRoughnessFactor(m.roughness??.8).setDoubleSided(m.side===2);
  if(m.emissive)out.setEmissiveFactor([m.emissive.r,m.emissive.g,m.emissive.b].map(n=>n*(m.emissiveIntensity??1)));
  if(m.transparent)out.setAlphaMode('BLEND');
  if(m.userData.facade){
    const ribbon=m.userData.lightStyle==='ribbon';
    out.setBaseColorTexture(ribbon?ribbonDay:texture);out.getBaseColorTextureInfo().setWrapS(10497).setWrapT(10497);
    out.setEmissiveFactor(ribbon?[.78,.86,1]:[1,.94,.82]).setEmissiveTexture(ribbon?ribbonEmissive:emissive);out.getEmissiveTextureInfo().setWrapS(10497).setWrapT(10497);
  }
  materialMap.set(m.uuid,out);return out;
}
const geometryMap=new WeakMap();
function attributes(g){
  if(geometryMap.has(g))return geometryMap.get(g);
  const data={};
  for(const [key,type,semantic]of [['position','VEC3','POSITION'],['normal','VEC3','NORMAL'],['uv','VEC2','TEXCOORD_0'],['color','VEC3','COLOR_0']]){
    const a=g.getAttribute(key);if(!a)continue;
    data[semantic]=accessor(semantic,type,new Float32Array(a.array));
  }
  geometryMap.set(g,data);return data;
}
function mesh(obj){
  const g=obj.geometry,ms=Array.isArray(obj.material)?obj.material:[obj.material];
  const key=g.uuid+ms.map(m=>m.uuid).join('');if(meshMap.has(key))return meshMap.get(key);
  const out=document.createMesh(obj.name),attr=attributes(g);
  const groups=Array.isArray(obj.material)?g.groups:[{start:0,count:g.index?g.index.count:g.attributes.position.count,materialIndex:0}];
  for(const group of groups){
    if(!group.count)continue;
    const primitive=document.createPrimitive();for(const [name,a]of Object.entries(attr))primitive.setAttribute(name,a);
    const raw=new Uint32Array(group.count);
    for(let i=0;i<group.count;i++)raw[i]=g.index?g.index.getX(group.start+i):group.start+i;
    primitive.setIndices(accessor('Indices','SCALAR',raw));primitive.setMaterial(material(ms[group.materialIndex]||ms[0]));out.addPrimitive(primitive);
  }
  meshMap.set(key,out);return out;
}
function node(object){
  if(!object.visible&&!object.userData.ceilingMirrorRoot)return null;
  const out=document.createNode(object.name||'Object').setTranslation(object.position.toArray()).setRotation(object.quaternion.toArray()).setScale(object.scale.toArray());
  nodeMap.set(object,out);if(Object.keys(object.userData).length)out.setExtras(object.userData);
  if(object.isMesh)out.setMesh(mesh(object));
  for(const child of object.children){const c=node(child);if(c)out.addChild(c);}
  return out;
}
scene.addChild(node(model.root));
const frontRock=nodeMap.get(model.frontShell);
frontRock.setScale([.0001,.0001,.0001]).setExtras({...frontRock.getExtras(),restoreScaleForClosedRock:[1,1,1],note:'Hidden for the default cutaway view. Restore scale to 1 to show the full enclosing rock sector.'});
const animation=document.createAnimation('CITY_RETRACT_AND_RETURN').setExtras({duration:48,description:'0-6s retract and form vertically mirrored ceiling buildings; 6-9s hold; 9-27s return. Window ignition is a viewer shader effect, not part of this TRS animation. Viewer uses surface clipping; GLB uses a scale transition for the hidden source towers.'});
const times=Float32Array.from({length:193},(_,i)=>i/4);
const input=accessor('Animation_time','SCALAR',times);
for(const block of model.movingBlocks){
  const outputs=[],surfaceScales=[],mirrorPositions=[],mirrorScales=[];
  for(const t of times){
    const p=t<6?t/6:t<9?1:t<9+LIGHTSHOW.riseSeconds?1-(t-9)/LIGHTSHOW.riseSeconds:0;
    const pose=elevationPose(block,p);
    outputs.push(0,pose.surfaceY,0);surfaceScales.push(...(pose.surfaceVisible?[1,1,1]:[.0001,.0001,.0001]));
    mirrorPositions.push(0,pose.mirrorY,0);mirrorScales.push(1,pose.mirrorScaleY,1);
  }
  const sampler=document.createAnimationSampler(block.id+'_motion').setInput(input).setOutput(accessor(block.id+'_translation','VEC3',new Float32Array(outputs))).setInterpolation('LINEAR');
  animation.addSampler(sampler);
  const channel=document.createAnimationChannel().setTargetNode(nodeMap.get(block.group)).setTargetPath('translation').setSampler(sampler);animation.addChannel(channel);
  for(const [suffix,target,pathName,values,interpolation]of [
    ['source_visibility',block.group,'scale',surfaceScales,'STEP'],
    ['ceiling_position',block.mirror,'translation',mirrorPositions,'LINEAR'],
    ['ceiling_reflection',block.mirror,'scale',mirrorScales,'LINEAR']
  ]){
    const s=document.createAnimationSampler(block.id+'_'+suffix).setInput(input).setOutput(accessor(block.id+'_'+suffix,'VEC3',new Float32Array(values))).setInterpolation(interpolation);
    animation.addSampler(s);
    animation.addChannel(document.createAnimationChannel().setTargetNode(nodeMap.get(target)).setTargetPath(pathName).setSampler(s));
  }
}
await mkdir(path.join(directory,'public/models'),{recursive:true});
const file=path.join(directory,'public/models/tokyo-iii.glb');await new NodeIO().write(file,document);
await writeFile(path.join(directory,'public/models/building-layout.json'),JSON.stringify({meta:model.meta,buildings:model.buildingRecords,blocks:model.movingBlocks.map(({group,mirror,...rest})=>rest),landmarks:model.landmarks,roofBeacons:model.beaconRecords},null,2));
console.log(JSON.stringify({file,meta:model.meta,exportNodes:document.getRoot().listNodes().length,animationChannels:animation.listChannels().length}));
