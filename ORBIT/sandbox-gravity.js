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
 function coalesce(){
  // Each pass removes one body. Preserve the Sun at index zero.
  for(;field.contact;){
   let [a,b]=field.contact;
   if(a.id!==0&&b.gm>a.gm)[a,b]=[b,a];
   const total=a.gm+b.gm;
   impacts.push({day:days,id:a.id,lost:b.id,speed:distance(a.v,b.v)*AU/86400});
   for(let k=0;k<3;k++){
    a.p[k]=(a.p[k]*a.gm+b.p[k]*b.gm)/total;
    a.v[k]=(a.v[k]*a.gm+b.v[k]*b.gm)/total;
   }
   a.gm=total;a.r=Math.cbrt(a.r**3+b.r**3);
   a.parts=[...(a.parts||[a.id]),...(b.parts||[b.id])];
   list.splice(list.indexOf(b),1);
   field=gravity(list);
  }
  original=energy(list);
 }
 coalesce();
 return {
  list,impacts,get days(){return days},
  drift(){return original?Math.abs((energy(list)-original)/original):0},
  advance(duration){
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
    if(field.contact){coalesce();break}
   }
   return days;
  }
 };
}
