import * as THREE from 'three';

// Display proportions are deliberately adjusted; this is not a surveyed 1:1 section.
export const GEOFRONT={ceilingY:-156,floorY:-850,pedestalY:-924,cutStart:-Math.PI/4,cutSweep:Math.PI};
export const ROCK_PROFILE=[
  [1362,-8],[1395,-140],[1460,-400],[1440,-720],[1380,-914],
  [1280,-850],[1335,-730],[1350,-540],[1305,-350],[1200,-220],[1040,-160],[980,-140],[980,-20]
];

function colourStrata(geometry){
  const p=geometry.getAttribute('position'),colours=[];
  const palette=[0x887b64,0x6a7068,0x747166,0x555e5f,0x777264,0x505756];
  const colour=new THREE.Color();
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),band=Math.min(palette.length-1,Math.floor(Math.max(0,-y)/165));
    colour.setHex(palette[band]);colour.multiplyScalar(.96+.045*Math.sin(p.getX(i)*.023+p.getZ(i)*.017+y*.06));
    colours.push(colour.r,colour.g,colour.b);
  }
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));return geometry;
}

export function rockSectionGeometry(start,sweep){
  const points=ROCK_PROFILE.map(p=>new THREE.Vector2(...p));points.push(points[0].clone());
  const wall=colourStrata(new THREE.LatheGeometry(points,96,start,sweep));
  const caps=[];
  for(const angle of [start,start+sweep]){
    const cap=new THREE.ShapeGeometry(new THREE.Shape(ROCK_PROFILE.map(p=>new THREE.Vector2(...p))));
    const p=cap.getAttribute('position');
    for(let i=0;i<p.count;i++){const r=p.getX(i),y=p.getY(i);p.setXYZ(i,r*Math.sin(angle),y,r*Math.cos(angle));}
    cap.computeVertexNormals();caps.push(colourStrata(cap));
  }
  return [wall,...caps];
}

export function applyCutaway(model,openness){
  const t=THREE.MathUtils.clamp(openness,0,1);
  model.frontShell.visible=t<.999;
  for(const material of model.sectionMaterials){material.opacity=1-t;material.depthWrite=t<.02;}
  model.root.userData.sectionOpen=t;
}
