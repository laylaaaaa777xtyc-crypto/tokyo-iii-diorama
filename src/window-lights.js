import {smooth} from './lighting.js';

// Relative to the start of the rise, reconstructed from the supplied 46-second clip.
export const LIGHTSHOW={riseSeconds:18,firstLights:17.5,sparseEnd:24,fullyLit:38,openingHold:4};
export function referenceWindowProgress(seconds){
  if(seconds<LIGHTSHOW.sparseEnd)return .18*smooth(LIGHTSHOW.firstLights,LIGHTSHOW.sparseEnd,seconds);
  return .18+.82*smooth(LIGHTSHOW.sparseEnd,LIGHTSHOW.fullyLit,seconds);
}

const fract=x=>x-Math.floor(x);
export function windowHash(x,y,z){
  let a=fract(x*.1031),b=fract(y*.1031),c=fract(z*.1031);
  const d=a*(b+33.33)+b*(c+33.33)+c*(a+33.33);a+=d;b+=d;c+=d;
  return fract((a+b)*c);
}
export function windowOnset(seed,x,y){
  const delay=windowHash(seed[0]*17+1,seed[1]*19+2,7)*.52;
  const rank=windowHash(x+seed[0]*157,y+seed[1]*263,31.7);
  return .004+delay+rank*(.94-delay);
}
export function windowGain(seed,x,y,progress){return smooth(windowOnset(seed,x,y),windowOnset(seed,x,y)+.045,progress);}
export function buildingLightSeed(id){
  const hash=text=>{let h=2166136261;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);return Math.fround((h>>>0)/4294967296);};
  return [hash(id),hash(id+'_window')];
}

export const WINDOW_SCHEDULE_GLSL=`
uniform float uWindowProgress;
uniform float uWindowTime;
varying vec2 vWindowSeed;
float windowHash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float windowOnset(vec2 cell,vec2 seed){
  float delay=windowHash(vec3(seed*vec2(17.0,19.0)+vec2(1.0,2.0),7.0))*.52;
  float rank=windowHash(vec3(cell+seed*vec2(157.0,263.0),31.7));
  return .004+delay+rank*(.94-delay);
}
vec3 scheduledWindowGlow(vec2 uv,vec3 mask){
  vec2 grid=uv*8.0,cell=floor(grid);
  float onset=windowOnset(cell,vWindowSeed);
  float gain=smoothstep(onset,onset+.045,uWindowProgress);
  float ignition=exp(-pow((uWindowProgress-onset-.025)/.045,2.0));
  float twinkle=.72+.28*sin(uWindowTime*4.4+windowHash(vec3(cell,2.0))*31.0);
  float sparse=1.0-smoothstep(.20,.72,uWindowProgress);
  vec2 centre=fract(grid)-vec2(.5,.50);
  float core=exp(-dot(centre*vec2(1.0,1.25),centre*vec2(1.0,1.25))*32.0);
  float sparkle=1.0+sparse*ignition*twinkle*(.7+core*2.8);
  vec2 footprint=fwidth(grid);
  float minified=smoothstep(.3,1.25,max(footprint.x,footprint.y));
  return mask*gain*sparkle*mix(1.0,.82,minified);
}
`;
