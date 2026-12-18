import {AU,distance,simulation} from './sandbox-gravity.js';

const kms=AU/86400;
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
export function barycentre(list){
 const total=list.reduce((s,b)=>s+b.gm,0);
 return [0,1,2].map(k=>list.reduce((s,b)=>s+b.gm*b.p[k],0)/total);
}

// Instantaneous osculating two-body elements. Third bodies can change them.
export function orbit(b,sun){
 if(!b||b===sun)return null;
 const p=sub(b.p,sun.p),v=sub(b.v,sun.v),r=Math.hypot(...p);
 if(!r)return null;
 const mu=b.gm+sun.gm,v2=dot(v,v),rv=dot(p,v),energy=v2/2-mu/r;
 const l=Math.max(0,r*r*v2-rv*rv)/mu;
 const e=Math.sqrt(Math.max(0,1+2*energy*l/mu));
 return {r,e,speed:Math.sqrt(v2)*kms,escape:Math.sqrt(2*mu/r)*kms,
  radial:rv/r*kms,peri:l/(1+e),apo:energy<0?-mu*(1+e)/(2*energy):Infinity,
  crossing:l/(1+e)<=sun.r+b.r,unbound:energy>=0};
}

export function strongest(b,list){
 let best=null,pull=0;
 for(const other of list)if(b!==other){
  const g=other.gm/distance(other.p,b.p)**2;
  if(g>pull){pull=g;best=other}
 }
 return best;
}

// Run in an isolated module worker. Sample at most every 2 days to
// resolve inner orbits and stop at a change of identity.
export function forecast({list,id,years,tidal},progress=()=>{}){
 const sim=simulation(list,tidal),end=365.25*years,points=[];
 const body=list.find(b=>b.id===id);
 let next=0,reason='end',steps=0;
 const interval=Math.min(2,end/420);
 for(;;){
  const r=sub(body.p,list[0].p);
  points.push([r[0],r[1],sim.days]);
  if(sim.days>=end)break;
  if(++steps>60000){reason='limit';break}
  const n=sim.impacts.length;
  sim.advance(Math.min(interval,end-sim.days));
  if(!list.includes(body)||sim.impacts.slice(n).some(e=>e.id===id||e.lost===id)){
   reason='impact';break;
  }
  if(sim.days>=next){progress(sim.days/end);next=sim.days+end/40}
 }
 return {points,days:sim.days,reason,final:reason==='impact'?null:orbit(body,list[0])};
}
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
 self.onmessage=({data})=>self.postMessage(forecast(data,value=>self.postMessage({value})));
}
