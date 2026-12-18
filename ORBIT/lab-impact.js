// A deterministic visual sequence after the physical solver reaches contact.
// Every frame is a function of progress so seeking backwards restores the pieces.
const tau=Math.PI*2;
const clamp=x=>Math.min(1,Math.max(0,x));
const ease=x=>{const u=clamp(x);return u*u*(3-2*u)};
const mix=(a,b,u)=>a+(b-a)*u;

// Clip a square against the perpendicular bisectors of neighbouring seeds.
function fractures(random){
 const sites=Array.from({length:26},()=>[random()*2-1,random()*2-1]);
 return sites.map(([x,y])=>{
  let poly=[[-1,-1],[1,-1],[1,1],[-1,1]];
  for(const [a,b] of sites){
   const side=([u,v])=>(u-x)**2+(v-y)**2-(u-a)**2-(v-b)**2;
   const next=[];
   poly.forEach((p,i)=>{
    const q=poly[(i+1)%poly.length],s=side(p),d=side(q);
    if(s<=0)next.push(p);
    if((s<=0)!==(d<=0))next.push([mix(p[0],q[0],s/(s-d)),mix(p[1],q[1],s/(s-d))]);
   });
   poly=next;
  }
  return {poly,x,y,spin:random()*6-3,reach:random(),phase:random()};
 });
}

export function impactFilm(c,m,scale,cx,cy,planet){
 let seed=742;
 const random=()=>((seed=seed*16807%2147483647)/2147483647);
 const end=m.path.at(-1);
 const radii=[m.ra*scale,m.rb*scale];
 const radius=Math.cbrt(radii[0]**3+radii[1]**3);
 const centers=[-m.share,1-m.share].map(k=>[k*end.x*scale,-k*end.y*scale]);
 const axis=Math.atan2(-end.y,end.x);
 const force=clamp(m.peak/m.escape/3);
 const shards=[fractures(random),fractures(random)];
 const dust=Array.from({length:185},(_,i)=>({
  a:random()*tau,v:random(),size:1+random()**3*5,tilt:random()-.5,
  orbit:i%4===0,hot:random()
 }));
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function bloom(x,y,r,alpha){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,'#fff8d6');g.addColorStop(.18,'#ffbb52');g.addColorStop(.5,'#ff512550');g.addColorStop(1,'#ff390000');
  c.save();c.globalAlpha=alpha;c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);c.restore();
 }
 function molten(r,u){
  if(r<=0)return;
  c.save();c.beginPath();c.arc(0,0,r,0,tau);c.clip();
  const g=c.createRadialGradient(-r*.38,-r*.4,0,0,0,r);
  g.addColorStop(0,'#ffda83');g.addColorStop(.55,'#e7561b');g.addColorStop(1,'#4a1321');
  c.fillStyle=g;c.fillRect(-r,-r,r*2,r*2);
  c.rotate(u*.8);c.scale(r,r);
  c.globalAlpha=.83*ease((u-.58)/.42);
  for(const {poly,x,y,phase} of shards[0]){
   c.beginPath();
   for(const [a,b] of poly)c.lineTo(mix(a,x,.05),mix(b,y,.05));
   c.closePath();c.fillStyle=phase>.45?'#241725':'#652624';c.fill();
  }
  c.restore();
 }
 return u=>{
  const zoom=ease(u/.44),z=mix(1,Math.min(4,105/radius),zoom);
  const x=mix(cx,480,zoom),y=mix(cy,274,zoom);
  const sx=(centers[0][0]+radii[0]*Math.cos(axis))*z;
  const sy=(centers[0][1]+radii[0]*Math.sin(axis))*z;
  const R=radius*z;
  c.save();c.translate(x,y);
  const expansion=1-Math.exp(-6*u);
  function particles(front){
   for(const p of dust){
    const a=p.a+u*(p.orbit?3.2:.36);
    if((Math.sin(a)>0)!==front)continue;
    const distance=p.orbit?R*(1.35+p.v)*expansion:(75+p.v*(330+force*280))*u**.7;
    const dx=sx*(1-expansion)+Math.cos(a)*distance;
    const dy=sy*(1-expansion)+Math.sin(a)*distance*(p.orbit ? .32 : .72)+dx*.18;
    c.globalAlpha=ease(u/.09)*(p.orbit ? .9 : 1-ease((u-.48)/.52));
    c.fillStyle=p.hot>u?'#ffce72':'#a27b70';
    c.beginPath();c.ellipse(dx,dy,p.size,p.size*.55,a+p.tilt*8,0,tau);c.fill();
   }
   c.globalAlpha=1;
  }
  particles(false);
  const growth=ease((u-.38)/.5);
  bloom(0,0,R*1.9,.65*growth);
  molten(R*Math.cbrt(growth),u);
  shards.forEach((pieces,i)=>{
   const r=radii[i]*z,[ox,oy]=centers[i];
   for(const part of pieces){
    const burst=ease((u-.025*part.phase)/.36);
    const fall=ease((u-.36-part.phase*.13)/.39);
    if(fall>=1)continue;
    const a=Math.atan2(part.y,part.x)+fall*1.5;
    const d=burst*(28+part.reach*(70+force*80));
    const px=(ox*z+part.x*r+Math.cos(a)*d)*(1-fall);
    const py=(oy*z+part.y*r+Math.sin(a)*d)*(1-fall);
    c.save();c.translate(px,py);c.rotate(part.spin*(burst+fall));c.scale(1-fall,1-fall);
    c.translate(-part.x*r,-part.y*r);
    c.beginPath();c.arc(0,0,r,0,tau);c.clip();
    c.beginPath();for(const [a,b] of part.poly)c.lineTo(a*r,b*r);c.closePath();c.clip();
    planet(i,0,0,r);
    c.beginPath();for(const [a,b] of part.poly)c.lineTo(a*r,b*r);c.closePath();
    c.strokeStyle='rgba(255,151,49,'+ease(u/.09)+')';c.lineWidth=3;c.stroke();c.restore();
   }
  });
  particles(true);
  if(u<.46){
   bloom(sx,sy,68+220*expansion,(1-ease(u/.46))*(reduced ? .4 : 1));
   c.strokeStyle='rgba(255,198,120,'+.6*(1-u/.46)+')';c.lineWidth=2;
   c.beginPath();c.arc(sx,sy,8+u*820,0,tau);c.stroke();
  }
  c.restore();
 };
}
