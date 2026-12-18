import {tr as t} from './lab-language.js';

// NASA/JPL Planetary Physical Parameters: mean radius (km), mass (10^24 kg).
// Moon mass from JPL's lunar GM. Keep a local snapshot for offline playback.
const G=6.67430e-20; // km³ kg⁻¹ s⁻²
const data={
 Earth:[6371.0084,5.97217],Moon:[1737.4,4902.800118/G/1e24],
 Mars:[3389.50,.641691],Mercury:[2439.4,.330103],Venus:[6051.8,4.86731],
 Jupiter:[69911,1898.125],Saturn:[58232,568.317],Uranus:[25362,86.8099],Neptune:[24622,102.4092]
};
export function body(name,multiplier){
 const [radius,mass]=data[name];
 return {radius:radius*Math.cbrt(multiplier),mu:G*mass*1e24*multiplier,
  giant:['Jupiter','Saturn','Uranus','Neptune'].includes(name)};
}

export function giantFilm(c,m,scale,cx,cy,planet){
 const {ra,rb,share,path}=m;
 const target=ra>=rb?0:1,sign=target===0?1:-1;
 const big=Math.max(ra,rb),small=Math.min(ra,rb);
 const end=path.at(-1),axis=Math.atan2(-end.y*sign,end.x*sign);
 const shift=target===0?-share:1-share;
 const tx=cx+shift*end.x*scale,ty=cy-shift*end.y*scale;
 const cos=Math.cos(axis),sin=Math.sin(axis);
 const skim=m.peri>big;
 const smooth=n=>{const x=Math.min(1,Math.max(0,n));return x*x*(3-2*x)};
 const mix=(a,b,t)=>a+(b-a)*t;
 const rain=Array.from({length:116},(_,i)=>({
  delay:(i*37%113)/440,range:.38+(i*61%113)/120,
  angle:Math.sin(i*137.5)*1.17,r:1+(i%5)*.65
 }));
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function glow(x,y,r,opacity){
  const grad=c.createRadialGradient(x,y,0,x,y,r);
  grad.addColorStop(0,'#fff9c2');grad.addColorStop(.2,'#ffa335');grad.addColorStop(1,'#b0320800');
  c.save();c.globalAlpha=opacity;c.fillStyle=grad;c.fillRect(x-r,y-r,r*2,r*2);c.restore();
 }
 return u=>{
  const zoom=smooth(u/.34),R=mix(big*scale,164,zoom),r=R*small/big;
  const x=mix(tx,480-65*cos,zoom),y=mix(ty,278-30*sin,zoom);
  const advance=smooth((u-.05)/.54);
  const turn=Math.asin(Math.min(1,m.incidence));
  const theta=axis-(skim?1.12:.43)*advance*Math.sin(turn);
  const distance=skim?R+r-(big+small-m.peri)*R/big*advance:(R+r)*(1-.77*advance);
  const px=x+distance*Math.cos(theta),py=y+distance*Math.sin(theta);
  // Clouds occult the incoming body. Do not draw a rocky crust on gas giants.
  planet(1-target,px,py,r);
  planet(target,x,y,R);
  c.save();c.translate(x,y);c.rotate(theta);
  const heat=smooth(u/.16)*(1-smooth((u-.43)/.55));
  c.save();c.beginPath();c.arc(0,0,R,0,7);c.clip();
  const halo=c.createRadialGradient(0,0,.91*R,0,0,R);
  halo.addColorStop(0,'#ffc78000');halo.addColorStop(1,'#ffe0ab99');
  c.fillStyle=halo;c.fillRect(-R,-R,2*R,2*R);
  // Expanding compression fronts, clipped to the visible disk.
  for(let i=0;i<3;i++){
   const age=(u-.14-i*.09);
   if(age<=0)continue;
   c.strokeStyle='rgba(255,220,162,'+.55*(1-smooth(age/.65))+')';c.lineWidth=2;
   c.beginPath();c.arc(R,0,R*age*1.9,0,7);c.stroke();
  }
  const patch=smooth((u-.28)/.48);
  c.translate(R*(1-.17*patch),0);c.scale(.52,1);
  const w=R*(.08+.24*patch);
  const dark=c.createRadialGradient(0,0,0,0,0,w);
  dark.addColorStop(0,'#24121ae0');dark.addColorStop(.65,'#692d24a6');dark.addColorStop(1,'#38182700');
  c.globalAlpha=patch;c.fillStyle=dark;c.fillRect(-w,-w,2*w,2*w);
  c.restore();
  glow(R,0,(28+Math.min(r,42)*1.3)*(.8+heat),heat*(reduced ? .6 : 1));
  for(const p of rain){
   const f=(u-p.delay)/.68;
   if(f<=0||f>=1)continue;
   const dx=R*Math.sin(f*Math.PI)*p.range*.82;
   c.globalAlpha=Math.sin(f*Math.PI)*.86;
   c.fillStyle=f<.4?'#ffd38a':'#ad7357';
   c.beginPath();c.arc(R+dx*Math.cos(p.angle),dx*Math.sin(p.angle)-f*R*m.incidence*.46,p.r,0,7);c.fill();
  }
  c.restore();
  return u<.12?t('Cloud-top contact','बादलों से संपर्क'):u<.42?t('Shock heating','दबाव और गर्मी'):
   u<.72?t('Atmospheric plume','उठता हुआ वायुमंडलीय गुबार'):skim?t('Grazing encounter · fate uncertain','किनारे से टक्कर · परिणाम अनिश्चित'):t('Material disperses below clouds','बादलों के भीतर पदार्थ का फैलाव');
 };
}
