import {tr as t} from './lab-language.js';

const c=299792458, solarGM=1.3271244e20, critical=Math.sqrt(27)/2;
// Radial fall from rest at infinity, displayed from 5 Schwarzschild radii.
// dr/dτ = -c sqrt(Rs/r). Tidal acceleration spans a radial 2 m baseline.
export function fall(mass,f){
 const rs=2*solarGM*mass/c**2, start=5**1.5;
 const r=(start-(start-1)*f)**(2/3);
 return {rs,r,seconds:2*rs*(start-1)/(3*c),tide:2*c*c/(rs**2*r**3)};
}

// Schwarzschild null geodesic in the orbital plane. u = Rs/r,
// u'' + u = 3u²/2, starting at infinity with u' = Rs/b.
export function ray(b){
 let u=0,v=1/b;
 const path=[],h=.002,g=x=>1.5*x*x-x;
 for(let i=1;i<=12000;i++){
  const a=g(u),w=v+h*a/2,d=g(u+h*v/2),z=v+h*d/2;
  const e=g(u+h*w/2),k=v+h*e,l=g(u+h*z);
  const old=u;
  u+=h*(v+2*w+2*z+k)/6;
  v+=h*(a+2*d+2*e+l)/6;
  if(u<=0)return {path,turn:((i-1+old/(old-u))*h-Math.PI)*180/Math.PI};
  if(u>1/12)path.push([-Math.cos(i*h)/u,-Math.sin(i*h)/u]);
  if(u>=1)return {path,turn:null};
 }
 throw Error('Unresolved critical ray');
}

export function mountHole(root,prev){
 const titles=[t('Horizon radius','क्षितिज की त्रिज्या'),t('Light deflection','प्रकाश का मोड़'),t('Distance from centre','केंद्र से दूरी'),t('Tidal pull across 2 m','2 मीटर में त्वरण का अंतर')];
 root.insertAdjacentHTML('beforeend',`<section class="lab-panel atlas-surface" id="black-hole-lab">
 <span class="kicker">03 / SCHWARZSCHILD</span><h3>${t('Black hole simulator','ब्लैक होल सिम्युलेटर')}</h3>
 <div class="layout"><div>
 <canvas width="960" height="600" role="img" aria-label="${t('Light bending and radial free fall','प्रकाश का मुड़ना और मुक्त पतन')}"></canvas>
 <label>${t('Probe clock','यान की घड़ी')}<output></output><input id="bh-time" type="range" min="0" max="1000" value="0"></label>
 <div class="line"><button class="run"></button><button>${t('Reset','रीसेट')}</button></div>
 <p>${t('Speed in c is measured by local hovering observers, with the horizon value shown as a limit. Gold traces a light ray. The dashed circle marks the photon sphere at 1.5 Rₛ. The cyan probe falls toward the black edge at Rₛ.','गति c में स्थानीय स्थिर प्रेक्षक के अनुसार है। क्षितिज पर इसका सीमांत मान दिखता है। सुनहरी रेखा प्रकाश का मार्ग और टूटी रेखा 1.5 Rₛ पर फोटॉन गोला दिखाती है। नीला यान Rₛ पर काले किनारे की ओर गिरता है।')}</p></div>
 <div><label>${t('Black hole mass','ब्लैक होल का द्रव्यमान')}<select id="bh-mass"><option value="10">10 M☉ · ${t('Stellar','तारकीय')}</option><option value="10000">10,000 M☉</option><option value="4300000">4.3 million M☉ · Sgr A* ≈</option><option value="6500000000">6.5 billion M☉ · M87* ≈</option></select></label>
 <label>${t('Light impact parameter','प्रकाश का प्रारंभिक विचलन')}<output></output><input id="bh-impact" type="range" min=".5" max="4.5" step=".001" value="2.85"></label>
 <div class="line presets"><button>${t('Capture light','प्रकाश को फँसाएँ')}</button><button>${t('Near critical','सीमा के पास')}</button><button>${t('Escape','पलायन')}</button></div>
 <div class="readings">${titles.map(x=>'<div>'+x+'<strong></strong></div>').join('')}</div>
 <p>${t('Below 2.59808 Rₛ the incoming ray crosses the horizon. Increase the offset to let it escape.','2.59808 Rₛ से कम विचलन पर किरण क्षितिज पार करती है। विचलन बढ़ाकर इसे बाहर निकलते देखें।')}</p></div></div>
 <details><summary>${t('Spaghettification and model limits','ज्वारीय खिंचाव और मॉडल की सीमाएँ')}</summary>
 <p>${t('The nearer end falls faster, stretching the probe lengthwise and squeezing it sideways. Stretch is exaggerated. Compare masses at the same radius in Rₛ. Larger holes have weaker tides at their horizon.','पास वाले सिरे पर अधिक खिंचाव यान को लंबा और पतला करता है। यह प्रभाव बढ़ाकर दिखाया है। समान Rₛ अनुपात पर अधिक भारी ब्लैक होल के क्षितिज पर ज्वारीय असर कम होता है।')}</p>
 <p>${t('Non-rotating vacuum model. The probe began at rest at infinity. Replay covers 5 Rₛ to the horizon in probe time. The diagram shows orbital coordinates. Glow and stars are illustrative.','बिना घूर्णन का निर्वात मॉडल। अनंत पर विराम से गिरते यान की घड़ी पर 5 Rₛ से क्षितिज तक का समय दिखता है। यह कक्षा का आरेख है। चमक और तारे सांकेतिक हैं।')}</p>
 <a class="source-link" href="https://science.nasa.gov/universe/black-holes/anatomy/">NASA · Black hole anatomy ↗</a></details></section>`);
 const box=root.querySelector('#black-hole-lab'),canvas=box.querySelector('canvas'),ctx=canvas.getContext('2d');
 const [time,mass,b]=box.querySelectorAll('input,select'),[clock,impact]=box.querySelectorAll('output');
 const [play,reset,...cases]=box.querySelectorAll('button'),stats=box.querySelectorAll('strong');
 for(const el of [time,mass,b])if(el.id in prev)el.value=prev[el.id];
 const bg=document.createElement('canvas');bg.width=960;bg.height=600;
 const p=bg.getContext('2d'),scale=53;
 const stars=Array.from({length:480},()=>[Math.random()*960,Math.random()*600,Math.random()*1.8]);
 function scene(){
  const light=ray(+b.value);
  impact.textContent=(+b.value).toFixed(3)+' Rₛ';
  stats[1].textContent=light.turn===null?t('Captured','क्षितिज के अंदर'):light.turn.toFixed(2)+'°';
  p.save();p.fillStyle='#030712';p.fillRect(0,0,960,600);
  p.fillStyle='#bddaff99';for(const [x,y,r] of stars)p.fillRect(x,y,r,r);
  p.translate(480,300);
  const glow=p.createRadialGradient(0,0,53,0,0,265);
  for(const [r,col] of [[0,'#fff9cd'],[.02,'#ff9c50'],[.09,'#a44529'],[.33,'#42203588'],[1,'#07173600']])glow.addColorStop(r,col);
  p.fillStyle=glow;p.fillRect(-265,-265,530,530);
  p.strokeStyle='#ffe8c79a';p.setLineDash([6,7]);p.beginPath();p.arc(0,0,79.5,0,7);p.stroke();p.setLineDash([]);
  p.lineWidth=3;p.strokeStyle='#ffe4a0';p.shadowColor='#ff931d';p.shadowBlur=12;p.beginPath();
  for(const [x,y] of light.path)p.lineTo(x*scale,y*scale);
  p.stroke();p.shadowBlur=0;p.fillStyle='black';p.beginPath();p.arc(0,0,53,0,7);p.fill();p.restore();
  draw();
 }
 const fmt=x=>x>=1e5||x<.01?x.toExponential(2):x.toLocaleString('en-US',{maximumFractionDigits:3});
 function draw(){
  const f=time.value/1000,{rs,r,seconds,tide}=fall(+mass.value,f);
  stats[0].textContent=fmt(rs/1000)+' km';
  stats[2].textContent=r.toFixed(3)+' Rₛ';
  stats[3].textContent=fmt(tide)+' m/s²';
  clock.textContent=(seconds<1?(seconds*f*1000).toFixed(3)+' ms':(seconds*f).toFixed(2)+' s');
  ctx.drawImage(bg,0,0);ctx.save();ctx.translate(480,300);ctx.rotate(.64);
  ctx.strokeStyle='#74e4fa88';ctx.setLineDash([4,6]);ctx.beginPath();ctx.moveTo(53,0);ctx.lineTo(265,0);ctx.stroke();
  const stretch=1+Math.min(4,Math.log1p(tide)/3)*(1/r-.2);
  ctx.fillStyle='#8bffff';ctx.shadowColor='#00cfff';ctx.shadowBlur=14;
  ctx.beginPath();ctx.ellipse(r*scale,0,10*stretch,9/Math.sqrt(stretch),0,0,7);ctx.fill();ctx.restore();
  ctx.fillStyle='#b3faff';ctx.font='bold 24px monospace';
  ctx.fillText(f===1?t('Event horizon','घटना क्षितिज'):t('Free fall','मुक्त पतन'),26,565);
  ctx.textAlign='right';ctx.fillText((1/Math.sqrt(r)).toFixed(3)+' c',930,565);ctx.textAlign='left';
 }
 let frame=0,last;
 function pause(){
  cancelAnimationFrame(frame);frame=0;
  play.textContent=+time.value===1000?t('Replay','दोहराएँ'):t('Play','चलाएँ');
 }
 function tick(now){
  time.value=Math.min(1000,(now-last)/10);draw();
  if(+time.value===1000)pause();else frame=requestAnimationFrame(tick);
 }
 play.onclick=()=>{
  if(frame)return pause();
  if(+time.value===1000)time.value=0;
  last=performance.now()-time.value*10;play.textContent=t('Pause','रोकें');frame=requestAnimationFrame(tick);
 };
 time.oninput=()=>{pause();draw()};mass.onchange=draw;b.oninput=scene;
 cases.forEach((el,i)=>el.onclick=()=>{b.value=[2,2.599,3.8][i];scene()});
 reset.onclick=()=>{mass.value=10;time.value=0;b.value=2.85;pause();scene()};
 const observer=new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)pause()});
 observer.observe(box);document.addEventListener('visibilitychange',pause);
 pause();scene();
 return ()=>{pause();observer.disconnect();document.removeEventListener('visibilitychange',pause)};
}
