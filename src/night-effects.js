import * as THREE from 'three';
import {CITY_Y} from './city.js';
import {buildingLightSeed,windowGain} from './window-lights.js';

export function createNightEffects(model){
  const root=new THREE.Group();root.name='NIGHT_window_spill_and_rooftop_halos';
  const blocks=new Map(model.movingBlocks.map(b=>[b.id,b]));
  const offset=name=>blocks.get(name)?.group.position.y??0;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(64,64,10,64,64,64);
  gradient.addColorStop(0,'rgba(255,255,255,.8)');gradient.addColorStop(.38,'rgba(255,255,255,.35)');gradient.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
  const texture=new THREE.CanvasTexture(canvas);
  const spillMaterial=new THREE.MeshBasicMaterial({map:texture,color:0xc3d4ed,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});
  const spill=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),spillMaterial,model.buildingRecords.length);
  spill.name='Soft_window_light_on_pavement';spill.frustumCulled=false;spill.instanceMatrix.setUsage(THREE.DynamicDrawUsage);root.add(spill);
  const matrix=new THREE.Matrix4(),position=new THREE.Vector3(),scale=new THREE.Vector3(),rotation=new THREE.Quaternion();
  const buildingSeeds=model.buildingRecords.map(b=>buildingLightSeed(b.id));
  const records=model.beaconRecords;
  const positions=new Float32Array(records.length*6),phases=new Float32Array(records.length*2),visibility=new Float32Array(records.length*2);
  for(let i=0;i<phases.length;i++)phases[i]=(i%records.length)*2.399963;
  const pointsGeometry=new THREE.BufferGeometry();
  pointsGeometry.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));
  pointsGeometry.setAttribute('phase',new THREE.BufferAttribute(phases,1));
  pointsGeometry.setAttribute('visibility',new THREE.BufferAttribute(visibility,1).setUsage(THREE.DynamicDrawUsage));
  const beaconMaterial=new THREE.ShaderMaterial({
    uniforms:{uStrength:{value:0},uTime:{value:0},uProjectionScale:{value:1200},uPixelRatio:{value:1}},
    vertexShader:`attribute float phase;attribute float visibility;uniform float uProjectionScale;uniform float uPixelRatio;varying float vPhase;varying float vVisibility;
      void main(){vec4 p=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(8.0*uProjectionScale/max(1.0,-p.z),1.8*uPixelRatio,12.0*uPixelRatio);vPhase=phase;vVisibility=visibility;}`,
    fragmentShader:`uniform float uStrength;uniform float uTime;varying float vPhase;varying float vVisibility;
      void main(){float r=length(gl_PointCoord-.5)*2.0;if(r>1.0||vVisibility<.001)discard;
        float halo=pow(1.0-r,2.8),core=1.0-smoothstep(.08,.25,r);
        float pulse=.88+.12*sin(uTime*2.1+vPhase);
        vec3 c=mix(vec3(1.0,.035,.008),vec3(1.0,.26,.10),core);
        gl_FragColor=vec4(c*(.7+core*1.8),(halo*.55+core*.75)*uStrength*pulse*vVisibility);}`,
    transparent:true,depthWrite:false,depthTest:true,blending:THREE.AdditiveBlending,toneMapped:false
  });
  const beacons=new THREE.Points(pointsGeometry,beaconMaterial);beacons.name='Red_rooftop_warning_lights';beacons.frustumCulled=false;root.add(beacons);
  function update({night,lamps,time,camera,height,pixelRatio}){
    root.visible=night>.002;spillMaterial.opacity=.19*night;
    for(let i=0;i<model.buildingRecords.length;i++){
      const b=model.buildingRecords[i];position.set(b.x,b.base-1.8+offset(b.block),b.z);
      scale.set(Math.min(160,b.width+38),1,Math.min(160,b.depth+38));
      let active=0;for(let j=0;j<8;j++)active+=windowGain(buildingSeeds[i],j%4,Math.floor(j/4),lamps)/8;
      scale.multiplyScalar(Math.sqrt(active));
      if(blocks.has(b.block)&&position.y<CITY_Y-.4)scale.set(0,0,0);
      matrix.compose(position,rotation,scale);spill.setMatrixAt(i,matrix);
    }
    spill.instanceMatrix.needsUpdate=true;
    for(let i=0;i<records.length;i++){
      const b=records[i],block=blocks.get(b.block),y=b.y+offset(b.block),j=i+records.length;
      positions.set([b.x,y,b.z],i*3);visibility[i]=(!block||block.group.visible)&&y>=CITY_Y-.4?1:0;
      positions.set([b.x,block?block.mirror.position.y+b.y*block.mirror.scale.y:b.y,b.z],j*3);
      visibility[j]=block?.mirror.visible?Math.min(1,-block.mirror.scale.y*4):0;
    }
    pointsGeometry.attributes.position.needsUpdate=true;
    pointsGeometry.attributes.visibility.needsUpdate=true;
    beaconMaterial.uniforms.uStrength.value=night;
    beaconMaterial.uniforms.uTime.value=time;
    beaconMaterial.uniforms.uPixelRatio.value=pixelRatio;
    beaconMaterial.uniforms.uProjectionScale.value=height*pixelRatio/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov)/2));
  }
  return {root,update};
}
