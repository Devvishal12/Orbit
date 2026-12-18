import {resolve} from './sandbox-impact.js';
import {Body,HelioState,MassProduct,RotateState,Rotation_EQJ_ECL} from './vendor/astronomy.js';

// AU, days, GM in AU³/day². Integrate in the inertial frame, including the Sun.
export const AU=149597870.7;
const names=['Sun','Mercury','Venus','Earth','Mars','Jupiter','Saturn','Uranus','Neptune','Companion'];
const radii=[695700,2439,6052,6371,3390,69911,58232,25362,24622,695700];
export function initial(date){
 const rot=Rotation_EQJ_ECL();
 return names.slice(0,9).map((name,id)=>{
  const key=id===3?Body.EMB:Body[name];
  const s=RotateState(rot,HelioState(key,date)),gm=MassProduct(key);
  return {id,name,gm,base:gm,r:radii[id]/AU,p:[s.x,s.y,s.z],v:[s.vx,s.vy,s.vz],a:[0,0,0]};
 });
}
export function companion(sun,d){
 const gm=MassProduct(Body.Sun);
 return {id:9,name:names[9],base:gm,gm,r:radii[9]/AU,p:[sun.p[0]+d,...sun.p.slice(1)],
  v:[sun.v[0],sun.v[1]+Math.sqrt((gm+sun.gm)/d),sun.v[2]],a:[0,0,0]};
}
export const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
export function energy(list){
 let e=0;
 for(const [i,b] of list.entries()){
  e+=.5*b.gm*(b.v[0]**2+b.v[1]**2+b.v[2]**2);
  for(let j=0;j<i;j++)e-=b.gm*list[j].gm/distance(b.p,list[j].p);
 }
 return e;
}
function gravity(list){
 let contact;
 let limit=.125;
 for(const b of list)b.a.fill(0);
 for(let i=1;i<list.length;i++)for(let j=0;j<i;j++){
  const b=list[i],a=list[j],r=distance(a.p,b.p);
  if(r<=a.r+b.r)contact=[a,b];
  if(!r)continue;
  const cube=r*r*r;
  if(r<1.2*(a.r+b.r))limit=Math.min(limit,Math.max(.00005,(r-a.r-b.r)/r*.8)*r/distance(a.v,b.v));
  // Resolve both free fall and fast hyperbolic crossings.
  limit=Math.min(limit,.012*Math.sqrt(cube/(a.gm+b.gm)),.025*r/distance(a.v,b.v));
  for(let k=0;k<3;k++){
   const f=(b.p[k]-a.p[k])/cube;
   a.a[k]+=f*b.gm;b.a[k]-=f*a.gm;
  }
 }
 return {limit,contact};
}
export function simulation(list,tidal=false){
 let field=gravity(list),days=0;
 const impacts=[];
 let original;
 let next=Math.max(12,...list.map(b=>b.id+1));const losses=[],events=[];
 function handleContacts(){
  for(;field.contact;){
   const pair=field.contact,firstId=next;
   const snapshot=b=>({id:b.id,gm:b.gm,r:b.r,p:b.p.slice(),v:b.v.slice(),parts:b.parts?.slice()});
   const before=pair.map(snapshot),sun=snapshot(list[0]);
   const event=resolve(list,...pair,days,()=>next++);
   if(event){
    event.before=before;event.sun=sun;event.sunAfter=snapshot(list[0]);
    event.after=list.filter(b=>pair.includes(b)||b.id>=firstId).map(snapshot);
    impacts.push(event);events.push(event);
   }else events.push({day:days,mode:'accretion',ids:before.map(b=>b.id)});
   field=gravity(list);
  }
  original=energy(list);
 }
 handleContacts();
 return {
  list,impacts,losses,events,tidal,get days(){return days},
  drift(){return original?Math.abs((energy(list)-original)/original):0},
  advance(duration,observe){
   const target=days+duration;
   // Velocity Verlet. Bound the work on a single animation frame.
   for(let n=0;n<512&&days<target;n++){
    const grid=(Math.floor(days*8)+1)/8;
    const dt=Math.min(field.limit,Math.min(grid,target)-days);
    for(const b of list)for(let k=0;k<3;k++){
     b.v[k]+=.5*dt*b.a[k];b.p[k]+=dt*b.v[k];
    }
    days+=dt;field=gravity(list);
    for(const b of list)for(let k=0;k<3;k++)b.v[k]+=.5*dt*b.a[k];
    if(observe)observe(field.contact);
    if(field.contact){handleContacts();break}
    if(tidal){
     const loss=strip(list,dt,()=>next++,days);
     if(loss){losses.push(loss);events.push({...loss,mode:"tide"});field=gravity(list);handleContacts();break}
    }
   }
   return days;
  }
 };
}

// Start at four combined radii. Energy gives the expected contact speed;
// conservation of angular momentum fixes the transverse velocity.
export function aim(a,b,speed,degrees){
 const R=a.r+b.r,boost=1.5*(a.gm+b.gm)/R;
 const sine=Math.sin(degrees*Math.PI/180);
 const min=Math.ceil(Math.sqrt(boost/(16-sine*sine))*sine*AU/86400*10)/10;
 const v=Math.max(speed,min)*86400/AU,contact=Math.sqrt(v*v+boost);
 const vt=contact*sine/4,vr=Math.sqrt(Math.max(0,v*v-vt*vt));
 const dx=a.p[0]-b.p[0],dy=a.p[1]-b.p[1],phi=Math.atan2(dy,dx);
 const x=Math.cos(phi),y=Math.sin(phi);
 return {min,contact:contact*AU/86400,scale:5*R,pace:R/contact,
  p:[b.p[0]+4*R*x,b.p[1]+4*R*y,b.p[2]],
  v:[b.v[0]-vr*x-vt*y,b.v[1]-vr*y+vt*x,b.v[2]]};
}

// Run on a fresh launch list. Sample before the collision resolver replaces
// the bodies. Coordinates are relative to the moving target, in AU.
export function predictImpact(list,source,target,speed,angle){
 const a=list.find(b=>b.id===source),b=list.find(b=>b.id===target);
 const plan=aim(a,b,speed,angle);
 a.p=plan.p;a.v=plan.v;
 const model=simulation(list),path=[];
 let point=null;
 function record(pair){
  const r=a.p.map((x,k)=>x-b.p[k]);
  path.push(r);
  if(pair?.includes(a)&&pair.includes(b))point=r.map(x=>x*b.r/Math.hypot(...r));
 }
 const ra=a.r,rb=b.r;
 record();
 for(let i=0;i<8&&!model.impacts.length&&model.days<40*plan.pace;i++)
  model.advance(40*plan.pace-model.days,record);
 return {path,point,ra,rb,source,target,min:plan.min,event:point?model.impacts[0]:null};
}

// Circular initial conditions in the Sun-relative frame (not an N-body equilibrium).
export function extraBody(sun,{hole,mass,density,distance:radius,phase,inclination}){
 const gm=mass*MassProduct(hole?Body.Sun:Body.Earth);
 const r=hole?2*gm/(299792.458*86400/AU)**2:
  Math.cbrt(3*gm/(4*Math.PI*6.67430e-11*86400**2*density));
 const a=phase*Math.PI/180,i=inclination*Math.PI/180;
 const speed=Math.sqrt((sun.gm+gm)/radius);
 return {id:hole?11:10,hole,gas:!hole&&density<1500,gm,base:gm,r,
  p:[radius*Math.cos(a),radius*Math.sin(a),0].map((x,k)=>sun.p[k]+x),
  v:[-Math.sin(a)*Math.cos(i),Math.cos(a)*Math.cos(i),Math.sin(i)].map((x,k)=>sun.v[k]+speed*x),a:[0,0,0]};
}
export function fieldAt(list,p){
 const field=[0,0,0];
 for(const b of list){
  const d=distance(b.p,p);
  if(d<=b.r)continue;
  const factor=b.gm/d**3;
  for(let k=0;k<3;k++)field[k]+=(b.p[k]-p[k])*factor;
 }
 return field;
}
// Fluid Roche estimate for a small satellite near a much larger primary.
export function tides(list,b){
 if(!b||b.debris||b.hole||b.id===0||b.id===9)return null;
 let best=null;
 for(const host of list){
  if(host.debris||host.gm<10*b.gm)continue;
  const d=distance(host.p,b.p),limit=2.44*b.r*Math.cbrt(host.gm/b.gm);
  if(!best||d/limit<best.ratio)best={host,d,limit,ratio:d/limit,
   differential:2*host.gm*b.r/d**3*AU*1000/86400**2};
 }
 return best;
}

// Optional illustrative stripping after sustained exposure. Opposite
// parcels inherit local corotation, retaining total mass and linear momentum.
function strip(list,dt,nextId,day){
 for(const b of list){
  if(b.stripped)continue;
  const tide=tides(list,b);
  if(!tide||tide.ratio>=1){b.exposure=0;continue}
  b.exposure=(b.exposure||0)+dt*(tide.ratio**-3-1)/Math.sqrt(b.r**3/b.gm);
  if(b.exposure<1||list.filter(o=>o.debris).length>22)continue;
  const {host,d}=tide;
  if(d<host.r+2*b.r)continue;
  const n=b.p.map((x,i)=>(x-host.p[i])/d),dv=b.v.map((x,i)=>x-host.v[i]);
  const radial=dv.reduce((s,x,i)=>s+x*n[i],0);
  for(const side of [-1,1]){
   const x=side*1.65*b.r;
   list.push({id:nextId(),debris:true,gm:b.gm*.15,r:b.r*Math.cbrt(.15),
    p:b.p.map((v,i)=>v+x*n[i]),v:b.v.map((v,i)=>v+x*(dv[i]-radial*n[i])/d),a:[0,0,0]});
  }
  b.gm*=.7;b.r*=Math.cbrt(.7);b.stripped=true;
  return {id:b.id,host:host.id,day};
 }
}
