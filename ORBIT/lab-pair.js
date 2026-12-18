import {tr as t} from './lab-language.js';

// Select an illustration, not an SPH outcome classifier. Only orbital
// binding and the point-mass periapsis are calculated here.
export function pairScenario(m){
 const ratio=m.peak/m.escape;
 const grazing=m.peri>Math.max(m.ra,m.rb);
 const mode=ratio<=1?'merge':grazing?'skim':'shock';
 const title={
  merge:t('Possible merger','संभावित विलय'),
  skim:t('Grazing passage','किनारे से टक्कर'),
  shock:t('High-energy encounter','उच्च ऊर्जा की टक्कर')
 }[mode];
 const note={
  merge:t('Contact speed is at or below mutual escape speed. Shocks can convert orbital motion into heat and leave a single, expanded giant. A shallow encounter may require more than one pass.','संपर्क गति पारस्परिक पलायन गति से अधिक नहीं है। टक्कर से गति की ऊर्जा गर्मी में बदल सकती है और एक बड़ा गर्म ग्रह बन सकता है। हल्के संपर्क में कई बार पास आना पड़ सकता है।'),
  skim:t('The outer layers brush past each other. The animation shows two survivors losing gas. If enough energy is lost, they could return and merge.','बाहरी परतें टकराती हैं। यहाँ दोनों ग्रह गैस खोकर अलग होते दिखते हैं। पर्याप्त ऊर्जा खोने पर वे लौटकर मिल भी सकते हैं।'),
  shock:t('The orbit starts unbound. The animation stops at the expanding shock. Gas loss, capture and the number of surviving cores require a fluid simulation.','शुरू में दोनों ग्रह गुरुत्व से बंधे नहीं हैं। दृश्य फैलती आघात तरंग पर रुकता है। गैस की हानि और बचे हुए केंद्रों की गणना के लिए द्रव गतिकी मॉडल चाहिए।')
 }[mode];
 return {mode,title,note,ratio};
}

const smooth=x=>{const a=Math.min(1,Math.max(0,x));return a*a*(3-2*a)};
const mix=(a,b,f)=>a+(b-a)*f;
const tau=2*Math.PI;
export function pairFilm(c,m,scale,cx,cy,planet,scenario){
 const {mode,ratio}=scenario;
 const end=m.path.at(-1),axis=Math.atan2(-end.y,end.x);
 const R=m.ra+m.rb,weight=m.ra/R;
 const turn=Math.min(1,m.incidence);
 const skim=mode==='skim',merge=mode==='merge';
 const tone=matchMedia('(prefers-reduced-motion: reduce)').matches ? .65 : 1;
 // Stable particle seeds keep reverse seeking consistent.
 const wisps=Array.from({length:104},(_,i)=>({
  angle:i*2.39996,length:.36+(i*43%101)/105,width:1+i%4,delay:(i*17%91)/480
 }));
 function halo(x,y,r,alpha){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,'#fff5c8');g.addColorStop(.24,'#ffad50');g.addColorStop(.65,'#ef59234a');g.addColorStop(1,'#ff481000');
  c.save();c.globalAlpha=alpha*tone;c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);c.restore();
 }
 function remnant(r,u){
  c.save();c.beginPath();c.arc(0,0,r,0,tau);c.clip();
  const surface=c.createLinearGradient(0,-r,0,r);
  ['#9e4336','#f49343','#ffce82','#ed813b','#ffdca0','#d46a39','#893731'].forEach((col,i)=>surface.addColorStop(i/6,col));
  c.fillStyle=surface;c.fillRect(-r,-r,2*r,2*r);
  for(let i=0;i<46;i++){
   const lat=(i-23)/23;
   c.beginPath();
   for(let j=-24;j<=24;j++){
    const x=j/24;
    const wave=.015*Math.sin(x*8+u*turn*16+i*.49)+.009*Math.sin(x*19+i+u*3);
    c.lineTo(x*r,(lat+wave+.10*(1-x*x))*r);
   }
   c.lineWidth=r*(.018+.025*(i%3));
   c.strokeStyle=i%2?'#fff1b933':'#6f253437';c.stroke();
  }
  const shade=c.createRadialGradient(-r*.34,-r*.35,r*.12,0,0,r);
  shade.addColorStop(0,'#fffce390');shade.addColorStop(.56,'#ff9e1905');shade.addColorStop(.95,'#3c1026ac');shade.addColorStop(1,'#ffcd81');
  c.fillStyle=shade;c.fillRect(-r,-r,2*r,2*r);c.restore();
 }
 return u=>{
  const zoom=smooth(u/.42),join=smooth(u/.61);
  const span=mix(R*scale,skim?146:258,zoom);
  const theta=axis-turn*(skim?1.5:1.05)*smooth(u/.9);
  const dist=span*(skim?1-.12*Math.sin(Math.PI*u)+1.18*smooth((u-.23)/.77):1-join*(merge?1:.56));
  const dx=dist*Math.cos(theta),dy=dist*Math.sin(theta);
  const grow=smooth((u-.19)/.58);
  const radius=span*Math.cbrt(weight**3+(1-weight)**3)*(.85+.3*Math.sin(grow*Math.PI));
  const heat=smooth(u/.16)*(1-smooth((u-.38)/.62));
  const x=mix(cx,480,zoom)+(m.share-.5)*dx*zoom;
  const y=mix(cy,280,zoom)+(m.share-.5)*dy*zoom;
  c.save();c.translate(x,y);
  const hx=(weight-m.share)*dx,hy=(weight-m.share)*dy;
  if(!skim)halo(0,0,Math.max(1,radius*1.55),grow*.76);
  for(let i=0;i<2;i++){
   const k=i-m.share;
   c.save();c.translate(k*dx,k*dy);c.rotate(theta);
   c.scale(1-.12*heat,1+.13*heat);c.rotate(-theta);
   const r=span*(i?1-weight:weight)*(1-(merge ? .91 : skim ? .04 : .22)*grow);
   planet(i,0,0,r);
   c.restore();
  }
  if(merge&&grow>0){
   c.save();c.rotate(-turn*.2);c.scale(1+turn*.09,1-turn*.08);
   remnant(radius*Math.sqrt(grow),u);c.restore();
  }
  if(!merge&&!skim)halo(hx,hy,255*grow+1,.75*grow);
  for(const w of wisps){
   const f=(u-w.delay)/1.04;
   if(f<=0)continue;
   const a=w.angle-turn*f*2;
   const d=(170+Math.min(2,ratio)*145)*w.length*Math.sqrt(f);
   const pos=s=>[hx*(1-f)+Math.cos(a+s)*d*(1+s),hy*(1-f)+Math.sin(a+s)*d*(1+s)*(.96-.5*turn)];
   c.beginPath();c.moveTo(...pos(0));c.quadraticCurveTo(...pos(.07),...pos(.13));
   c.lineWidth=w.width;c.strokeStyle=f<.35?'#ffda85':'#ee9156';
   c.globalAlpha=smooth(f/.12)*(1-smooth(f/(merge ? .92 : 1.35)))*.72;c.stroke();
  }
  c.globalAlpha=1;
  if(u<.7){
   c.strokeStyle='rgba(255,207,145,'+(.55*(1-u/.7))+')';
   c.lineWidth=2;c.beginPath();c.arc(hx,hy,5+u*425,0,tau);c.stroke();
  }
  halo(hx,hy,28+heat*144,.8*(1-smooth(u/.75)));
  c.restore();
  if(u<.11)return t('Envelopes touch','गैस की परतों का संपर्क');
  if(u<.36)return t('Shock heating','आघात से गर्मी');
  if(u<.68)return t('Gas streams outward','गैस बाहर फैल रही है');
  return merge?t('One hot giant','एक गर्म विशाल ग्रह'):skim?t('Two possible survivors','दोनों ग्रह बच सकते हैं'):t('Final state uncertain','अंतिम स्थिति अनिश्चित');
 };
}
