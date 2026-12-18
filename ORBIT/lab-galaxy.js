import {tr as t} from './lab-language.js';

// Relative orbit in kpc and Gyr. Two softened halos with a local drag
// approximation for orbital energy transferred to the halos.
export function orbit(side){
 const path=[],mu=4.4985e-6*2.5e12,dt=.001;
 let x=770,y=0,v=-110*1.0227,w=side*1.0227,merged=-1,first=-1;
 for(let i=0;i<=10000;i++){
  const d=Math.hypot(x,y);
  if(d<3&&Math.hypot(v,w)<240)merged=merged<0?i:merged;
  if(merged>=0)x=y=v=w=0;
  path.push({x,y,d:Math.hypot(x,y)});
  if(first<0&&x*v+y*w>=0)first=i;
  const a=mu/(d*d+50**2)**1.5,drag=1.2/(1+(d/70)**3);
  v-=dt*(x*a+drag*v);w-=dt*(y*a+drag*w);
  x+=dt*v;y+=dt*w;
 }
 return {path,first,merged};
}

function renderer(canvas){
 const c=canvas.getContext('2d');
 const stars=Array.from({length:450},()=>[Math.random()*960,Math.random()*560,Math.random()*1.7+.3]);
 const particles=Array.from({length:2400},(_,i)=>{
  const r=Math.random()**1.6;
  return [r,r*5+(i%2)*Math.PI+(Math.random()-.5)*(.75+1-r),Math.random()-.5,Math.random()*2+.5];
 });
 const colors=['#79d8ff','#ffb47e'];
 return (model,time,counter)=>{
  const i=Math.floor(time),a=model.path[i],b=model.path[Math.min(i+1,10000)];
  const x=a.x+(b.x-a.x)*(time-i),y=a.y+(b.y-a.y)*(time-i),d=Math.hypot(x,y);
  const scale=350/(d+115),angle=d?Math.atan2(y,x):Math.atan2(model.path[model.merged-1].y,model.path[model.merged-1].x);
  const age=Math.max(0,time-model.first),strength=Math.exp(-model.path[model.first].d/80);
  const mix=strength*Math.min(1,age/600),tail=mix*Math.exp(-age/2400);
  c.fillStyle='#030716';c.fillRect(0,0,960,560);
  c.fillStyle='#cbdfff88';for(const [sx,sy,w] of stars)c.fillRect(sx,sy,w,w);
  c.save();c.translate(480,280);c.rotate(-.32);
  c.globalCompositeOperation='lighter';
  for(let j=0;j<2;j++){
   const sign=j?1:-1;
   c.save();c.translate(sign*d*scale/2,0);
   const size=88+scale*18;
   c.rotate((j?.6:-.3)-angle);
   const glow=c.createRadialGradient(0,0,0,0,0,size);
   glow.addColorStop(0,'#fff5dd');glow.addColorStop(.13,colors[j]+'a0');glow.addColorStop(.55,colors[j]+'24');glow.addColorStop(1,colors[j]+'00');
   c.save();c.scale(1,.52+mix*.5);c.fillStyle=glow;c.fillRect(-size,-size,2*size,2*size);c.restore();
   c.fillStyle=colors[j];c.globalAlpha=.65;
   for(const [r,phi,z,w] of particles){
    const theta=phi+sign*time*.002+z*mix*10;
    const stretch=tail*r**3*size*2.8;
    const px=size*r*Math.cos(theta)+stretch*Math.cos(theta*.5);
    const py=size*r*Math.sin(theta)*(.5+mix*.45)+z*size*(.08+mix*.45);
    c.fillRect(px,py,w,w);
   }
   c.restore();
  }
  c.restore();
  c.font='bold 28px monospace';c.fillStyle='#d3f5ff';c.fillText(counter,24,45);
  return d;
 };
}

export function mountGalaxy(root,prev={}){
 root.insertAdjacentHTML('beforeend',`<section class="lab-panel atlas-surface" id="galaxy-lab">
 <span class="kicker">05 / MILKY WAY × ANDROMEDA</span>
 <h3>${t('Galaxy collision simulator','आकाशगंगाओं की टक्कर')}</h3>
 <div class="layout"><div>
 <canvas width="960" height="560" role="img" aria-label="${t('Milky Way and Andromeda','आकाशगंगा और एंड्रोमेडा')}"></canvas>
 <div class="line"><span style="color:var(--cyan)">● Milky Way</span><span style="color:var(--amber)">● Andromeda</span></div>
 <label>${t('Years from now','आज से वर्ष')}<output></output><input id="gal-time" type="range" min="0" max="10000" step="0.000001" value="0"></label>
 <div class="line"><button class="run"></button><button>${t('Reset','रीसेट')}</button>
 <select id="gal-rate" aria-label="${t('Playback speed','गति')}"><option value=".25">0.25×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="5">5×</option></select></div></div>
 <div><label>${t('Sideways speed at the start','शुरुआती पार्श्व गति')}<select id="gal-case"><option value="30">${t('Merger','विलय')} · 30 km/s</option><option value="100">${t('Wide pass','दूर से गुज़रना')} · 100 km/s</option></select></label>
 <div class="readings"><div>${t('Elapsed time','बीता समय')}<strong></strong></div><div>${t('Core separation','केंद्रों की दूरी')}<strong></strong></div></div>
 <h4></h4><p></p>
 <div class="line presets"><button>${t('First pass','पहली मुलाकात')}</button><button></button></div>
 <small>${t('1× advances 250 million years per second. The timeline spans 10 billion years.','1× पर हर सेकंड 250 मिलियन साल बीतते हैं। समयरेखा 10 बिलियन साल की है।')}</small></div></div>
 <details><summary>${t('How the simulation works','गणना का आधार')}</summary>
 <p>${t('These are possible scenarios. A real merger is uncertain. The centres start 770 kpc apart, approaching at 110 km/s. The model assumes a combined mass of 2.5 trillion Suns, softened gravity and approximate drag. Cores within 3 kpc moving below 240 km/s are treated as merged. The camera tracks the pair. Star sizes, rotation and tidal tails are illustrative.','ये संभावित परिदृश्य हैं। वास्तविक विलय अनिश्चित है। केंद्र 770 kpc दूर से 110 km/s पर पास आते हैं। मॉडल में कुल द्रव्यमान 25 खरब सूर्य, केंद्र के पास नरम किया गया गुरुत्व और अनुमानित घर्षण है। 3 kpc के अंदर 240 km/s से कम गति पर विलय माना है। कैमरा साथ घूमता है। आकार, घूर्णन और ज्वारीय धाराएँ सांकेतिक हैं।')}</p></details></section>`);
 const box=root.querySelector('#galaxy-lab'),draw=renderer(box.querySelector('canvas'));
 const [time,rate,mode]=box.querySelectorAll('input,select');
 for(const el of [time,rate,mode])if(el.id in prev)el.value=prev[el.id];
 const [play,reset,first,end]=box.querySelectorAll('button'),[year,gap]=box.querySelectorAll('strong');
 const title=box.querySelector('h4'),note=box.querySelector('p'),elapsed=box.querySelector('output');
 // Timeline units are millions of years. Keep the unit stable until the boundary.
 const formatTime=myr=>myr<1000
  ? Math.floor(myr*100)/100+t(' Million',' मिलियन')
  : Math.floor(myr)/1000+t(' Billion',' बिलियन');
 let model,frame=0,last,phase=-1;
 function update(){
  const now=+time.value,label=formatTime(now),duration=label+t(' years',' वर्ष');
  const distance=draw(model,now,'+'+duration);
  elapsed.textContent='+'+label;
  year.textContent=duration;
  time.setAttribute('aria-valuetext',duration);
  gap.textContent=distance.toFixed(1)+' kpc';
  const next=model.merged>=0&&now>=model.merged?3:now<model.first?0:model.merged<0?1:2;
  if(next===phase)return;
  phase=next;
  title.textContent=t(['Approach','Wide encounter','Tidal tails','Merged galaxy'],['पास आती आकाशगंगाएँ','दूर से मुलाकात','ज्वारीय धाराएँ','नई आकाशगंगा'])[phase];
  note.textContent=t(['Gravity draws the galaxies together. Change the sideways speed to compare their futures.','The galaxies separate after passing. They remain distinct through this simulation.','Uneven gravity pulls streams of stars from the disks. Orbital energy transfers to the surrounding halos.','The cores have joined. The stars mix into a broader remnant. Direct collisions between stars are rare.'],['गुरुत्व दोनों को पास लाता है। पार्श्व गति बदलकर परिणाम देखें।','दोनों पास से गुज़रकर दूर जाती हैं। इस अवधि में वे अलग रहती हैं।','गुरुत्व के अंतर से तारों की धाराएँ खिंचती हैं। कक्षीय ऊर्जा आसपास के प्रभामंडलों में जाती है।','केंद्र मिल गए हैं। तारे नई आकाशगंगा में फैलते हैं। तारों की सीधी टक्कर दुर्लभ है।'])[phase];
 }
 function stop(){
  cancelAnimationFrame(frame);frame=0;
  play.textContent=+time.value===10000?t('Replay','दोहराएँ'):t('Play','चलाएँ');
 }
 function tick(now){
  time.value=Math.min(10000,+time.value+(now-last)*.25*rate.value);last=now;update();
  if(+time.value===10000)stop();else frame=requestAnimationFrame(tick);
 }
 play.onclick=()=>{
  if(frame)return stop();
  if(+time.value===10000)time.value=0;
  last=performance.now();play.textContent=t('Pause','रोकें');frame=requestAnimationFrame(tick);
 };
 function seek(v){time.value=v;stop();update()}
 function load(){
  model=orbit(+mode.value);
  end.textContent=model.merged<0?t('10 billion years','10 बिलियन साल'):t('Merger','विलय');
  seek(time.value);
 }
 first.onclick=()=>seek(model.first);end.onclick=()=>seek(model.merged<0?10000:model.merged);
 reset.onclick=()=>seek(0);time.oninput=()=>seek(time.value);mode.onchange=load;
 const observer=new IntersectionObserver(([e])=>{if(!e.isIntersecting)stop()});
 observer.observe(box);document.addEventListener('visibilitychange',stop);load();
 return ()=>{stop();observer.disconnect();document.removeEventListener('visibilitychange',stop)};
}
