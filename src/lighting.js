const clamp=v=>Math.max(0,Math.min(1,v));
export function smooth(a,b,v){const t=clamp((v-a)/(b-a));return t*t*(3-2*t);}

// progress: 1 = underground, 0 = fully raised. The final lamps settle after arrival.
export function riseLighting(progress,settledSeconds=0){
  const emergence=smooth(.10,.98,1-clamp(progress));
  return .76*emergence+.24*smooth(0,10,settledSeconds)*(progress<.001?1:0);
}
export function windowActivation(phase,delay=0){return clamp(smooth(.52,.99,phase)-delay);}

export const LIGHT_STOPS=[
  {at:0,bg:0xdad2c7,sun:0xffba7c,intensity:3.1,hemi:1.25,fill:.7,exposure:1.08,pos:[-1800,1050,800],floor:0xbfb9b1},
  {at:.48,bg:0xbcb0c3,sun:0xffb2a4,intensity:2.45,hemi:1.1,fill:.65,exposure:1.14,pos:[-2100,620,-200],floor:0xa49baa},
  {at:1,bg:0x090e1d,sun:0x8c9fc8,intensity:.24,hemi:.18,fill:.10,exposure:1.08,pos:[-1400,1700,-900],floor:0x080d18}
];
export const DAY_LIGHT={bg:0xe6ecee,sun:0xfff8e7,intensity:3.1,hemi:1.6,fill:.85,exposure:1.12,pos:[-1400,2200,850],floor:0xdce5e7};
