import {tr} from './lab-language.js';

// Mean radius (km) and body-only GM (km³/s²). Do not include moons.
// https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/gm_de440.tpc
// https://ssd.jpl.nasa.gov/planets/phys_par.html
export const worlds=[
 ['Earth','पृथ्वी',6371.0084,398600.43550702266],['Moon','चंद्रमा',1737.4,4902.80011845755],
 ['Mars','मंगल',3389.50,42828.37362069909],['Mercury','बुध',2439.4,22031.8685514],
 ['Venus','शुक्र',6051.8,324858.592],['Jupiter','बृहस्पति',69911,126686531.9003704],
 ['Saturn','शनि',58232,37931206.23436167],['Uranus','अरुण',25362,5793951.256527211],
 ['Neptune','वरुण',24622,6835103.145462294]
];

// Stumpff S(z) with a series around parabolic motion to avoid cancellation.
export function flightTime(chi,alpha,peri,e,mu){
 const z=alpha*chi**2,w=Math.sqrt(Math.abs(z));
 const S=w<.1 ? 1/6-z/120+z*z/5040-z**3/362880+z**4/39916800 :
  (z>0 ? w-Math.sin(w) : Math.sinh(w)-w)/w**3;
 return (peri*chi+e*chi**3*S)/Math.sqrt(mu);
}

// Universal anomaly measured from periapsis on either conic branch.
export function anomaly(r,alpha,peri,e){
 const s=Math.sqrt(Math.max(0,r-peri)/(2*e));
 const b=Math.sqrt(Math.abs(alpha));
 if(!b)return 2*s;
 return 2*(alpha>0?Math.asin(Math.min(1,b*s)):Math.asinh(b*s))/b;
}

// Invert monotonic orbital time instead of interpolating positions along chords.
export function sampleConic(begin,end,position){
 const at=i=>position(begin+(end-begin)*(i/720));
 const path=Array.from({length:721},(_,i)=>at(i));
 const time=path[720].time;
 function state(seconds){
  if(seconds<=0)return {...path[0],index:0};
  if(seconds>=time)return {...path[720],index:720};
  let lo=0,hi=720;
  for(let j=0;j<10&&hi-lo>1;j++){
   const mid=(hi+lo)>>1;
   if(path[mid].time<seconds)lo=mid;else hi=mid;
  }
  const index=lo;
  for(let j=0;j<30;j++){
   const mid=(hi+lo)/2;
   if(at(mid).time<seconds)lo=mid;else hi=mid;
  }
  return {...at((lo+hi)/2),index};
 }
 return {path,time,state};
}

export function trajectory(radius,mu,height,ratio){
 const start=radius+height,circular=Math.sqrt(mu/start);
 const k=ratio**2,e=Math.abs(k-1),alpha=(2-k)/start;
 const peri=k>=1?start:start*k/(2-k),escape=k>=2,impact=peri<=radius;
 const apo=escape?Infinity:(1+e)/alpha;
 const period=escape||impact?null:2*Math.PI/Math.sqrt(mu*alpha**3);
 const extent=Math.max(start*2.4,radius*4);
 // At low launch speed the starting point is apoapsis.
 const sign=k<1?-1:1;
 const end=period?2*Math.PI/Math.sqrt(alpha):escape?anomaly(extent,alpha,peri,e):
  2*Math.asin(Math.sqrt(Math.min(1,alpha*height/(2*e))))/Math.sqrt(alpha);
 const samples=sampleConic(0,end,chi=>{
  const w=chi*Math.sqrt(Math.abs(alpha));
  const half=alpha===0?chi/2:(escape?Math.sinh(w/2):Math.sin(w/2))/Math.sqrt(Math.abs(alpha));
  const x=start-2*half**2;
  const y=2*half*Math.sqrt(start*k)*(escape?Math.cosh(w/2):Math.cos(w/2));
  const r=Math.hypot(x,y);
  return {x,y,r,speed:Math.sqrt(mu*(2/r-alpha)),time:flightTime(chi,alpha,start,sign*e,mu)};
 });
 return {...samples,period,circular,peri,apo,escape,impact};
}

export function mountOrbitExperiment(root,prev){
 const t=tr;
 root.innerHTML=`<style>
 #orbital-lab{margin:0 0 16px;scroll-margin-top:85px;line-height:1.5}
 #orbital-lab .bench{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(295px,1fr);gap:20px;align-items:center}
 #orbital-lab canvas{width:100%;height:auto;position:static;inset:auto;background:radial-gradient(ellipse at center,#122846,#050914);border-radius:16px}
 #orbital-lab .choices{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}
 #orbital-lab :is(button,select){font:inherit;font-size:14px;color:inherit;background:transparent;cursor:pointer;min-height:42px;border:1px solid var(--line);border-radius:16px;padding:8px 14px;flex:auto}
 #orbital-lab option{background:var(--surface,#111827)}
 #orbital-lab :is(button:hover,button[aria-pressed=true]){border-color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,transparent)}
 #orbital-lab label{display:block;font-size:14px;margin-top:12px}
 #orbital-lab input{display:block;width:100%;height:28px;accent-color:var(--accent);margin:4px 0}
 #orbital-lab output{float:right;font-weight:700}
 #orbital-lab .stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
 #orbital-lab .stats div{border:1px solid var(--line);border-radius:14px;padding:10px;font-size:13px}
 #orbital-lab b{display:block;font-size:clamp(16px,1.4vw,22px);font-variant-numeric:tabular-nums}
 #orbital-lab p,#orbital-lab details{margin:10px 0;font-size:14px}
 #orbital-lab summary{cursor:pointer}
 @media(max-width:800px){#orbital-lab .bench{grid-template-columns:minmax(0,1fr);gap:4px}}
 </style>
 <h3>${t('Orbit simulator','कक्षा सिम्युलेटर')}</h3>
 <div class="bench"><div>
 <canvas width="960" height="640" aria-label="${t('Satellite trajectory viewed from above','ऊपर से उपग्रह का मार्ग')}"></canvas>
 <div class="choices"><button id="orb-run"></button><button id="orb-reset">${t('Reset','रीसेट')}</button>
 <select id="orb-duration" aria-label="${t('Replay duration','रीप्ले का समय')}">${[6,12,24].map(n=>`<option value="${n}">${n} ${t('sec replay','सेकंड रीप्ले')}</option>`).join('')}</select></div>
 <p id="orb-now"></p><label>${t('Flight progress','उड़ान की प्रगति')}<output id="orb-clock"></output><input id="orb-progress" type="range" min="0" max="1000" value="0"></label>
 </div><div>
 <div class="choices"><select id="orb-body" aria-label="${t('Central body','ग्रह या चंद्रमा')}">${worlds.map(([en,hi],i)=>`<option value="${i}">${t(en,hi)}</option>`).join('')}</select></div>
 <label>${t('Starting altitude','शुरुआती ऊँचाई')}<output id="orb-h"></output><input type="range" id="orb-height" min="100" max="40000" step="50" value="400"></label>
 <label>${t('Speed relative to circular orbit','वृत्ताकार गति का प्रतिशत')}<output id="orb-v"></output><input type="range" id="orb-speed" min="50" max="170" value="100"></label>
 <div class="choices">${[55,100,115,145].map((v,i)=>`<button data-speed="${v}">${t(['Slow','Circular','Ellipse','Escape'][i],['धीमी','वृत्ताकार','दीर्घवृत्त','पलायन'][i])}</button>`).join('')}</div>
 <b id="orb-result" role="status"></b><p id="orb-info"></p>
 <div class="stats">${[t('Circular speed','वृत्ताकार गति'),t('Escape speed','पलायन गति'),t('Lowest altitude','न्यूनतम ऊँचाई'),t('Highest altitude','अधिकतम ऊँचाई')].map((name,i)=>`<div>${name}<b id="orb-stat${i}"></b></div>`).join('')}</div>
 </div></div>
 <details><summary>${t('How this experiment works','यह प्रयोग कैसे काम करता है')}</summary>
 <p>${t('The satellite starts moving sideways. Try 100% at 400 km above Earth, then raise speed to 115%. The far side rises while the starting point stays fixed. At √2 times circular speed the orbit opens. The dashed ring marks the initial altitude. Travel time follows Kepler’s equation. The view scales to fit each path.','उपग्रह की शुरुआती गति सतह के समानांतर है। पृथ्वी से 400 किमी ऊपर 100% से शुरू करें, फिर गति 115% करें। शुरुआती बिंदु स्थिर रहेगा और कक्षा का दूसरा सिरा ऊपर जाएगा। वृत्ताकार गति के √2 गुना पर कक्षा खुलती है। बिंदीदार वृत्त शुरुआती ऊँचाई दिखाता है। हर मार्ग के लिए पैमाना बदलता है।')}</p>
 <p>${t('Two-body approximation. No drag, thrust, terrain or third-body forces. Gas giants use a reference radius. Circular speed = √(μ/r).','इस मॉडल में वायुमंडल, इंजन, पहाड़ और अन्य ग्रहों का प्रभाव शामिल नहीं है। गैसीय ग्रहों के लिए संदर्भ त्रिज्या ली गई है। वृत्ताकार गति = √(μ/r)।')}</p>
 <a class="source-link" href="https://ssd.jpl.nasa.gov/planets/phys_par.html">JPL ↗</a></details>`;
 const q=id=>root.querySelector('#orb-'+id);
 for(const key of ['body','height','speed','duration','progress'])q(key).value=prev['orb-'+key]??(key==='duration'?12:q(key).value);
 const canvas=root.querySelector('canvas'),ctx=canvas.getContext('2d');
 const stars=Array.from({length:140},()=>[Math.random()*960,Math.random()*640,Math.random()*2+.5]);
 const img=new Image();
 const presets=root.querySelectorAll('[data-speed]');
 let model,radius,scale,cx,cy,frame,last,running=false,progress=+q('progress').value/1000;
 const km=v=>Math.round(v).toLocaleString('en-IN')+' km';
 const speed=v=>v.toFixed(2)+' km/s';
 const duration=s=>s<3600?(s/60).toFixed(1)+' min':(s/3600).toFixed(2)+' h';
 function draw(){
  const {path,time,impact,escape}=model;
  const elapsed=progress*time;
  const state=model.state(elapsed);
  const x=cx+state.x*scale,y=cy-state.y*scale;
  q('now').textContent=t('Altitude','ऊँचाई')+' · '+km(Math.max(0,state.r-radius))+' · '+speed(state.speed);
  ctx.clearRect(0,0,960,640);ctx.fillStyle='#ffffff77';
  for(const [sx,sy,w] of stars)ctx.fillRect(sx,sy,w,w);
  ctx.lineWidth=2;ctx.strokeStyle='#ffffff66';ctx.setLineDash([6,9]);
  ctx.beginPath();ctx.arc(cx,cy,path[0].r*scale,0,7);ctx.stroke();ctx.setLineDash([]);
  ctx.beginPath();for(const p of path)ctx.lineTo(cx+p.x*scale,cy-p.y*scale);
  ctx.strokeStyle=impact?'#ff906e':escape?'#efc16b':'#67e4ff';ctx.lineWidth=3;ctx.stroke();
  const r=Math.max(5,radius*scale);
  if(img.naturalWidth)ctx.drawImage(img,cx-r,cy-r,2*r,2*r);
  else{ctx.fillStyle='#6497c7';ctx.beginPath();ctx.arc(cx,cy,r,0,7);ctx.fill()}
  ctx.fillStyle='white';ctx.beginPath();ctx.arc(x,y,8,0,7);ctx.fill();
  ctx.beginPath();ctx.arc(x,y,15,0,7);ctx.stroke();
  q('clock').textContent=duration(elapsed)+' / '+duration(time);
 }
 function pause(){
  cancelAnimationFrame(frame);running=false;q('run').textContent=t('Play','चलाएँ');
 }
 function tick(now){
  progress=Math.min(1,progress+(now-last)/(1000*Number(q('duration').value)));last=now;
  q('progress').value=progress*1000;draw();
  if(progress===1)pause();else frame=requestAnimationFrame(tick);
 }
 function update(reset=true){
  pause();if(reset)progress=q('progress').value=0;
  const [name,,r,mu]=worlds[q('body').value],h=+q('height').value,v=+q('speed').value;
  radius=r;
  model=trajectory(r,mu,h,v/100);
  const {path,circular,impact,escape,peri,apo,period}=model;
  const xs=path.map(p=>p.x),ys=path.map(p=>p.y);
  const left=Math.min(-r,...xs),right=Math.max(r,...xs),bottom=Math.min(-r,...ys),top=Math.max(r,...ys);
  scale=Math.min(870/(right-left),560/(top-bottom));cx=480-(left+right)*scale/2;cy=320+(top+bottom)*scale/2;
  const src='assets/'+name.toLowerCase()+'.webp';
  if(img.getAttribute('src')!==src)img.src=src;
  q('h').textContent=km(h);q('v').textContent=v+'% · '+speed(circular*v/100);
  for(const btn of presets)btn.setAttribute('aria-pressed',Number(btn.dataset.speed)===v);
  q('result').textContent=impact?t('Surface crossing','सतह से टकराव'):escape?t('Escape trajectory','पलायन पथ'):v===100?t('Circular orbit','वृत्ताकार कक्षा'):t('Elliptical orbit','दीर्घवृत्ताकार कक्षा');
  q('info').textContent=impact?t('The path reaches the reference surface.','मार्ग संदर्भ सतह तक पहुँचता है।'):escape?t('Replay ends at the edge of the diagram. The spacecraft keeps travelling.','चित्र की सीमा पर रीप्ले रुकता है। यान आगे बढ़ता रहेगा।'):t('Orbital period','परिक्रमा समय')+' · '+duration(period);
  [speed(circular),speed(circular*Math.SQRT2),km(Math.max(0,peri-r)),escape?'∞':km(apo-r)].forEach((value,i)=>q('stat'+i).textContent=value);
  draw();
 }
 img.onload=draw;
 q('run').onclick=()=>{
  if(running)return pause();
  if(progress>=1)progress=0;
  running=true;q('run').textContent=t('Pause','रोकें');last=performance.now();frame=requestAnimationFrame(tick);
 };
 q('progress').oninput=()=>{pause();progress=q('progress').value/1000;draw()};
 for(const key of ['body','height','speed'])q(key).oninput=()=>update();
 for(const btn of presets)btn.onclick=()=>{q('speed').value=btn.dataset.speed;update()};
 q('reset').onclick=()=>{q('body').value=0;q('height').value=400;q('speed').value=100;q('duration').value=12;update()};
 const observer=new IntersectionObserver(([e])=>{if(!e.isIntersecting)pause()});
 observer.observe(canvas);document.addEventListener('visibilitychange',pause);
 update(false);
 return ()=>{pause();observer.disconnect();img.onload=null;document.removeEventListener('visibilitychange',pause)};
}
