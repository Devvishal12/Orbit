// AU, day, GM. The head-on rocky threshold follows the same Leinhardt
// & Stewart scaling as lab-physics. Obliquity, gas and ejecta are proxies.
const speedUnit=149597870.7/86400;
const diff=(a,b)=>a.map((v,i)=>v-b[i]);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const offset=(p,n,d)=>p.map((x,i)=>x+n[i]*d);
const unit=x=>x.map(v=>v/Math.hypot(...x));
const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u];

export function resolve(list,a,b,day,nextId){
 if(a.debris||(!b.debris&&a.id!==0&&b.gm>a.gm))[a,b]=[b,a];
 const total=a.gm+b.gm,f=b.gm/total,R=a.r+b.r;
 const dp=diff(b.p,a.p),dv=diff(b.v,a.v),d=Math.hypot(...dp),v=Math.hypot(...dv);
 const n=d?unit(dp):[1,0,0],normal=dot(n,dv);
 const sine=v?Math.min(1,Math.hypot(...cross(n,dv))/v):0;
 const escape=Math.sqrt(2*total/R),ratio=v/escape;
 const event={day,id:a.id,lost:b.id,speed:v*speedUnit,angle:Math.asin(sine)*180/Math.PI,mode:'merge',fraction:0};
 const centre=offset(a.p,dp,f),velocity=offset(a.v,dv,f);
 const swept=a.debris||b.debris,star=[a.id,b.id].some(id=>id===0||id===9);
 if(a.hole||b.hole){
  a.p=centre;a.v=velocity;a.gm=total;a.hole=true;
  a.r=2*total*(speedUnit/299792.458)**2;
  if(!swept)a.parts=[...(a.parts||[a.id]),...(b.parts||[b.id])];
  list.splice(list.indexOf(b),1);event.mode='absorb';return swept?null:event;
 }
 const gas=a.gas||b.gas||[a.id,b.id].some(id=>id>=5&&id<=8);
 // Oblique survivors retain tangential velocity and lose normal energy.
 const outgoing=offset(dv,n,-1.35*normal);
 if(!swept&&!star&&d&&normal<0&&sine>Math.max(a.r,b.r)/R&&Math.hypot(...outgoing)>escape){
  a.p=offset(centre,n,-f*R*1.001);b.p=offset(centre,n,(1-f)*R*1.001);
  a.v=offset(velocity,outgoing,-f);b.v=offset(velocity,outgoing,1-f);
  event.mode='skim';return event;
 }
 const gamma=Math.min(a.gm,b.gm)/Math.max(a.gm,b.gm);
 const gmSI=total*(149597870700**3)/86400**2;
 const rc=Math.cbrt(3*gmSI/(4*Math.PI*1000*6.67430e-11));
 const threshold=1.9*.6*gmSI/rc*((1+gamma)**2/(4*gamma))**(2/(3*.36)-1);
 const specific=.5*f*(1-f)*v*v;
 const severity=(gas?8*specific/escape**2:specific*(1000*speedUnit)**2/threshold)*(1-sine*sine);
 const volume=a.r**3+b.r**3;
 a.p=centre;a.v=velocity;a.gm=total;a.r=Math.cbrt(volume);
 if(!swept)a.parts=[...(a.parts||[a.id]),...(b.parts||[b.id])];
 list.splice(list.indexOf(b),1);
 if(swept)return null;
 const slots=Math.min(8,24-list.filter(x=>x.debris).length);
 if(star||severity<.15||ratio<=1||slots<2)return event;
 // Symmetric pairs preserve centre of mass and linear momentum.
 // Cap their kinetic energy at 70% of the available impact energy.
 const pairs=Math.floor(slots/2),fraction=Math.min(.85,.5*severity);
 const kick=Math.sqrt(1.4*specific/fraction);
 const axis=unit(cross(n,Math.abs(n[2])<.9?[0,0,1]:[0,1,0]));
 const gm=total*fraction/(2*pairs),r=Math.cbrt(volume*fraction/(2*pairs));
 a.gm=total*(1-fraction);a.r=Math.cbrt(volume*(1-fraction));
 const radius=Math.max(a.r+1.2*r,1.1*r/Math.sin(Math.PI/(2*pairs)));
 for(let i=0;i<pairs;i++){
  const theta=(i+.25)*Math.PI/pairs;
  const dir=n.map((x,k)=>x*Math.cos(theta)+axis[k]*Math.sin(theta));
  for(const sign of [-1,1])list.push({id:nextId(),debris:true,gm,r,
   p:offset(centre,dir,sign*radius),v:offset(velocity,dir,sign*kick),a:[0,0,0]});
 }
 event.fraction=fraction;
 event.mode=gas?'strip':fraction>=.5?'break':'erode';
 return event;
}
