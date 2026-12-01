import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GEOFRONT,rockSectionGeometry } from './geofront.js';

export const CITY_Y = 26;
export const RADIUS = 1350;
export const SEED = 19951004;
const TAU = Math.PI * 2;
const clamp = THREE.MathUtils.clamp;
const hash01=text=>{let h=2166136261;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);return(h>>>0)/4294967296;};

export function seeded(seed = SEED) {
  let a = seed >>> 0;
  return () => { a += 0x6D2B79F5; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const noise = (x,z) => Math.sin(x*.0091+Math.cos(z*.008)*2)*Math.cos(z*.011+x*.0018)*.52 + Math.sin(x*.025+z*.019)*.21 + Math.cos(x*.049-z*.034)*.10;
const outline = [[-720,-770],[720,-770],[900,-590],[900,590],[720,770],[-720,770],[-900,590],[-900,-590]];
function inPolygon(x,z,points=outline) {
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++) {
    const a=points[i],b=points[j];
    if(((a[1]>z)!==(b[1]>z)) && x < (b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0]) inside=!inside;
  }
  return inside;
}
function distanceToUrbanEdge(x,z) {
  let best=Infinity;
  for(let i=0;i<outline.length;i++){
    const a=outline[i],b=outline[(i+1)%outline.length],dx=b[0]-a[0],dz=b[1]-a[1];
    const t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz),0,1);
    best=Math.min(best,Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz));
  }
  return best;
}
const lakeTest=(x,z)=>((x+690)/820)**2+((z-900)/475)**2;
export function terrainHeight(x,z) {
  if(inPolygon(x,z))return CITY_Y-1;
  if(lakeTest(x,z)<1)return -1;
  const peaks=[[-1000,-450,310,250],[-570,-1030,390,270],[50,-1160,325,240],[680,-1020,435,290],[1100,-470,290,260],[1140,350,145,220],[-1130,420,175,200]];
  let h=15;
  for(const [a,b,height,s] of peaks) h+=height*Math.exp(-((x-a)**2+(z-b)**2)/(2*s*s));
  const edge=Math.max(Math.abs(x)/920,Math.abs(z)/790);
  h+=noise(x,z)*clamp((edge-.82)*90,0,45);
  const shoreline=clamp((lakeTest(x,z)-1)*5,0,1);
  const d=clamp(distanceToUrbanEdge(x,z)/210,0,1),blend=d*d*(3-2*d);
  const smoothed=(CITY_Y-1)*(1-blend)+Math.max(7,h)*blend;
  return smoothed*shoreline+3*(1-shoreline);
}

function octagon(cx,cz,half=103,cut=27) {
  return [[cx-half+cut,cz-half],[cx+half-cut,cz-half],[cx+half,cz-half+cut],[cx+half,cz+half-cut],[cx+half-cut,cz+half],[cx-half+cut,cz+half],[cx-half,cz+half-cut],[cx-half,cz-half+cut]];
}
function shapeXZ(points,holes=[]) {
  const s=new THREE.Shape(points.map(([x,z])=>new THREE.Vector2(x,-z)));
  for(const h of holes)s.holes.push(new THREE.Path(h.map(([x,z])=>new THREE.Vector2(x,-z))));
  return s;
}
function slabGeometry(points,depth,holes=[]) {
  const g=new THREE.ExtrudeGeometry(shapeXZ(points,holes),{depth,bevelEnabled:false,steps:1,curveSegments:2});
  g.rotateX(-Math.PI/2);return g;
}
function boxGeometry(w,h,d,facade=false,offset=0) {
  const g=new THREE.BoxGeometry(w,h,d);
  if(facade){
    const uv=g.getAttribute('uv');
    for(let face=0;face<6;face++)for(let j=0;j<4;j++) {
      const i=face*4+j;
      if(face===2||face===3)continue;
      uv.setXY(i,uv.getX(i)*(face<2?d:w)/35.2+Math.floor(offset*8)/8,uv.getY(i)*h/30.4+Math.floor(offset*31)%8/8);
    }
  }
  return g;
}
function facadeCylinder(top,bottom,h,segments,name){
  const g=new THREE.CylinderGeometry(top,bottom,h,segments),uv=g.getAttribute('uv');
  const side=g.groups[0],indices=g.index,seen=new Set(),offset=Math.floor(hash01(name)*8)/8;
  for(let k=side.start;k<side.start+side.count;k++){
    const i=indices.getX(k);if(seen.has(i))continue;seen.add(i);
    uv.setXY(i,uv.getX(i)*TAU*(top+bottom)*.5/35.2+offset,uv.getY(i)*h/30.4+offset);
  }
  return g;
}
function chamferGeometry(w,h,d,cut,name){
  const x=w/2,z=d/2;
  const footprint=[[-x+cut,-z],[x-cut,-z],[x,-z+cut],[x,z-cut],[x-cut,z],[-x+cut,z],[-x,z-cut],[-x,-z+cut]];
  const g=slabGeometry(footprint,h),p=g.getAttribute('position'),n=g.getAttribute('normal'),uv=g.getAttribute('uv');
  const offset=Math.floor(hash01(name)*8)/8;
  for(let i=0;i<p.count;i++)if(Math.abs(n.getY(i))<.5){
    const along=p.getX(i)*n.getZ(i)-p.getZ(i)*n.getX(i);
    uv.setXY(i,along/35.2+offset,p.getY(i)/30.4+offset);
  }
  return g;
}
function groupGeometry(g,group) {
  const out=new THREE.BufferGeometry();
  const index=g.index;
  for(const name of ['position','normal','uv','color','aLightSeed']) {
    const a=g.getAttribute(name);if(!a)continue;
    const ar=new Float32Array(group.count*a.itemSize);
    for(let i=0;i<group.count;i++) {
      const from=index?index.getX(group.start+i):group.start+i;
      for(let k=0;k<a.itemSize;k++)ar[i*a.itemSize+k]=a.array[from*a.itemSize+k];
    }
    out.setAttribute(name,new THREE.BufferAttribute(ar,a.itemSize));
  }
  return out;
}

export function createCity({ optimized=true }={}) {
  const random=seeded();
  const root=new THREE.Group();root.name='TOKYO_III_TV_DIORAMA';
  root.userData={version:'0.6.0',basis:'TV 1995 / reference-video diorama',scale:'Art-directed miniature; not a surveyed map',seed:SEED};
  const materials={};
  function mat(name,color,extra={}) {
    const m=new THREE.MeshStandardMaterial({color,roughness:.8,metalness:.05,...extra});m.name=name;materials[name]=m;return m;
  }
  const concrete=mat('Concrete_ivory',0xdddcd2);
  const facade=mat('Facade_warm',0xffffff);facade.userData.facade=true;
  const coolFacade=mat('Facade_cool',0xffffff);coolFacade.userData.facade=true;
  const paleFacade=mat('Facade_light',0xffffff);paleFacade.userData.facade=true;
  const darkFacade=mat('Facade_charcoal',0xffffff);darkFacade.userData.facade=true;
  const brick=mat('Facade_residential',0xffffff);brick.userData.facade=true;
  const buildingRoof=mat('Building_roof_white',0xffffff,{metalness:0});
  const buildingPlinth=mat('Building_plinth_white',0xffffff,{metalness:0});
  const buildingEquipment=mat('Building_equipment_white',0xffffff,{metalness:0});
  for(const m of [facade,coolFacade,paleFacade,darkFacade,brick,buildingRoof,buildingPlinth,buildingEquipment]){m.userData.architecturalWhite=true;m.metalness=0;}
  const roof=mat('Roof',0xb6b9af);
  const roofDark=mat('Roof_dark',0x7d8a88);
  const white=mat('Trim_porcelain',0xffffff,{metalness:0});white.userData.architecturalWhite=true;
  const metal=mat('Metal_machinery',0x69777c,{roughness:.5,metalness:.5});
  const asphalt=mat('Road_asphalt',0x535f64,{roughness:.96});
  const markings=mat('Road_markings',0xd9d9c8);
  const verge=mat('Landscape_verge',0x829971);
  const lawns=mat('Landscape_lawn',0x94aa79);
  const foliage=mat('Tree_crowns',0x527553,{roughness:1});
  const foliage2=mat('Tree_crowns_light',0x6f8c5d,{roughness:1});
  const trunks=mat('Tree_trunks',0x776c51);
  const stone=mat('Terrain_sides',0x606e61);
  const terrainMat=mat('Terrain_vertex_colors',0xffffff,{vertexColors:true,roughness:1});
  const water=mat('Lake_Ashi',0x6b9da9,{roughness:.28,metalness:.28});
  const waterLine=mat('Water_highlights',0x9dbcc0,{roughness:.4});
  const baseMat=mat('Display_graphite',0x263039,{roughness:.48,metalness:.48});
  const cavern=mat('GeoFront_layered_rock',0xffffff,{vertexColors:true,roughness:1,side:THREE.DoubleSide});
  const sectionRock=mat('GeoFront_removable_rock',0xffffff,{vertexColors:true,roughness:1,side:THREE.DoubleSide,transparent:true,opacity:1});
  const edgeMat=mat('Display_brushed_metal',0x849296,{roughness:.4,metalness:.65});
  const black=mat('Well_shadow',0x202b32);
  const geofrontGround=mat('Geofront_floor',0x6e835c,{emissive:0x17231a,emissiveIntensity:.16});
  const underFoliage=mat('Geofront_forest',0x567650,{emissive:0x142319,emissiveIntensity:.2,roughness:1});
  const underFoliageLight=mat('Geofront_forest_light',0x718c5d,{emissive:0x1c2a1a,emissiveIntensity:.2,roughness:1});
  const skylight=mat('GeoFront_light_collection_strips',0xd9dfc9,{emissive:0xbacdb7,emissiveIntensity:.5});
  const lightMat=mat('Cyan_inset_lights',0x91bcb5,{emissive:0x4a8c80,emissiveIntensity:.5,roughness:.5});
  const amber=mat('Warning_amber',0xd6a85f,{emissive:0x5b3300,emissiveIntensity:.25});
  const ramielMat=mat('Ramiel_cobalt',0x184d9e,{metalness:.45,roughness:.23});
  const nervMat=mat('NERV_pyramid',0xffffff,{metalness:0,roughness:.8});nervMat.userData.architecturalWhite=true;
  const alert=mat('Navigation_red',0xa92a1c,{emissive:0xff2614,emissiveIntensity:.35});
  alert.userData.beacon=true;

  let meshSeq=0;const collectors=[];
  const buildingRecords=[],movingBlocks=[],landmarks=[],beaconRecords=[];
  class Builder {
    constructor(name,parent=root) {
      this.group=new THREE.Group();this.group.name=name;parent.add(this.group);this.parts=new Map();this.localMaterials=new Map();collectors.push(this);
    }
    localMaterial(material){
      const liftSurface=/^LIFT_\d+$/.test(this.group.name)||this.group.name.endsWith('_platform');
      if(!material.userData.facade&&!material.userData.beacon&&!liftSurface)return material;
      if(!this.localMaterials.has(material.uuid)){
        const local=material.clone();local.name=`${material.name}__${this.group.name}`;
        local.userData={...material.userData,lightDelay:hash01(this.group.name)*.13,lightPhase:hash01(this.group.name+material.name)*TAU,blockName:this.group.name};
        local.userData.liftSurface=liftSurface;
        if(material.userData.facade)local.userData.lightStyle=this.group.name.startsWith('OLD_TOWN')||hash01(local.name)>.68?'ribbon':'office';
        this.localMaterials.set(material.uuid,local);materials[local.name]=local;
      }
      return this.localMaterials.get(material.uuid);
    }
    add(geo,material,x=0,y=0,z=0,rot=0,name='part',scale=null) {
      material=Array.isArray(material)?material.map(m=>this.localMaterial(m)):this.localMaterial(material);
      const seed=this.buildingSeed??[hash01(name),hash01(name+'_window')];
      const values=new Float32Array(geo.attributes.position.count*2);
      for(let i=0;i<values.length;i+=2){values[i]=seed[0];values[i+1]=seed[1];}
      geo.setAttribute('aLightSeed',new THREE.BufferAttribute(values,2));
      const matrix=new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),rot),scale||new THREE.Vector3(1,1,1));
      if(!optimized){
        const mesh=new THREE.Mesh(geo,material);mesh.name=`${name}_${++meshSeq}`;matrix.decompose(mesh.position,mesh.quaternion,mesh.scale);mesh.castShadow=true;mesh.receiveShadow=true;this.group.add(mesh);return mesh;
      }
      const groups=Array.isArray(material)?geo.groups:[{start:0,count:geo.index?geo.index.count:geo.attributes.position.count,materialIndex:0}];
      for(const group of groups){
        const m=Array.isArray(material)?material[group.materialIndex]:material;
        const chunk=groupGeometry(geo,group);chunk.applyMatrix4(matrix);
        const key=m.uuid+(chunk.hasAttribute('color')?'c':'');
        if(!this.parts.has(key))this.parts.set(key,{material:m,geometries:[]});
        this.parts.get(key).geometries.push(chunk);
      }
      return null;
    }
    box(x,y,z,w,h,d,m=concrete,rot=0,name='box') {
      const fm=m.userData?.facade;
      return this.add(boxGeometry(w,h,d,fm,hash01(name)),fm?[m,m,buildingRoof,buildingRoof,m,m]:m,x,y,z,rot,name);
    }
    cylinder(x,y,z,r1,r2,h,m=concrete,segments=16,name='cylinder'){
      return this.add(m.userData.facade?facadeCylinder(r1,r2,h,segments,name):new THREE.CylinderGeometry(r1,r2,h,segments),m.userData.facade?[m,buildingRoof,buildingRoof]:m,x,y,z,0,name);
    }
    chamfer(x,y,z,w,h,d,m,cut=2,rot=0,name='chamfered_tower'){
      return this.add(chamferGeometry(w,h,d,Math.min(cut,w*.18,d*.18),name),[m.userData.facade?buildingRoof:m,m],x,y,z,rot,name);
    }
    slab(points,y,depth,m=concrete,holes=[],name='slab'){return this.add(slabGeometry(points,depth,holes),m,0,y,0,0,name);}
    finish(){
      if(!optimized)return;
      for(const {material,geometries} of this.parts.values()){
        const merged=mergeGeometries(geometries,false);
        const mesh=new THREE.Mesh(merged,material);mesh.name=`${this.group.name}_${material.name}`;mesh.castShadow=true;mesh.receiveShadow=true;
        this.group.add(mesh);for(const g of geometries)g.dispose();
      }
      this.parts.clear();
    }
  }
  const staticCity=new Builder('CITY_static_infrastructure');
  const trees=new Builder('LANDSCAPE_trees');
  const terrain=new Builder('TERRAIN_Hakone_interpretation');
  const display=new Builder('DISPLAY_thin_exhibition_foot');
  const rockBack=new Builder('GEOFRONT_rear_rock_section');
  const front=new Builder('GEOFRONT_removable_front_rock');
  front.group.userData={role:'Removable geological section for viewing the cavity',defaultOpen:true};
  const armour=new Builder('GEOFRONT_armour_and_equipment_layers');
  const under=new Builder('GEOFRONT_floor_and_NERV');
  const skyDetails=new Builder('CITY_support_and_landmarks');

  const blockRows=[[-2,[-1,0,1]],[-1,[-2,-1,0,1,2]],[0,[-2,-1,0,1,2]],[1,[-1,0,1]],[2,[0,1]]];
  const blocks=[];
  for(const [r,qs]of blockRows)for(const q of qs)blocks.push({q,r,x:q*238,z:r*238,half:101});
  const holes=blocks.map(b=>octagon(b.x,b.z,b.half,25));
  staticCity.slab(outline,CITY_Y-25,25,concrete,holes,'Armored_city_ground');
  for(const b of blocks){
    const well=octagon(b.x,b.z,104,25);
    const wellWall=slabGeometry(well,188,[octagon(b.x,b.z,100,25)]);
    staticCity.add(wellWall,metal,0,CITY_Y-190,0,0,'Elevator_well_sleeve');
    for(const [gx,gz]of [[-97,-45],[-45,97],[97,45],[45,-97]]){
      armour.box(b.x+gx,-86,b.z+gz,2.6,136,2.6,metal,0,'Guide_contained_inside_armour');
    }
    for(const sx of [-1,1])for(const sz of [-1,1]){
      staticCity.box(b.x+sx*81,CITY_Y+1.4,b.z+sz*81,4,2,12,amber,0,'Warning_strip');
    }
  }

  function building(builder,id,x,z,w,d,h,type=0,base=CITY_Y+3,record=true) {
    const previousSeed=builder.buildingSeed;builder.buildingSeed=[hash01(id),hash01(id+'_window')];
    const rot=(random()>.88?Math.PI/2:0);
    const m=[paleFacade,facade,coolFacade,paleFacade,darkFacade][Math.floor(random()*5)];
    const top=base+h;
    builder.box(x,base+2,z,w+5,4,d+5,buildingPlinth,rot,`${id}_plinth`);
    if(type===1 && h>70){
      builder.box(x,base+h*.20,z,w,h*.4,d,m,rot,`${id}_lower`);
      builder.box(x,base+h*.68,z,w*.79,h*.56,d*.86,m,rot,`${id}_shaft`);
      builder.box(x,top-3,z,w*.68,12,d*.75,white,rot,`${id}_crown`);
    }else if(type===2 && h>100){
      builder.box(x,base+10,z,w,20,d,m,rot,`${id}_podium`);
      for(const sign of [-1,1])builder.box(x+sign*w*.27,base+h*.54,z,w*.36,h*.92,d*.77,m,rot,`${id}_twin`);
      builder.box(x,base+h*.76,z,w*.52,7,d*.66,white,rot,`${id}_skybridge`);
    }else if(type===3&&h>60){
      builder.cylinder(x,base+h*.5,z,w*.43,w*.48,h,coolFacade,16,`${id}_round_tower`);
      for(let f=8;f<h;f+=14)builder.cylinder(x,base+f,z,w*.485,w*.485,1.5,white,16,`${id}_belt`);
    }else if(type===4&&h>65){
      builder.chamfer(x,base,z,w,h*.56,d,m,3,rot,`${id}_chamfered_podium`);
      builder.box(x+w*.17,base+h*.75,z,w*.66,h*.5,d*.75,m,rot,`${id}_setback`);
    }else if(type===5&&h>65){
      builder.box(x-w*.18,base+h*.5,z,w*.58,h,d*.82,m,rot,`${id}_slender_shaft`);
      builder.box(x+w*.29,base+h*.33,z,w*.42,h*.66,d,facade,rot,`${id}_lower_wing`);
      builder.box(x,base+6,z,w+3,12,d+3,white,rot,`${id}_plaza_podium`);
    }else if(type===6&&h>70){
      builder.add(facadeCylinder(w*.30,w*.52,h,4,id).rotateY(Math.PI/4),[darkFacade,buildingRoof,buildingRoof],x,base+h*.5,z,rot,`${id}_tapered_shaft`);
      builder.box(x,base+h+1,z,w*.43,3,d*.45,white,rot,`${id}_narrow_crown`);
    }else if(type===7&&h>48){
      builder.box(x,base+h*.20,z,w,h*.40,d,m,rot,`${id}_terrace_lower`);
      builder.box(x-w*.11,base+h*.56,z-d*.08,w*.78,h*.32,d*.82,m,rot,`${id}_terrace_middle`);
      builder.box(x-w*.19,base+h*.86,z-d*.15,w*.57,h*.28,d*.62,m,rot,`${id}_terrace_top`);
    }else{
      if(h>85&&w>20)builder.chamfer(x,base,z,w,h,d,m,2.5,rot,`${id}_chamfered_tower`);
      else builder.box(x,base+h*.5,z,w,h,d,m,rot,`${id}_tower`);
      if(h>85){
        for(const sx of [-1,1])builder.box(x+sx*w*.4,base+h*.5,z+d*.51,1.5,h,1.6,white,rot,`${id}_mullion`);
        builder.box(x,base+h*.54,z,w+1.2,2.2,d+1.2,white,rot,`${id}_belt`);
      }
    }
    // Crowns follow the upper setback rather than overhanging the full ground footprint.
    let rx=x,rz=z,rw=w,rd=d,roofY=top;
    if(type===1&&h>70){rw=w*.68;rd=d*.75;roofY+=3;}
    if(type===4&&h>65){rx+=w*.17;rw=w*.66;rd=d*.75;}
    if(type===5&&h>65){rx-=w*.18;rw=w*.58;rd=d*.82;builder.box(x+w*.29,base+h*.66+1,z,w*.42+1,2,d+1,buildingRoof,rot,`${id}_wing_roof`);}
    if(type===7&&h>48){rx-=w*.19;rz-=d*.15;rw=w*.57;rd=d*.62;}
    if(type===3&&h>60){
      builder.cylinder(x,top+1.5,z,w*.44,w*.44,3,buildingRoof,16,`${id}_round_cornice`);
      builder.cylinder(x,top+4,z,w*.22,w*.25,3,buildingEquipment,12,`${id}_round_plant_room`);roofY+=4;
    }else if(type!==6){
      builder.chamfer(rx,roofY,rz,rw+1.5,2.8,rd+1.5,buildingRoof,1.3,rot,`${id}_fitted_parapet`);
      const acw=Math.min(rw*.45,12),acd=Math.min(rd*.4,11),plantHeight=hash01(id)>.55&&h>75?7:3.5;
      builder.box(rx-rw*.12,roofY+2.8+plantHeight/2,rz,acw,plantHeight,acd,buildingEquipment,rot,`${id}_roof_plant_room`);
      if(h>90)builder.box(rx+rw*.12,roofY+10,rz-rd*.08,1.2,16,1.2,buildingEquipment,0,`${id}_aerial`);
    }
    if(h>96){
      const points=type===3||type===6?[[0,0]]:(rw>32?[[-.35,-.35],[.35,-.35],[-.35,.35],[.35,.35]]:[[-.32,-.32],[.32,.32]]);
      for(const [i,[sx,sz]]of points.entries()){
        const dx=sx*rw,dz=sz*rd,bx=rx+dx*Math.cos(rot)+dz*Math.sin(rot),bz=rz-dx*Math.sin(rot)+dz*Math.cos(rot);
        builder.cylinder(bx,roofY+4.2,bz,.85,.85,1.5,alert,6,`${id}_beacon_${i}`);
        beaconRecords.push({id:`${id}_beacon_${i}`,x:bx,y:roofY+5,z:bz,block:builder.group.name});
      }
    }
    if(record)buildingRecords.push({id,x,z,width:w,depth:d,height:h,type,floors:Math.max(2,Math.round(h/3.8)),base,block:builder.group.name});
    builder.buildingSeed=previousSeed;
    return top;
  }

  const covers=[];
  for(let i=0;i<blocks.length;i++){
    const b=blocks[i],id=`LIFT_${String(i+1).padStart(2,'0')}`;
    const builder=new Builder(id);
    const platform=new Builder(id+'_platform',builder.group);
    platform.slab(octagon(b.x,b.z,99,24),CITY_Y-5,5,roof,[],'Moving_platform');
    let maxHeight=0;
    for(let iz=0;iz<3;iz++)for(let ix=0;ix<3;ix++){
      if(b.q===0&&b.r===-1&&iz===0)continue;
      const x=b.x+(ix-1)*58+(random()-.5)*4,z=b.z+(iz-1)*58+(random()-.5)*4;
      const center=Math.exp(-(b.x*b.x+b.z*b.z)/650000);
      const heights=[28,40,53,68,84,105,131,158,191,224,267];
      const choice=Math.min(10,Math.floor(random()*8+center*2));
      const h=Math.min(280,heights[choice]*(.72+center*.30)*(.88+random()*.2));
      const w=[16,22,29,37,49][Math.floor(random()*5)],d=[18,25,32,43,50][Math.floor(random()*5)];
      building(builder,`${id}_B${iz*3+ix+1}`,x,z,w,d,h,Math.floor(random()*8));
      maxHeight=Math.max(maxHeight,h+22);
    }
    // A distinctive cluster of tall white shafts anchors the skyline.
    if(b.q===0&&b.r===-1){
      for(let j=0;j<3;j++){
        const h=[298,271,226][j];
        building(builder,`CENTRAL_SHAFT_${j+1}`,b.x-62+j*62,b.z-62,[23,32,26][j],[30,40,35][j],h,j===1?1:0);
        maxHeight=Math.max(maxHeight,h+24);
      }
      landmarks.push({id:'central',name:'中央升降楼群',subtitle:'TOKYO-III / CENTRAL BLOCK',description:'以 TV 全景中的核心高楼体量为参考。楼体与底座独立收纳，保留固定道路和外围街区。',position:[b.x,210,b.z],focus:[b.x,90,b.z],radius:230});
    }
    const block={...b,id,group:builder.group,travel:maxHeight+CITY_Y-GEOFRONT.ceilingY+18,maxHeight,index:i};movingBlocks.push(block);
    const cover=new Builder(`${id}_armor_shutter`);
    cover.slab(octagon(b.x,b.z,99,24),CITY_Y-.4,2,roof,[],'Armor_cover');
    cover.group.visible=false;covers.push(cover.group);
  }

  // Old town: a denser, lower, fixed urban fabric surrounding the movable core.
  const districtBuilders=[new Builder('OLD_TOWN_north'),new Builder('OLD_TOWN_east'),new Builder('OLD_TOWN_south'),new Builder('OLD_TOWN_west')];
  for(let r=-4;r<=4;r++)for(let q=-5;q<=5;q++){
    const x=q*153,z=r*164;
    if(!inPolygon(x,z)||blocks.some(b=>Math.abs(x-b.x)<150&&Math.abs(z-b.z)<150)||lakeTest(x,z)<1.04)continue;
    const dist=Math.abs(x)>Math.abs(z)?(x>0?1:3):(z>0?2:0),builder=districtBuilders[dist];
    const cells=3;
    for(let ix=0;ix<cells;ix++)for(let iz=0;iz<cells;iz++){
      const bx=x+(ix-1)*39,bz=z+(iz-1)*41;
      if(!inPolygon(bx,bz)||blocks.some(b=>Math.abs(bx-b.x)<112&&Math.abs(bz-b.z)<112))continue;
      const h=[9,13,20,28,38,52][Math.floor(random()*6)]*(.9+random()*.18);
      building(builder,`TOWN_${q+5}_${r+4}_${ix}_${iz}`,bx,bz,12+Math.floor(random()*5)*4,14+Math.floor(random()*6)*4,h,random()>.7?7:0);
    }
  }

  // Fine road grid and road markings are real geometry, merged for display.
  function roadLine(points,width,builder=staticCity,elevated=false){
    const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    const pos=[],uv=[],idx=[],steps=120;
    for(let i=0;i<=steps;i++){
      const t=i/steps,p=curve.getPoint(t),tangent=curve.getTangent(t),n=new THREE.Vector3(-tangent.z,0,tangent.x).normalize();
      for(const sign of [-1,1]){pos.push(p.x+n.x*width*.5*sign,p.y,p.z+n.z*width*.5*sign);uv.push(sign===-1?0:1,t*20);}
      if(i<steps){const a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2);}
      if(i%5===0){
        const angle=Math.atan2(tangent.x,tangent.z);
        builder.box(p.x,p.y+.15,p.z,1.1,.28,7,markings,angle,'Lane_dash');
      }
      if(elevated&&i%18===0)builder.box(p.x,(p.y+CITY_Y)/2-1,p.z,5,p.y-CITY_Y,5,concrete,0,'Viaduct_pier');
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
    builder.add(g,asphalt,0,0,0,0,'Road');
    for(const sign of [-1,1]){
      const edgePoints=Array.from({length:61},(_,i)=>{const p=curve.getPoint(i/60),t=curve.getTangent(i/60);return p.add(new THREE.Vector3(-t.z,0,t.x).normalize().multiplyScalar((width*.5-1)*sign)).add(new THREE.Vector3(0,.15,0));});
      builder.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edgePoints),60,.45,3,false),markings,0,0,0,0,'Road_edge');
    }
  }
  for(let n=-3;n<=3;n++){
    const p=n*238+119;
    roadLine([[-860,CITY_Y+1,p],[0,CITY_Y+1,p],[860,CITY_Y+1,p]],15);
    roadLine([[p,CITY_Y+1,-730],[p,CITY_Y+1,0],[p,CITY_Y+1,730]],15);
  }
  roadLine([[-1040,terrainHeight(-1040,680)+8,680],[-640,60,630],[-120,57,210],[480,58,-190],[1000,terrainHeight(1000,-560)+12,-560]],26,staticCity,true);
  roadLine([[-920,terrainHeight(-920,-560)+10,-560],[-630,56,-280],[-120,56,210],[380,56,570],[890,terrainHeight(890,730)+8,730]],24,staticCity,true);
  roadLine([[-880,CITY_Y+1,-650],[-350,CITY_Y+1,-730],[500,CITY_Y+1,-730],[860,CITY_Y+1,-400],[860,CITY_Y+1,450],[350,CITY_Y+1,730],[-550,CITY_Y+1,730],[-860,CITY_Y+1,400],[-880,CITY_Y+1,-650]],17);

  function tree(builder,x,z,scale=1,base=null){
    const h=base??terrainHeight(x,z);
    builder.cylinder(x,h+5*scale,z,1.1*scale,1.6*scale,10*scale,trunks,5,'Trunk');
    const crowns=builder===under?[underFoliage,underFoliageLight]:[foliage,foliage2];
    builder.add(new THREE.IcosahedronGeometry(7*scale,0),random()>.4?crowns[0]:crowns[1],x,h+12*scale,z,random()*TAU,'Tree');
  }
  for(let i=0;i<1650;i++){
    const angle=random()*TAU,rad=560+random()*750,x=Math.sin(angle)*rad,z=Math.cos(angle)*rad;
    if(inPolygon(x,z)||lakeTest(x,z)<1.07||Math.hypot(x,z)>1320)continue;
    const h=terrainHeight(x,z);if(h>395)continue;
    tree(trees,x,z,.7+random()*.8);
  }
  for(let i=0;i<200;i++){
    const x=(random()-.5)*1700,z=(random()-.5)*1400;
    if(!inPolygon(x,z)||blocks.some(b=>Math.abs(x-b.x)<115&&Math.abs(z-b.z)<115)||lakeTest(x,z)<1)continue;
    if(Math.abs((x+119)%238)<18||Math.abs((z+119)%238)<18)continue;
    tree(trees,x,z,.65,CITY_Y+1);
  }

  // Two recognizable everyday landmarks in the fixed district.
  const schoolX=645,schoolZ=430;
  skyDetails.box(schoolX,CITY_Y+1,schoolZ,145,2,108,verge,0,'School_campus');
  skyDetails.box(schoolX+14,CITY_Y+1.4,schoolZ+25,105,.5,64,mat('School_sand',0xc1b69a),0,'School_playground');
  building(skyDetails,'SCHOOL_MAIN',schoolX,schoolZ-38,131,25,24,0,CITY_Y+3);
  building(skyDetails,'SCHOOL_WING',schoolX-50,schoolZ,22,65,20,0,CITY_Y+3);
  skyDetails.box(schoolX+13,CITY_Y+2,schoolZ+25,60,.3,37,mat('Court_green',0x6b8e7d),0,'School_court');
  for(const sx of [-1,1])skyDetails.box(schoolX+13+sx*29,CITY_Y+2.4,schoolZ+25,.7,.2,37,markings,0,'Court_line');
  for(const sz of [-1,1])skyDetails.box(schoolX+13,CITY_Y+2.4,schoolZ+25+sz*18.5,60,.2,.7,markings,0,'Court_line');
  landmarks.push({id:'school',name:'第壹中学校',subtitle:'OLD TOWN / SCHOOL',description:'固定生活区的校园体量与操场。首版用于确定全城中的位置层次，建筑细节仍可继续校对。',position:[schoolX,75,schoolZ],focus:[schoolX,40,schoolZ],radius:270});
  const apartmentX=-695,apartmentZ=180;
  for(let floor=0;floor<6;floor++){
    const w=116-floor*9;
    skyDetails.box(apartmentX,CITY_Y+floor*7+3.5,apartmentZ,w,7,39,brick,0,'Misato_apartment_floor');
    skyDetails.box(apartmentX,CITY_Y+floor*7+1,apartmentZ+25,w+4,1,15,white,0,'Misato_balcony');
    skyDetails.box(apartmentX,CITY_Y+floor*7+3.4,apartmentZ+32,w+4,1.3,.7,buildingEquipment,0,'Balcony_rail');
  }
  landmarks.push({id:'misato',name:'美里住宅',subtitle:'OLD TOWN / RESIDENCE',description:'以 TV 日常场景中的住宅尺度作为生活区参照。六层退台阳台为沙盘概括表达，并非完整室内还原。',position:[apartmentX,90,apartmentZ],focus:[apartmentX,45,apartmentZ],radius:220});

  // Lake-side light collection facilities: the prominent slender towers seen in TV reference art.
  const collectorX=-470,collectorZ=925;
  for(let i=0;i<5;i++){
    const x=collectorX+i*74,z=collectorZ-i*17,h=145+(i%3)*24;
    skyDetails.cylinder(x,4,z,31,34,7,concrete,24,'Collector_island');
    skyDetails.cylinder(x,h/2+8,z,6,9,h,white,14,'Light_collector_tower');
    skyDetails.cylinder(x,h+8,z,11,11,5,buildingEquipment,16,'Collector_head');
    for(let k=0;k<5;k++)skyDetails.box(x,h*.42+k*17,z+10,18,1.3,17,white,0,'Collector_fins');
    skyDetails.cylinder(x,h+16,z,1.2,1.2,13,buildingEquipment,7,'Collector_antenna');
  }
  skyDetails.box(-310,7,905,390,6,19,concrete,-.20,'Lakeside_service_causeway');
  landmarks.push({id:'collector',name:'湖畔集光区',subtitle:'LAKE ASHI / LIGHT COLLECTION',description:'湖畔塔群与平台参考 TV 设定书公开预览。连接地表与地下采光的概念，轮廓及比例仍属于首版概括。',position:[-330,215,900],focus:[-330,65,900],radius:410});

  // Terrain is a continuous coloured mesh, with a genuine opening around the urban plate.
  const positions=[],vertexColors=[],uvs=[],indices=[];const rings=108,segments=256;
  const groundLow=new THREE.Color(0x93a77c),groundHigh=new THREE.Color(0x7b916c),rock=new THREE.Color(0xb9b5a0);
  for(let ring=0;ring<=rings;ring++)for(let seg=0;seg<=segments;seg++){
    const angle=seg/segments*TAU,r=ring/rings*(RADIUS-6),x=Math.sin(angle)*r,z=Math.cos(angle)*r,h=terrainHeight(x,z);
    positions.push(x,h,z);uvs.push((x/RADIUS+1)/2,(z/RADIUS+1)/2);
    const col=groundLow.clone().lerp(groundHigh,clamp(h/440,0,1)).lerp(rock,clamp((h-230)/360+noise(x+50,z)*.15,0,.45));
    col.multiplyScalar(.94+noise(x,z)*.10);vertexColors.push(col.r,col.g,col.b);
  }
  for(let ring=0;ring<rings;ring++)for(let seg=0;seg<segments;seg++){
    const angle=(seg+.5)/segments*TAU,r=(ring+.5)/rings*(RADIUS-6),wx=Math.sin(angle)*r,wz=Math.cos(angle)*r;
    if(inPolygon(wx,wz)||lakeTest(wx,wz)<1)continue;
    const a=ring*(segments+1)+seg;indices.push(a,a+segments+1,a+1,a+1,a+segments+1,a+segments+2);
  }
  const terrainGeo=new THREE.BufferGeometry();terrainGeo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));terrainGeo.setAttribute('color',new THREE.Float32BufferAttribute(vertexColors,3));terrainGeo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));terrainGeo.setIndex(indices);terrainGeo.computeVertexNormals();
  terrain.add(terrainGeo,terrainMat);
  // A skirt follows the actual rim height rather than leaving a floating heightfield.
  const skirtPos=[],skirtUV=[],skirtIndex=[];
  for(let i=0;i<=240;i++){
    const a=i/240*TAU,x=Math.sin(a)*(RADIUS-6),z=Math.cos(a)*(RADIUS-6),h=terrainHeight(x,z);
    skirtPos.push(x,h,z,x,-8,z);skirtUV.push(i/240,1,i/240,0);
    if(i<240){const n=i*2;skirtIndex.push(n,n+1,n+2,n+1,n+3,n+2);}
  }
  const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.Float32BufferAttribute(skirtPos,3));sg.setAttribute('uv',new THREE.Float32BufferAttribute(skirtUV,2));sg.setIndex(skirtIndex);sg.computeVertexNormals();terrain.add(sg,stone);
  // Lake is clipped to the circular exhibition footprint.
  const lakePos=[],lakeUV=[],lakeIndex=[];const ln=90;
  for(let iz=0;iz<=ln;iz++)for(let ix=0;ix<=ln;ix++){
    const x=-1350+ix/ln*1800,z=400+iz/ln*950;lakePos.push(x,2.5,z);lakeUV.push(ix/ln,iz/ln);
  }
  for(let iz=0;iz<ln;iz++)for(let ix=0;ix<ln;ix++){
    const x=-1350+(ix+.5)/ln*1800,z=400+(iz+.5)/ln*950;
    if(lakeTest(x,z)>.99||Math.hypot(x,z)>RADIUS-9||inPolygon(x,z))continue;
    const a=iz*(ln+1)+ix;lakeIndex.push(a,a+ln+1,a+1,a+1,a+ln+1,a+ln+2);
  }
  const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.Float32BufferAttribute(lakePos,3));lg.setAttribute('uv',new THREE.Float32BufferAttribute(lakeUV,2));lg.setIndex(lakeIndex);lg.computeVertexNormals();terrain.add(lg,water);
  for(let i=0;i<28;i++){
    const x=-950+random()*650,z=800+random()*370;if(lakeTest(x,z)>.85||Math.hypot(x,z)>1270||inPolygon(x,z))continue;
    skyDetails.box(x,2.8,z,16+random()*45,.12,.5,waterLine,.1,'Lake_ripple');
  }

  // The flat fortified ceiling opens into a much larger, curved underground cavity.
  const circle=(r)=>Array.from({length:160},(_,i)=>[Math.sin(i/160*TAU)*r,Math.cos(i/160*TAU)*r]);
  const collectionHoles=Array.from({length:5},(_,i)=>octagon(collectorX+i*74,collectorZ-i*17,16,5));
  const ceilingHoles=[...holes,...collectionHoles];
  const armourLayers=[[-26,14,concrete],[-58,20,metal],[-94,22,concrete],[-128,20,roofDark],[GEOFRONT.ceilingY,18,concrete]];
  for(const [i,[bottom,depth,material]]of armourLayers.entries()){
    armour.slab(circle(RADIUS-12),bottom,depth,material,ceilingHoles,`Fortification_layer_${i+1}_schematic`);
  }
  armour.group.userData={role:'Representative armour/equipment strata; five displayed bands are not a canonical layer count',ceilingY:GEOFRONT.ceilingY};
  for(let n=-2;n<=2;n++){
    const x=n*238+119;
    armour.box(x,GEOFRONT.ceilingY-.7,0,5,1.4,1450,skylight,0,'Ceiling_light_collection_strip');
  }
  for(const geometry of rockSectionGeometry(GEOFRONT.cutStart+GEOFRONT.cutSweep,TAU-GEOFRONT.cutSweep))rockBack.add(geometry,cavern,0,0,0,0,'Curved_cavity_and_cut_face');
  for(const geometry of rockSectionGeometry(GEOFRONT.cutStart,GEOFRONT.cutSweep))front.add(geometry,sectionRock,0,0,0,0,'Removable_rock_sector');
  const chamberY=GEOFRONT.floorY;
  // Only a thin museum foot remains below the rock; the large volume above it is hollow.
  display.cylinder(0,GEOFRONT.pedestalY,0,1383,1390,20,baseMat,160,'Exhibition_foot_not_city_structure');
  under.cylinder(0,chamberY-32,0,1280,1340,64,stone,160,'Cavity_floor_rock');
  under.cylinder(0,chamberY-1,0,1280,1280,3,geofrontGround,160,'Underground_landscape_floor');
  const undergroundLake=(x,z)=>((x+470)/470)**2+((z-330)/350)**2;
  const lakeShape=Array.from({length:96},(_,i)=>[-470+Math.sin(i/96*TAU)*470,330+Math.cos(i/96*TAU)*350]);
  under.slab(lakeShape,chamberY+1.2,1.5,water,[],'Underground_lake');
  for(let i=0;i<18;i++){
    const x=-850+random()*720,z=150+random()*370;
    if(undergroundLake(x,z)>.78)continue;
    under.box(x,chamberY+3,z,18+random()*35,.1,.5,waterLine,.12,'Underground_lake_ripple');
  }
  // Headquarters stands on the cavern floor, well below the suspended buildings.
  const pyramid=new THREE.ConeGeometry(154,124,4).rotateY(Math.PI/4);
  under.add(pyramid,nervMat,150,chamberY+66,-55,0,'NERV_headquarters_pyramid');
  under.box(150,chamberY+2,-55,310,4,310,roofDark,0,'NERV_HQ_plaza');
  under.box(335,chamberY+63,-85,20,126,23,white,.12,'NERV_control_spire');
  under.box(-16,chamberY+13,-55,145,12,20,concrete,0,'NERV_access_bridge');
  roadLine([[-1150,chamberY+5,670],[-700,chamberY+8,460],[-140,chamberY+7,90],[530,chamberY+7,-290],[1140,chamberY+6,-490]],12,under);
  for(let i=0;i<620;i++){
    const a=random()*TAU,r=Math.sqrt(random())*1230,x=Math.sin(a)*r,z=Math.cos(a)*r;
    if(undergroundLake(x,z)<1.11||(x>-95&&x<410&&z>-240&&z<150))continue;
    tree(under,x,z,.8+random()*.85,chamberY+1);
  }
  landmarks.push({id:'nerv',name:'NERV 本部',subtitle:'GEOFRONT / HEADQUARTERS',description:'位于 GeoFront 空腔底部，周围有森林和地下湖。上方天井收纳地表楼群；更深的 Central Dogma 本版未展开。纵向尺度与岩层剖面为展示调整。',position:[150,chamberY+145,-55],focus:[150,chamberY+65,-55],radius:520,underground:true});
  landmarks.push({id:'ceiling',name:'天井收纳区',subtitle:'GEOFRONT / CEILING CITY',description:'依照本次参考模型，地表楼群收纳后在天井下形成上下反向的镜像轮廓；展开时下方不保留楼群和长导轨。',position:[-420,-210,220],focus:[-200,-340,20],radius:780,underground:true});

  const ramielBuilder=new Builder('RAMIEL_TV_OCTAHEDRON');
  ramielBuilder.add(new THREE.OctahedronGeometry(88,0),ramielMat,120,520,45,.15,'Ramiel');
  ramielBuilder.group.visible=true;
  landmarks.push({id:'ramiel',name:'第五使徒 · 雷米尔',subtitle:'RAMIEL / TV OCTAHEDRON',description:'保留 TV 版简洁的蓝色八面体轮廓，作为独立可隐藏的全景地标。未加入新剧场版的变形演出。',position:[120,620,45],focus:[120,520,45],radius:400});

  // Low-contrast mechanical and defensive details create scale without overwhelming the skyline.
  for(let i=0;i<24;i++){
    const a=i/24*TAU,r=1010+random()*120,x=Math.sin(a)*r,z=Math.cos(a)*r;
    if(lakeTest(x,z)<1.1)continue;
    const y=terrainHeight(x,z);
    skyDetails.cylinder(x,y+3,z,15,19,6,metal,10,'Defense_emplacement');
    skyDetails.box(x,y+9,z,21,10,12,concrete,a,'Defense_housing');
    skyDetails.box(x+Math.sin(a)*13,y+13,z+Math.cos(a)*13,3,3,30,metal,a,'Defense_barrel');
  }

  for(const b of collectors)b.finish();
  // User reference: the ceiling city is a vertical reflection of the same towers.
  // There is no second street platform or permanent hanging apparatus below it.
  for(const block of movingBlocks){
    const bounds=new THREE.Box3().setFromObject(block.group);
    block.hideAt=clamp((bounds.max.y-(CITY_Y-.4)+.8)/block.travel,.1,.95);
    block.mirrorBaseY=CITY_Y+3;
    const mirror=new THREE.Group();mirror.name=block.id+'_CEILING_MIRROR';
    mirror.userData={ceilingMirrorRoot:true,sourceBlock:block.id,mirrorPlaneY:GEOFRONT.ceilingY};
    const mirrorMaterials=new Map();
    for(const child of block.group.children){
      if(!child.isMesh)continue;
      const copy=child.clone();copy.name=child.name+'_mirrored';
      const cloneMaterial=m=>{
        if(!mirrorMaterials.has(m.uuid)){
          const local=m.clone();local.name=m.name+'_CEILING';
          local.userData={...m.userData,liftSurface:false,ceilingMirror:true,sourceBlock:block.id};
          mirrorMaterials.set(m.uuid,local);materials[local.name]=local;
        }
        return mirrorMaterials.get(m.uuid);
      };
      copy.material=Array.isArray(child.material)?child.material.map(cloneMaterial):cloneMaterial(child.material);mirror.add(copy);
    }
    mirror.position.y=GEOFRONT.ceilingY;mirror.scale.y=-.0001;mirror.visible=false;root.add(mirror);block.mirror=mirror;
  }
  root.updateMatrixWorld(true);
  let triangles=0,meshes=0;
  root.traverse(o=>{if(o.isMesh){meshes++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;}});
  const heights=buildingRecords.map(b=>b.height),widths=buildingRecords.map(b=>b.width);
  const meta={version:'0.6.0',seed:SEED,buildings:buildingRecords.length,movingBlocks:movingBlocks.length,triangles:Math.round(triangles),meshes,displayRadius:RADIUS,heightRange:[Math.min(...heights),Math.max(...heights)],widthRange:[Math.min(...widths),Math.max(...widths)],architectureTypes:new Set(buildingRecords.map(b=>b.type)).size,ceilingMode:'Vertical reflection of retractable towers; hidden before retraction',geofront:{...GEOFRONT,displayedArmourBands:armourLayers.length,proportions:'Exaggerated vertical section for simultaneous surface/underground viewing; not 1:1'},sceneScale:'Art-directed diorama; not surveyed geography',reference:'1995 TV production sketches, TV DVD booklet GeoFront description and user-supplied diorama videos'};
  root.userData={...root.userData,...meta};
  return {root,materials,movingBlocks,covers,landmarks,buildingRecords,beaconRecords,meta,frontShell:front.group,backShell:rockBack.group,sectionMaterials:[sectionRock],armour:armour.group,underground:under.group,ramiel:ramielBuilder.group};
}

export function applyElevation(model,progress) {
  progress=clamp(progress,0,1);
  for(const block of model.movingBlocks){
    const pose=elevationPose(block,progress);
    block.group.position.y=pose.surfaceY;block.group.visible=pose.surfaceVisible;
    block.mirror.position.y=pose.mirrorY;block.mirror.scale.set(1,pose.mirrorScaleY,1);block.mirror.visible=pose.mirrorVisible;
    model.covers[block.index].visible=progress>.997;
  }
  model.root.updateMatrixWorld(true);
}

export function elevationPose(block,progress){
  const delay=(block.index%5)*.035,t=clamp((progress-delay)/(1-delay),0,1),s=t*t*(3-2*t);
  const a=clamp((s-block.hideAt)/(1-block.hideAt),0,1),mirror=a*a*(3-2*a);
  return {surfaceY:-block.travel*s,surfaceVisible:s<block.hideAt,mirrorY:GEOFRONT.ceilingY+block.mirrorBaseY*mirror,mirrorScaleY:-Math.max(.0001,mirror),mirrorVisible:mirror>.001,mirrorAmount:mirror};
}
