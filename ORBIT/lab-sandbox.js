import {tr as t} from './lab-language.js';
import {AU,initial,simulation,companion,distance} from './sandbox-gravity.js';

const names=['Sun','Mercury','Venus','Earth','Mars','Jupiter','Saturn','Uranus','Neptune','Companion'];
const hindi=['सूर्य','बुध','शुक्र','पृथ्वी','मंगल','बृहस्पति','शनि','अरुण','वरुण','दूसरा तारा'];
const name=i=>t(names[i],hindi[i]);
const colors=['#ffbd54','#beb5a6','#ffdf9a','#56ccff','#ff8355','#ffc391','#f6deab','#8efaff','#739aff','#fff5ce'];
const rel=(a,b)=>a.map((x,k)=>x-b[k]);
const number=new Intl.NumberFormat('en-US',{maximumSignificantDigits:5});
const fmt=x=>number.format(x);

export function mountSandbox(root,prev={}){
 const labels=t(['Earth shift vs original','Distance from Sun','Sun-relative speed','Energy drift','Net gravity','Active bodies'],['मूल पथ से पृथ्वी का अंतर','सूर्य से दूरी','सूर्य के सापेक्ष गति','ऊर्जा की संख्यात्मक त्रुटि','कुल गुरुत्वीय त्वरण','सक्रिय पिंड']);
 root.insertAdjacentHTML('beforeend',`<section class="lab-panel atlas-surface" id="sandbox-lab">
 <span class="kicker">08 / N-BODY</span><h3>Solar System Sandbox</h3>
 <div class="line presets"><button>${t('Original','मूल सिस्टम')}</button><button>${t('Half-mass Sun','आधा सौर द्रव्यमान')}</button><button>${t('No Jupiter','बिना बृहस्पति')}</button><button>${t('Binary stars','दो तारे')}</button></div>
 <div class="layout"><div>
 <canvas width="960" height="680" role="img" aria-label="${t('Top view of simulated solar system','सौर मंडल का ऊपरी दृश्य')}"></canvas>
 <div class="line playback"><button class="run"></button><button>+1 ${t('day','दिन')}</button><button>${t('Restart','फिर से')}</button>
 <select id="sb-rate" aria-label="Days per second"><option value="1">1 d/s</option><option value="30">30 d/s</option><option selected value="120">120 d/s</option><option value="365">365 d/s</option><option value="1000">1000 d/s</option></select></div>
 <div class="line"><label>${t('View radius','दृश्य त्रिज्या')}<select id="sb-zoom">${[1.3,2.2,7,15,36,75,150].map(r=>`<option value="${r}" ${r===7?'selected':''}>${r} AU</option>`).join('')}</select></label>
 <label>${t('Camera','कैमरा')}<select id="sb-focus"><option value="sun">${name(0)}</option><option value="body">${t('Follow selection','चुना पिंड')}</option></select></label></div>
 <p role="status"></p>
 </div><div>
 <label>${t('Select a body or tap it on the map','पिंड चुनें या नक्शे पर टैप करें')}<select id="sb-body"></select></label>
 <label>${t('Mass relative to original','मूल द्रव्यमान से अनुपात')}<output></output><input type="range" id="sb-mass" min=".1" max="5" step=".05" value="1"></label>
 <div class="line"><button></button><button></button></div>
 <label>${t('Second star starting distance','दूसरे तारे की शुरुआती दूरी')}<select id="sb-distance">${[3,8,20,50].map(r=>`<option ${r===8?'selected':''} value="${r}">${r} AU</option>`).join('')}</select></label>
 <div class="readings">${labels.map(l=>`<div>${l}<strong></strong></div>`).join('')}</div>
 <p></p><small>${t('Each edit restarts the experiment from the same initial positions and velocities. The dashed trail shows the original Earth.','हर बदलाव उसी शुरुआती स्थिति और गति से प्रयोग फिर शुरू करता है। टूटी रेखा मूल पृथ्वी का पथ है।')}</small>
 </div></div>
 <details><summary>${t('Physics, scale and limits','भौतिकी, पैमाने और सीमाएँ')}</summary>
 <p>${t('Start at today’s UTC midnight using Astronomy Engine. The Sun and all active bodies accelerate one another in 3D. The top view uses linear distances and enlarged symbols. Earth represents the Earth–Moon barycentre. Shift compares Sun-relative 3D positions at the same time.','आज की UTC मध्यरात्रि पर Astronomy Engine के आँकड़ों से शुरुआत होती है। सूर्य और सभी सक्रिय पिंड एक-दूसरे को तीन आयामों में खींचते हैं। ऊपर से दिखाए गए दृश्य में दूरी रैखिक है और चिह्न बड़े हैं। पृथ्वी का बिंदु पृथ्वी–चंद्रमा का साझा द्रव्यमान केंद्र है। अंतर सूर्य के सापेक्ष मापा जाता है।')}</p>
 <p>${t('Newtonian velocity Verlet with steps up to 3 hours, shortened on close approaches. The companion starts with circular two-body relative velocity. Mass edits keep radii fixed. Contact stops playback. No relativity, tides or individual moons. Long-term results are illustrative.','न्यूटन के नियमों से अधिकतम तीन घंटे के कदम में गणना होती है। पास आने पर कदम घटता है। दूसरा तारा दो-पिंड वृत्तीय गति से शुरू होता है। द्रव्यमान बदलने पर त्रिज्या स्थिर रहती है। संपर्क पर प्रयोग रुकता है। सापेक्षता, ज्वार और अलग चंद्रमा शामिल नहीं हैं।')}</p>
 <a class="source-link" href="https://github.com/cosinekitty/astronomy">Astronomy Engine ↗</a></details></section>`);
 const box=root.querySelector('#sandbox-lab'),canvas=box.querySelector('canvas'),c=canvas.getContext('2d');
 const [original,half,noJupiter,binary,play,step,restart,remove,star]=box.querySelectorAll('button');
 const [rate,zoom,focus,body,mass,dist]=box.querySelectorAll('input,select');
 const [status,summary]=box.querySelectorAll('p'),stats=box.querySelectorAll('strong'),out=box.querySelector('output');
 const epoch=new Date();epoch.setUTCHours(0,0,0,0);
 const dots=Array.from({length:360},()=>[Math.random()*960,Math.random()*680,Math.random()*1.6+.3]);
 const weights=names.map(()=>1),off=new Set([9]);
 let sim,base,frame=0,last,history=[],hits=[],pending=0;
 for(const el of [rate,zoom,focus,dist])if(el.id in prev)el.value=prev[el.id];
 const selected=()=>sim.list.find(b=>b.id===+body.value);
 function draw(){
  const sun=sim.list[0],target=selected(),centre=focus.value==='body'&&target?target:sun;
  const scale=290/+zoom.value;
  const X=p=>480+(p[0]-centre.p[0])*scale,Y=p=>340-(p[1]-centre.p[1])*scale;
  c.fillStyle='#040b1a';c.fillRect(0,0,960,680);c.fillStyle='#bfd6ff77';
  for(const [x,y,r] of dots)c.fillRect(x,y,r,r);
  c.strokeStyle='#709bc12b';c.lineWidth=1;
  for(let i=1;i<=4;i++){c.beginPath();c.arc(480,340,72.5*i,0,7);c.stroke()}
  for(const id of [...sim.list.map(b=>b.id),10]){
   c.beginPath();c.strokeStyle=id===10?'#ffffff90':colors[id]+'af';c.lineWidth=2;
   c.setLineDash(id===10?[5,8]:[]);
   for(const row of history){
    const p=row[id],origin=row[centre.id];
    c.lineTo(480+(p[0]-origin[0])*scale,340-(p[1]-origin[1])*scale);
   }
   c.stroke();
  }
  c.setLineDash([]);hits=[];c.font='20px sans-serif';
  const occupied=[];
  for(const b of [...sim.list].sort((a,b)=>Number(b===target)-Number(a===target))){
   const x=X(b.p),y=Y(b.p),id=b.id,r=[13,4,6,6,5,10,9,7,7,12][id];
   if(x<0||x>960||y<0||y>680)continue;
   hits.push({x,y,id});
   const glow=c.createRadialGradient(x,y,0,x,y,r*4);
   glow.addColorStop(0,colors[id]+'af');glow.addColorStop(1,colors[id]+'00');
   c.fillStyle=glow;c.fillRect(x-r*4,y-r*4,r*8,r*8);
   c.fillStyle=colors[id];c.beginPath();c.arc(x,y,r,0,7);c.fill();
   if(b===target){c.strokeStyle='white';c.beginPath();c.arc(x,y,r+6,0,7);c.stroke()}
   if(!occupied.some(p=>Math.abs(x-p.x)<100&&Math.abs(y-p.y)<26)){
    c.fillText(name(id),Math.min(x+14,845),y-13);occupied.push({x,y});
   }
  }
  c.fillStyle='#ccefff';c.font='23px monospace';
  c.fillText(new Date(+epoch+sim.days*86400000).toISOString().slice(0,10)+' UTC',24,38);
  c.fillText('+'+sim.days.toFixed(1)+' d',686,38);c.fillText(zoom.value+' AU',24,654);
  const earth=sim.list.find(b=>b.id===3);
  stats[0].textContent=earth?fmt(AU*distance(rel(earth.p,sun.p),rel(base.list[3].p,base.list[0].p)))+' km':'—';
  stats[1].textContent=target&&target!==sun?fmt(distance(target.p,sun.p))+' AU':'—';
  stats[2].textContent=target&&target!==sun?fmt(distance(target.v,sun.v)*AU/86400)+' km/s':'—';
  stats[3].textContent=sim.contact?'—':(sim.drift()*100).toExponential(2)+'%';
  stats[4].textContent=target?fmt(Math.hypot(...target.a)*AU*1000/86400**2)+' m/s²':'—';
  stats[5].textContent=sim.list.length;
  status.textContent=sim.contact?t('Contact · ','संपर्क · ')+sim.contact.map(b=>name(b.id)).join(' + '):!target?t('Removed from simulation','प्रयोग से हटाया गया'):!hits.some(p=>p.id===target.id)?t('Outside view · select Follow or zoom out','दृश्य से बाहर · कैमरा बदलें या ज़ूम घटाएँ'):name(target.id)+' · '+weights[target.id]+'×';
 }
 function sample(){
  const row=[];
  for(const b of sim.list)row[b.id]=b.p.slice();
  row[10]=rel(base.list[3].p,base.list[0].p).map((v,k)=>v+row[0][k]);
  history.push(row);if(history.length>700)history.shift();
 }
 function stop(){
  cancelAnimationFrame(frame);frame=0;play.textContent=t('Play','चलाएँ');
 }
 function advance(dt){
  const goal=sim.days+dt;
  for(let n=0;n<32&&sim.days<goal&&!sim.contact;n++){
   sim.advance(Math.min(3,goal-sim.days));
   base.advance(sim.days-base.days);sample();
  }
  draw();
  if(sim.contact){stop();play.disabled=step.disabled=true}
 }
 function tick(now){
  pending+=Math.min(.08,(now-last)/1000)*rate.value;last=now;
  // Keep integration intervals independent of display refresh rate.
  const interval=Math.floor(pending*8)/8;
  if(interval){pending-=interval;advance(interval)}
  if(frame)frame=requestAnimationFrame(tick);
 }
 function select(){
  const id=+body.value;
  mass.value=weights[id];mass.disabled=off.has(id);
  out.textContent=weights[id]+'×';
  remove.disabled=id===0||(!off.has(id)&&sim.list.length===2);
  remove.textContent=off.has(id)?t('Restore','वापस लाएँ'):t('Remove','हटाएँ');
  star.textContent=off.has(9)?t('Add star','तारा जोड़ें'):t('Remove star','तारा हटाएँ');
  star.disabled=!off.has(9)&&sim.list.length===2;
  draw();
 }
 function build(id=+body.value){
  stop();pending=0;history=[];play.disabled=step.disabled=false;
  const list=initial(epoch).filter(b=>!off.has(b.id));
  for(const b of list)b.gm*=weights[b.id];
  if(!off.has(9)){
   const other=companion(list[0],+dist.value);
   other.gm*=weights[9];
   other.v[1]=Math.sqrt((other.gm+list[0].gm)/+dist.value);
   list.push(other);
  }
  sim=simulation(list);base=simulation(initial(epoch));sample();
  body.innerHTML=names.map((_,i)=>`<option value="${i}">${name(i)} · ${off.has(i)?t('off','बंद'):weights[i]+'×'}</option>`).join('');
  body.value=id;
  summary.textContent=names.map((_,i)=>off.has(i)?i===9?'':name(i)+' −':weights[i]!==1||i===9?name(i)+' '+weights[i]+'×':'').filter(Boolean).join(' · ')||t('Original system','मूल सौर मंडल');
  select();
 }
 function preset(kind){
  weights.fill(1);off.clear();off.add(9);focus.value='sun';zoom.value=7;dist.value=8;
  if(kind===1){weights[0]=.5;zoom.value=2.2}
  if(kind===2)off.add(5);
  if(kind===3){off.delete(9);zoom.value=15}
  build([3,0,5,9][kind]);
 }
 function toggle(id){
  if(off.has(id))off.delete(id);else off.add(id);
  if(id===9&&!off.has(id))zoom.value=+dist.value>20?75:+dist.value>8?36:15;
  build(id);
 }
 [original,half,noJupiter,binary].forEach((el,i)=>el.onclick=()=>preset(i));
 remove.onclick=()=>toggle(+body.value);star.onclick=()=>toggle(9);
 dist.onchange=()=>{off.add(9);toggle(9)};
 mass.oninput=()=>{stop();out.textContent=mass.value+'×'};
 mass.onchange=()=>{weights[+body.value]=+mass.value;build()};
 body.onchange=select;zoom.onchange=focus.onchange=draw;
 canvas.onclick=e=>{
  const rect=canvas.getBoundingClientRect();
  const x=(e.clientX-rect.left)*960/rect.width,y=(e.clientY-rect.top)*680/rect.height;
  const d=p=>Math.hypot(p.x-x,p.y-y);
  const hit=hits.sort((a,b)=>d(a)-d(b))[0];
  if(hit&&d(hit)<30){body.value=hit.id;select()}
 };
 play.onclick=()=>{
  if(frame)return stop();
  last=performance.now();play.textContent=t('Pause','रोकें');frame=requestAnimationFrame(tick);
 };
 restart.onclick=()=>build();step.onclick=()=>{stop();advance(1)};
 const observer=new IntersectionObserver(([e])=>{if(!e.isIntersecting)stop()});
 observer.observe(box);document.addEventListener('visibilitychange',stop);
 build(3);
 return ()=>{stop();observer.disconnect();document.removeEventListener('visibilitychange',stop)};
}
