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
export function simulation(list){
 let field=gravity(list),days=0;
 const impacts=[];
 let original;
 let next=11;
 function handleContacts(){
  for(;field.contact;){
   const event=resolve(list,...field.contact,days,()=>next++);
   if(event)impacts.push(event);
   field=gravity(list);
  }
  original=energy(list);
 }
 handleContacts();
 return {
  list,impacts,get days(){return days},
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
