import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { createCity, applyElevation, CITY_Y } from './city.js';
import { GEOFRONT,applyCutaway } from './geofront.js';
import { createNightEffects } from './night-effects.js';
import { riseLighting,smooth,LIGHT_STOPS,DAY_LIGHT } from './lighting.js';
import { LIGHTSHOW,referenceWindowProgress,WINDOW_SCHEDULE_GLSL } from './window-lights.js';

const $=s=>document.querySelector(s);
const loading=$('#loading');
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const urlOptions=new URLSearchParams(location.search);
const requestedTheme=urlOptions.get('lighting');
const initialTheme=['day','sunset','night'].includes(requestedTheme)?requestedTheme:'auto';
const requestedView=urlOptions.get('view'),initialView=['top','underground'].includes(requestedView)?requestedView:'overview';
const riseDemo=urlOptions.get('demo')==='rise';
const initialProgress=riseDemo||urlOptions.get('city')==='stored'?1:0;
const preferenceKey='tokyo3.viewerPreferences';
let preferences={};try{preferences=JSON.parse(localStorage.getItem(preferenceKey))??{};}catch{}
const initialSpeed=typeof preferences.rotationSpeed==='number'&&Number.isFinite(preferences.rotationSpeed)?THREE.MathUtils.clamp(preferences.rotationSpeed,0,3):1;
const state={progress:initialProgress,target:initialProgress,paused:false,moving:false,cutaway:true,view:initialView,theme:initialTheme,auto:false,velocity:0,rotationSpeed:initialSpeed,sidebarHidden:preferences.sidebarHidden===true};
function savePreferences(){try{localStorage.setItem(preferenceKey,JSON.stringify({sidebarHidden:state.sidebarHidden,rotationSpeed:state.rotationSpeed}));}catch{}}
function setSidebarHidden(hidden){
  state.sidebarHidden=hidden;document.body.classList.toggle('sidebar-hidden',hidden);
  for(const id of ['scene-brand','scene-heading','city-controls','interaction-hint'])document.getElementById(id).inert=hidden;
  const button=$('#sidebar-toggle'),label=hidden?'展开左侧信息':'收起左侧信息';
  button.title=label;button.setAttribute('aria-label',label);button.setAttribute('aria-expanded',String(!hidden));
  if(hidden){$('.control-panel').classList.remove('mobile-open');$('#controls-toggle').setAttribute('aria-expanded','false');}
  else if(matchMedia('(max-width: 700px)').matches){$('.control-panel').classList.add('mobile-open');$('#controls-toggle').setAttribute('aria-expanded','true');}
  savePreferences();
}
document.body.classList.toggle('sidebar-hidden',state.sidebarHidden);
$('#sidebar-toggle').onclick=()=>setSidebarHidden(!state.sidebarHidden);
let toastTimer;
function toast(t){$('#toast').textContent=t;$('#toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),2600);}

try{
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setSize(innerWidth,innerHeight);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  renderer.localClippingEnabled=true;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.22;
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  $('#viewport').appendChild(renderer.domElement);
  renderer.domElement.setAttribute('aria-label','第三新东京市三维全景');
  const scene=new THREE.Scene();scene.background=new THREE.Color(0xe6ecee);scene.fog=new THREE.FogExp2(0xe6ecee,.000065);
  const camera=new THREE.PerspectiveCamera(34,innerWidth/innerHeight,8,40000);
  const controls=new OrbitControls(camera,renderer.domElement);
  controls.enableDamping=true;controls.dampingFactor=.065;controls.minDistance=180;controls.maxDistance=14500;
  controls.maxPolarAngle=Math.PI*.49;controls.minPolarAngle=.025;controls.screenSpacePanning=true;
  const baseRotationSpeed=1.4;
  controls.autoRotateSpeed=baseRotationSpeed*state.rotationSpeed;controls.target.set(0,-35,0);
  const viewPresets={
    overview:{position:[3400,2300,3900],target:[0,-210,0]},
    top:{position:[65,3900,180],target:[0,0,0]},
    underground:{position:[2350,160,3000],target:[0,-465,0]}
  };
  const light=new THREE.DirectionalLight(0xfff8e7,3.5);light.position.set(-1400,2200,850);light.castShadow=true;
  light.shadow.mapSize.set(4096,4096);Object.assign(light.shadow.camera,{near:100,far:6500,left:-1900,right:1900,top:1900,bottom:-1900});
  light.shadow.bias=-.00012;light.shadow.normalBias=1.5;light.shadow.radius=2;scene.add(light);
  const hemi=new THREE.HemisphereLight(0xdbecf1,0xa4b0a0,2.1);scene.add(hemi);
  const fill=new THREE.DirectionalLight(0xc9e3e9,1.05);fill.position.set(1500,800,-1300);scene.add(fill);
  const underFill=new THREE.DirectionalLight(0xc4d6ce,.55);underFill.position.set(0,-280,2300);underFill.target.position.set(0,-760,0);scene.add(underFill,underFill.target);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(40000,40000),new THREE.MeshStandardMaterial({color:0xdce5e7,roughness:1}));floor.rotation.x=-Math.PI/2;floor.position.y=GEOFRONT.pedestalY-11;floor.receiveShadow=true;scene.add(floor);
  const composer=new EffectComposer(renderer);composer.renderTarget1.samples=4;composer.renderTarget2.samples=4;composer.addPass(new RenderPass(scene,camera));
  const ao=new GTAOPass(scene,camera,innerWidth,innerHeight,undefined,{radius:32,thickness:8,distanceExponent:1.1,scale:1,samples:8});
  ao.enabled=innerWidth>700;composer.addPass(ao);
  const bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.35,.38,.95);bloom.enabled=innerWidth>700;composer.addPass(bloom);composer.addPass(new OutputPass());
  const fxaa=new ShaderPass(FXAAShader);composer.addPass(fxaa);
  function resizeAA(){const ratio=renderer.getPixelRatio();fxaa.material.uniforms.resolution.value.set(1/(innerWidth*ratio),1/(innerHeight*ratio));}
  resizeAA();

  // Let the loading screen paint before the geometry assembly runs.
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const model=createCity({optimized:true});scene.add(model.root);
  const nightEffects=createNightEffects(model);scene.add(nightEffects.root);
  const loader=new THREE.TextureLoader();
  const [dayTexture,windowTexture,ribbonDay,ribbonWindows]=await Promise.all([
    loader.loadAsync('/textures/facade-day.png'),loader.loadAsync('/textures/facade-emissive.png'),
    loader.loadAsync('/textures/facade-ribbon-day.png'),loader.loadAsync('/textures/facade-ribbon-emissive.png')]);
  for(const t of [dayTexture,windowTexture,ribbonDay,ribbonWindows]){t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),8);}
  const windowMaterials=[],beacons=[];
  const surfaceClip=new THREE.Plane(new THREE.Vector3(0,1,0),-(CITY_Y-.4));
  for(const m of Object.values(model.materials)){
    if(m.userData.liftSurface){m.clippingPlanes=[surfaceClip];m.clipShadows=true;m.needsUpdate=true;}
    if(m.userData.facade){
      const residential=m.userData.lightStyle==='ribbon';
      m.map=residential?ribbonDay:dayTexture;m.emissiveMap=residential?ribbonWindows:windowTexture;m.emissive.setHex(residential?0xe5edff:0xfff5e6);m.emissiveIntensity=0;
      const activation={value:0},windowTime={value:0};
      m.onBeforeCompile=shader=>{
        shader.uniforms.uWindowProgress=activation;shader.uniforms.uWindowTime=windowTime;
        shader.vertexShader='attribute vec2 aLightSeed;\nvarying vec2 vWindowSeed;\n'+shader.vertexShader;
        shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvWindowSeed=aLightSeed;');
        shader.fragmentShader=WINDOW_SCHEDULE_GLSL+shader.fragmentShader;
        shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
          #ifdef USE_EMISSIVEMAP
            totalEmissiveRadiance *= scheduledWindowGlow(vEmissiveMapUv,texture2D(emissiveMap,vEmissiveMapUv).rgb);
          #endif`);
      };
      m.customProgramCacheKey=()=> 'tokyo-iii-individual-window-ignition-v6';m.needsUpdate=true;windowMaterials.push({m,activation,windowTime});
    }
    if(m.userData.beacon)beacons.push(m);
  }
  $('#building-count').textContent=String(model.meta.buildings)+' 栋';$('#block-count').textContent=String(model.meta.movingBlocks)+' 组';

  let cameraTween=null,nowSeconds=0,userInteracting=false,resumeAt=0;
  let sectionOpenness=1,sectionTarget=1;
  let settledSeconds=0,lightingPhase=initialProgress?0:.64,dayMix=0,lastLightStatus='';
  let lightAge=initialTheme==='night'?LIGHTSHOW.riseSeconds:(1-initialProgress)*LIGHTSHOW.riseSeconds,lampLevel=0,closingLightStart=0;
  let demoHold=riseDemo?LIGHTSHOW.openingHold:0;
  const colorA=new THREE.Color(),colorB=new THREE.Color();
  function clearViewButtons(){document.querySelectorAll('[data-view]').forEach(b=>{b.classList.remove('active');b.setAttribute('aria-pressed','false');});}
  function goTo(position,target,duration=1.65){
    setAutoRotate(false);
    cameraTween={fromP:camera.position.clone(),toP:new THREE.Vector3(...position),fromT:controls.target.clone(),toT:new THREE.Vector3(...target),start:nowSeconds,duration:reducedMotion?0:duration};
  }
  function view(name,instant=false){
    state.view=name;if(name==='underground')setSection(true,instant);
    clearViewButtons();const b=document.querySelector(`[data-view="${name}"]`);b?.classList.add('active');b?.setAttribute('aria-pressed','true');
    const preset=viewPresets[name];let position=[...preset.position];
    const aspect=innerWidth/innerHeight,fitFactor=Math.max(1,1.2/aspect);
    position=position.map((v,i)=>preset.target[i]+(v-preset.target[i])*fitFactor);
    goTo(position,preset.target,instant?0:1.65);
    if(instant){camera.position.fromArray(position);controls.target.fromArray(preset.target);controls.update();cameraTween=null;}
    if(name==='underground'&&state.progress<.1)toast('点击“收起城市”，观察天井悬挂楼群');
  }
  function setSection(open,instant=false){
    state.cutaway=open;sectionTarget=open?1:0;$('#section-toggle').checked=open;
    $('#section-description').textContent=open?'剖面打开 · 天井与空腔可见':'岩层合上 · 外部地层';
    if(instant){sectionOpenness=sectionTarget;applyCutaway(model,sectionOpenness);}
  }
  function setProgress(value){state.progress=THREE.MathUtils.clamp(value,0,1);applyElevation(model,state.progress);updateLiftUI();}
  function setTarget(value){
    demoHold=0;state.target=THREE.MathUtils.clamp(value,0,1);
    if(state.target<state.progress){lightAge=(1-state.progress)*LIGHTSHOW.riseSeconds;settledSeconds=0;theme('auto');}
    else closingLightStart=lampLevel;
    state.velocity=0;state.moving=Math.abs(state.target-state.progress)>.001;state.paused=false;updateLiftUI();
  }
  function replayLightshow(){
    state.moving=false;state.paused=false;state.target=1;state.velocity=0;settledSeconds=0;lightAge=0;lampLevel=0;lightingPhase=0;dayMix=0;
    setProgress(1);theme('auto');demoHold=LIGHTSHOW.openingHold;
  }
  function updateLiftUI(){
    const value=state.progress*100;$('#elevation').value=String(value);$('#elevation').style.setProperty('--progress',`${value}%`);
    $('#progress-value').textContent=Math.round(value)+'%';
    $('#city-status').textContent=state.moving?(state.paused?'升降已暂停':(state.target>state.progress?'楼群收纳中':'楼群展开中')):(state.progress>.995?'城市已收纳':state.progress<.005?'城市展开':'楼群停驻');
    $('#status-dot').classList.toggle('moving',state.moving&&!state.paused);
    $('#lift-toggle span').textContent=(state.moving?state.target>.5:state.progress>.5)?'放出城市':'收起城市';
    $('#quick-lift span').textContent=$('#lift-toggle span').textContent;$('#quick-progress').textContent=Math.round(value)+'%';
    $('#pause').setAttribute('aria-pressed',String(state.paused));
    $('#pause').innerHTML=state.paused?'<svg viewBox="0 0 24 24"><path d="m9 5 9 7-9 7Z"/></svg>':'<svg viewBox="0 0 24 24"><path d="M9 6v12M15 6v12"/></svg>';
  }
  function theme(name){
    if(name==='night'&&state.theme!=='night')lightAge=LIGHTSHOW.riseSeconds;
    state.theme=name;
    document.querySelectorAll('[data-theme]').forEach(b=>{const selected=b.dataset.theme===name;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected));});
  }
  function updateLighting(dt){
    if(!state.paused&&!demoHold&&(!state.moving||state.target<state.progress)&&(state.progress<.999||state.theme==='night'))lightAge+=dt;
    if(state.progress<.001&&!state.moving)settledSeconds+=dt;else settledSeconds=0;
    const goal=state.theme==='auto'?riseLighting(state.progress,settledSeconds):state.theme==='night'?1:state.theme==='sunset'?.30:0;
    lightingPhase=THREE.MathUtils.damp(lightingPhase,goal,2.2,dt);
    dayMix=THREE.MathUtils.damp(dayMix,state.theme==='day'?1:0,3,dt);
    const [a,b]=lightingPhase<LIGHT_STOPS[1].at?LIGHT_STOPS.slice(0,2):LIGHT_STOPS.slice(1);
    const blend=smooth(a.at,b.at,lightingPhase);
    function color(target,key){target.copy(colorA.setHex(a[key]).lerp(colorB.setHex(b[key]),blend));target.lerp(colorA.setHex(DAY_LIGHT[key]),dayMix);}
    function scalar(key){return THREE.MathUtils.lerp(THREE.MathUtils.lerp(a[key],b[key],blend),DAY_LIGHT[key],dayMix);}
    color(scene.background,'bg');scene.fog.color.copy(scene.background);color(light.color,'sun');color(floor.material.color,'floor');
    light.intensity=scalar('intensity');hemi.intensity=scalar('hemi');fill.intensity=scalar('fill');renderer.toneMappingExposure=scalar('exposure');
    const blueHour=smooth(.35,.94,lightingPhase)*(1-dayMix);
    hemi.color.setHex(0xdbecf1).lerp(colorA.setHex(0x9eafcf),blueHour);
    hemi.groundColor.setHex(0xa4b0a0).lerp(colorA.setHex(0x171f36),blueHour);
    fill.color.setHex(0xc9e3e9).lerp(colorA.setHex(0x8c9fc6),blueHour);
    underFill.intensity=THREE.MathUtils.lerp(.55,.20,blueHour);
    model.materials.GeoFront_light_collection_strips.emissiveIntensity=THREE.MathUtils.lerp(.6,.12,blueHour);
    for(let i=0;i<3;i++)light.position.setComponent(i,THREE.MathUtils.lerp(THREE.MathUtils.lerp(a.pos[i],b.pos[i],blend),DAY_LIGHT.pos[i],dayMix));
    const closing=state.moving&&state.target>state.progress;
    const lampGoal=state.theme==='day'||state.theme==='sunset'||(state.theme==='auto'&&state.progress>=.999)?0:closing&&state.theme==='auto'?closingLightStart*Math.pow(1-state.progress,.8):referenceWindowProgress(lightAge);
    lampLevel=THREE.MathUtils.damp(lampLevel,lampGoal,6,dt);
    const lamps=lampLevel;
    for(const {m,activation,windowTime}of windowMaterials){
      activation.value=lamps;windowTime.value=nowSeconds;
      m.emissiveIntensity=(m.userData.lightStyle==='ribbon'?2.5:3.15)*smooth(.48,.90,lightingPhase)*(1-dayMix);
    }
    for(const m of beacons)m.emissiveIntensity=(.06+3.6*smooth(.58,.9,lightingPhase))*(1-dayMix);
    model.materials.Cyan_inset_lights.emissiveIntensity=.15+.30*lamps;
    bloom.strength=smooth(.001,.03,lamps)*THREE.MathUtils.lerp(.60,.35,smooth(.18,.8,lamps));
    nightEffects.update({night:blueHour,lamps,time:nowSeconds,camera,height:innerHeight,pixelRatio:renderer.getPixelRatio()});
    document.body.classList.toggle('night',lightingPhase>.69&&dayMix<.5);
    const lightStage=lamps<.003?(state.progress>.99?'等待城市升起':'楼群升起 · 暮色过渡'):lamps<.18?'零星亮点 · 窗灯初亮':lamps<.98?'光点扩散 · 逐窗渐亮':'全城亮灯 · 夜景就绪';
    const text=state.theme==='auto'||state.theme==='night'?lightStage:({day:'日景 · 白色建筑',sunset:'夕照 · 暖色光线'}[state.theme]);
    if(text!==lastLightStatus){$('#lighting-status').textContent=text;lastLightStatus=text;}
  }
  function setAutoRotate(enabled){
    state.auto=enabled&&state.rotationSpeed>0;controls.autoRotate=state.auto;
    $('#orbit').classList.toggle('active',state.auto);$('#orbit').setAttribute('aria-pressed',String(state.auto));$('#orbit').title=state.auto?'暂停自动旋转':'开启自动旋转';
  }
  function setRotationSpeed(value,activate=true){
    state.rotationSpeed=THREE.MathUtils.clamp(Number.isFinite(value)?value:1,0,3);
    controls.autoRotateSpeed=baseRotationSpeed*state.rotationSpeed;
    const label=state.rotationSpeed.toFixed(2).replace(/0$/,'')+'×',slider=$('#rotation-speed');
    slider.value=String(state.rotationSpeed);slider.style.setProperty('--progress',`${state.rotationSpeed/3*100}%`);
    slider.setAttribute('aria-valuetext',state.rotationSpeed===0?'暂停':label);
    $('#rotation-rate').textContent=label;$('#rotation-speed-value').textContent=label;
    $('#rotation-period').textContent=state.rotationSpeed===0?'停止自动旋转':`约 ${Math.round(60/controls.autoRotateSpeed)} 秒一圈`;
    if(activate){cameraTween=null;resumeAt=nowSeconds;setAutoRotate(state.rotationSpeed>0);}
    savePreferences();
  }
  function orbit(){if(state.rotationSpeed===0)setRotationSpeed(1,false);cameraTween=null;resumeAt=nowSeconds;setAutoRotate(!state.auto);}
  function setSpeedSettings(open){$('#rotation-settings').hidden=!open;$('#speed-toggle').setAttribute('aria-expanded',String(open));}
  function focusLandmark(mark){
    state.view='custom';
    if(mark.underground)setSection(true);
    const focus=mark.focus;const size=mark.radius;
    goTo([focus[0]+size*1.9,focus[1]+size*1.1,focus[2]+size*2.1],focus,1.5);clearViewButtons();
  }
  function updateCompass(){
    $('#compass-needle').style.transform=`rotate(${-controls.getAzimuthalAngle()*180/Math.PI}deg)`;
  }

  $('#lift-toggle').onclick=()=>setTarget((state.moving?state.target:state.progress)>.5?0:1);
  $('#quick-lift').onclick=()=>$('#lift-toggle').click();
  $('#replay-lightshow').onclick=replayLightshow;
  $('#elevation').addEventListener('input',e=>{demoHold=0;state.moving=false;state.paused=false;state.velocity=0;state.target=Number(e.target.value)/100;lightAge=(1-state.target)*LIGHTSHOW.riseSeconds;setProgress(state.target);});
  $('#pause').onclick=()=>{if(!state.moving){toast('先收纳、展开或拖动进度条');return;}state.paused=!state.paused;updateLiftUI();};
  document.querySelectorAll('[data-theme]').forEach(b=>b.onclick=()=>theme(b.dataset.theme));
  document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>view(b.dataset.view));
  $('#orbit').onclick=orbit;
  $('#rotation-speed').addEventListener('input',e=>setRotationSpeed(Number(e.target.value)));
  $('#speed-toggle').onclick=()=>setSpeedSettings($('#rotation-settings').hidden);
  document.addEventListener('click',e=>{if(!$('.orbit-controls').contains(e.target))setSpeedSettings(false);});
  $('#controls-toggle').onclick=()=>{if(state.sidebarHidden){setSidebarHidden(false);return;}const open=$('.control-panel').classList.toggle('mobile-open');$('#controls-toggle').setAttribute('aria-expanded',String(open));};
  $('#ramiel-toggle').onchange=e=>model.ramiel.visible=e.target.checked;
  $('#section-toggle').onchange=e=>setSection(e.target.checked);
  $('#reset').onclick=()=>{demoHold=0;state.moving=false;state.paused=false;state.target=0;state.velocity=0;settledSeconds=0;lightAge=LIGHTSHOW.riseSeconds;lampLevel=0;setProgress(0);setSection(true);view('overview');theme('auto');setAutoRotate(true);model.ramiel.visible=true;$('#ramiel-toggle').checked=true;toast('已恢复全景、地下剖面与联动光照');};
  $('#fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{toast('当前窗口不支持全屏');}};
  $('#about-toggle').onclick=()=>$('#about-dialog').showModal();$('#about-close').onclick=()=>$('#about-dialog').close();
  $('#about-dialog').addEventListener('click',e=>{if(e.target===$('#about-dialog'))$('#about-dialog').close();});
  controls.addEventListener('start',()=>{cameraTween=null;userInteracting=true;controls.autoRotate=false;clearViewButtons();});
  controls.addEventListener('end',()=>{userInteracting=false;resumeAt=nowSeconds+1.5;});
  let pointerStart=null;
  renderer.domElement.addEventListener('pointerdown',e=>{pointerStart=[e.clientX,e.clientY];});
  renderer.domElement.addEventListener('pointerup',e=>{
    if(!pointerStart||Math.hypot(e.clientX-pointerStart[0],e.clientY-pointerStart[1])>5)return;
    const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),camera);
    let best=null,distance=Infinity;
    for(const mark of model.landmarks){
      if(mark.underground&&!state.cutaway)continue;if(mark.id==='ramiel'&&!model.ramiel.visible)continue;
      const p=mark.focus,w=mark.id==='collector'?190:mark.id==='school'?95:mark.id==='central'?115:mark.id==='ramiel'?80:90;
      const y=mark.id==='central'?p[1]+model.movingBlocks.find(b=>b.q===0&&b.r===-1).group.position.y:p[1];
      const box=new THREE.Box3(new THREE.Vector3(p[0]-w,y-w*.6,p[2]-w),new THREE.Vector3(p[0]+w,y+w,p[2]+w));
      const hit=ray.ray.intersectBox(box,new THREE.Vector3());if(hit&&camera.position.distanceTo(hit)<distance){best=mark;distance=camera.position.distanceTo(hit);}
    }
    if(best)focusLandmark(best);
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!$('#rotation-settings').hidden){const focused=$('#rotation-settings').contains(document.activeElement);setSpeedSettings(false);if(focused)$('#speed-toggle').focus();}
    if(e.target.matches('input,textarea,select')||$('#about-dialog').open)return;
    if(e.code==='Space'){e.preventDefault();$('#pause').click();}
    if(e.key==='1')view('overview');if(e.key==='2')view('top');if(e.key==='3')view('underground');
    if(e.key.toLowerCase()==='a')orbit();if(e.key.toLowerCase()==='r')$('#reset').click();
  });
  window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);composer.setSize(innerWidth,innerHeight);resizeAA();ao.enabled=innerWidth>700;bloom.enabled=innerWidth>700;if(viewPresets[state.view]){const wasAuto=state.auto;view(state.view,true);setAutoRotate(wasAuto);}});
  let lastFrame=performance.now();
  setSection(true,true);view(initialView,true);applyElevation(model,initialProgress);theme(initialTheme);updateLiftUI();updateLighting(0);setRotationSpeed(state.rotationSpeed,false);if(state.sidebarHidden)setSidebarHidden(true);if(initialView==='overview')setAutoRotate(true);
  // This hook supports repeatable, local QA and geometry inspection.
  window.__TOKYO3__={meta:model.meta,ready:true,getState:()=>({...state,lightAge,lampLevel,camera:camera.position.toArray(),drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles}),setProgress,view,theme,model,renderer,scene,camera};
  function animate(){
    const current=performance.now(),dt=Math.max(0,Math.min((current-lastFrame)/1000,.25));lastFrame=current;nowSeconds+=dt;
    if(demoHold>0){demoHold=Math.max(0,demoHold-dt);if(!demoHold)setTarget(0);}
    if(state.moving&&!state.paused){
      const direction=Math.sign(state.target-state.progress),duration=direction<0?LIGHTSHOW.riseSeconds:6;state.velocity=THREE.MathUtils.damp(state.velocity,direction/duration,9,dt);const next=state.progress+state.velocity*dt;
      if(direction*(state.target-next)<=0){state.progress=state.target;state.moving=false;state.velocity=0;}else state.progress=THREE.MathUtils.clamp(next,0,1);
      applyElevation(model,state.progress);updateLiftUI();
    }
    updateLighting(dt);
    if(Math.abs(sectionOpenness-sectionTarget)>.001){sectionOpenness=THREE.MathUtils.damp(sectionOpenness,sectionTarget,7,dt);if(Math.abs(sectionOpenness-sectionTarget)<.001)sectionOpenness=sectionTarget;applyCutaway(model,sectionOpenness);}
    if(cameraTween){
      const t=cameraTween.duration===0?1:THREE.MathUtils.clamp((nowSeconds-cameraTween.start)/cameraTween.duration,0,1),s=t*t*(3-2*t);
      camera.position.lerpVectors(cameraTween.fromP,cameraTween.toP,s);controls.target.lerpVectors(cameraTween.fromT,cameraTween.toT,s);if(t>=1)cameraTween=null;
    }
    scene.fog.density=.000065*Math.min(1,5000/camera.position.distanceTo(controls.target));
    controls.autoRotate=state.auto&&!userInteracting&&nowSeconds>=resumeAt&&!cameraTween;
    controls.update(dt);updateCompass();composer.render();
  }
  renderer.setAnimationLoop(animate);
  renderer.render(scene,camera);loading.classList.add('hidden');setTimeout(()=>loading.remove(),800);
}catch(error){
  console.error(error);$('#loading-state').textContent='模型未能启动：'+error.message;loading.querySelector('.loading-line').style.display='none';
  const b=document.createElement('button');b.textContent='重新加载';b.className='primary-button';b.style.cssText='flex:none;padding:0 24px;margin-top:15px';b.onclick=()=>location.reload();loading.appendChild(b);
}
