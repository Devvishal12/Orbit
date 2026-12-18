import {tr as t} from './lab-language.js';

// Point mass in a nonrotating Earth frame. SI units, local radial and
// tangential velocities. An idealized two-stage launcher, constant Isp.
const R=6371008.4,mu=3.98600435507e14;
export function flight(payload,turn,power){
 const frames=[];
 let h=0,u=0,v=0,x=0,fuel=400000,upper=100000,sep=null;
 for(let i=0;i<=6000;i++){
  const time=i/10,first=fuel>0,r=R+h,speed=Math.hypot(u,v);
  const pitch=Math.max(-4,90-94*Math.max(0,time-12)/turn);
  const angle=pitch*Math.PI/180,prop=first?fuel:upper;
  const flow=Math.min(prop*10,(first?8000000:1100000)*power/(9.80665*(first?305:365)));
  const thrust=flow*9.80665*(first?305:365);
  const mass=payload+5000+upper+(first?25000+fuel:0);
  const drag=.5*1.225*Math.exp(-h/8200)*speed**2*5;
  if(i%10===0||h<0||!prop)frames.push({time,h:Math.max(0,h),x,speed,pitch,thrust,drag,fuel:fuel+upper,first,escape:Math.sqrt(2*mu/r)});
  if(h<0||!prop)break;
  const a=thrust/(mass-flow*.05),loss=drag/mass/(speed||1);
  const du=a*Math.sin(angle)-mu/r**2+v*v/r-loss*u;
  const dv=a*Math.cos(angle)-u*v/r-loss*v;
  h+=.1*(u+.05*du);x+=.1*(v+.05*dv)*R/r;
  u+=.1*du;v+=.1*dv;
  if(first){
   fuel=Math.max(0,fuel-flow*.1);
   if(!fuel)sep=time+.1;
  }else upper=Math.max(0,upper-flow*.1);
 }
 const r=R+h,energy=(u*u+v*v)/2-mu/r,p=(r*v)**2/mu;
 const peri=p/(1+Math.sqrt(Math.max(0,1+2*energy*p/mu)))-R;
 const result=h<0?'ground':energy>=0&&u>=0?'escape':peri<120000?'return':energy<0?'orbit':'escape';
 return {frames,sep,result,peri};
}

function renderer(canvas){
 const c=canvas.getContext('2d'),stars=Array.from({length:220},()=>[Math.random()*960,Math.random()*470,Math.random()*2]);
 const sky=c.createLinearGradient(0,0,0,506);
 sky.addColorStop(0,'#020515');sky.addColorStop(.77,'#102947');sky.addColorStop(.98,'#3988b1');sky.addColorStop(1,'#aeeaff');
 return (model,s)=>{
  const {frames,sep}=model;
  const range=Math.max(1000,frames.at(-1).x),height=Math.max(100000,...frames.map(p=>p.h))*1.12;
  const X=p=>74+810*p.x/range,Y=p=>494-390*p.h/height;
  c.fillStyle=sky;c.fillRect(0,0,960,506);c.fillStyle='#ffffff99';
  for(const [x,y,w] of stars)c.fillRect(x,y,w,w);
  c.fillStyle='#081524';c.fillRect(0,506,960,54);
  c.font='22px monospace';c.fillStyle='#cfecff';
  c.fillText('T+ '+s.time.toFixed(1)+' s',30,42);
  c.fillText(t('Downrange ','क्षैतिज दूरी ')+(s.x/1000).toFixed(1)+' km',30,542);
  c.fillText(t('Pitch ','झुकाव ')+s.pitch.toFixed(1)+'°',705,542);
  for(const past of [false,true]){
   c.strokeStyle=past?'#6deaff':'#ffffff55';c.lineWidth=3;c.setLineDash(past?[]:[7,8]);c.beginPath();
   for(const p of frames){if(past&&p.time>s.time)break;c.lineTo(X(p),Y(p))}
   c.stroke();
  }
  c.save();c.translate(X(s),Y(s));c.rotate(-s.pitch*Math.PI/180);
  const length=s.first?54:20;
  if(sep!==null&&s.time>=sep&&s.time-sep<24){
   const q=(s.time-sep)/24;c.save();c.translate(-38-110*q,130*q*q);c.rotate(3*q);
   c.fillStyle='#a7bfd4';c.fillRect(-16,-9,32,18);c.restore();
  }
  if(s.thrust&&s.time<frames.at(-1).time){
   const flame=c.createLinearGradient(-length,0,-length-75,0);
   flame.addColorStop(0,'#ffffeb');flame.addColorStop(.4,'#ff9c32');flame.addColorStop(1,'#ff420000');
   c.fillStyle=flame;c.beginPath();c.moveTo(-length,-8);c.lineTo(-length-68-6*Math.sin(s.time*5),0);c.lineTo(-length,8);c.fill();
  }
  c.fillStyle='#ebf6ff';c.beginPath();c.moveTo(-length,-10);c.lineTo(10,-10);c.lineTo(30,0);c.lineTo(10,10);c.lineTo(-length,10);c.fill();
  c.fillStyle='#ff9135';c.fillRect(-18,-10,6,20);c.fillStyle='#214568';c.fillRect(0,-6,8,12);c.restore();
 };
}

export function mountLaunch(root,prev={}){
 const slider=(id,label,min,max,value,step=1)=>`<label>${label}<output></output><input type="range" id="launch-${id}" min="${min}" max="${max}" value="${value}" step="${step}"></label>`;
 const labels=t(['Altitude','Speed','Propellant','Thrust','Air drag','Escape speed'],['ऊँचाई','गति','ईंधन','थ्रस्ट','वायु प्रतिरोध','पलायन गति']);
 root.insertAdjacentHTML('beforeend',`<section class="lab-panel atlas-surface" id="launch-lab">
 <span class="kicker">07 / EARTH ASCENT</span><h3>${t('Spacecraft launch simulator','अंतरिक्ष यान प्रक्षेपण')}</h3>
 <div class="line presets"><button>NASA · Webb</button><button>ISRO · Chandrayaan-3</button><button>${t('Early turn','जल्दी मोड़ें')}</button></div>
 <div class="layout"><div><canvas width="960" height="560" role="img" aria-label="${t('Rocket altitude versus downrange distance','क्षैतिज दूरी और रॉकेट की ऊँचाई')}"></canvas>
 ${slider('time',t('Mission time','मिशन समय'),0,10000,0)}
 <div class="line"><button class="run"></button><button>${t('Reset','रीसेट')}</button><button>${t('Separation','चरण अलग करें')}</button>
 <select id="launch-rate" aria-label="Playback"><option value="1">1×</option><option selected value="20">20×</option><option value="50">50×</option></select></div>
 <strong></strong><p></p></div><div>
 ${slider('payload',t('Payload','पेलोड'),1000,20000,15000,100)}
 ${slider('turn',t('Pitch-over duration','मुड़ने का समय'),90,260,220)}
 ${slider('power',t('Engine throttle','इंजन शक्ति'),85,100,100)}
 <div class="readings">${labels.map(x=>'<div>'+x+'<strong></strong></div>').join('')}</div>
 </div></div>
 <details><summary>${t('Flight model and mission examples','उड़ान मॉडल और मिशन उदाहरण')}</summary>
 <p>${t('Webb and Chandrayaan-3 supply approximate payload masses only. Both ride the same fictional launcher. The early turn preset demonstrates failure. Pitch changes from 90° to −4° above the local horizon after 12 s. The dashed line previews the flight. Axes scale independently.','वेब और चंद्रयान-3 के उदाहरणों में केवल पेलोड का अनुमानित वजन लिया है। दोनों के लिए एक काल्पनिक रॉकेट है। 12 सेकंड बाद कोण स्थानीय क्षितिज से 90° से −4° तक बदलता है। टूटी रेखा अनुमानित रास्ता दिखाती है। दोनों अक्षों के पैमाने अलग हैं।')}</p>
 <p>${t('Two stages carry 400 and 100 tonnes of propellant. Peak thrust is 8 and 1.1 MN. The simulation uses spherical gravity, exponential air density and quadratic drag. Earth rotation, winds and heating are omitted. Orbit requires a predicted perigee of at least 120 km. Replay ends at ground contact or engine cutoff.','दो चरणों में 400 और 100 टन ईंधन है। अधिकतम थ्रस्ट 8 और 1.1 MN है। गुरुत्व, घटता वायु घनत्व और गति के वर्ग पर आधारित प्रतिरोध शामिल हैं। पृथ्वी का घूर्णन, हवा और ताप शामिल नहीं हैं। कक्षा के लिए न्यूनतम ऊँचाई 120 km रखी है। उड़ान सतह पर या इंजन बंद होने पर रुकती है।')}</p>
 <a class="source-link" href="https://science.nasa.gov/mission/webb/">NASA · Webb ↗</a> · <a class="source-link" href="https://www.isro.gov.in/Chandrayaan3_Details.html">ISRO · Chandrayaan-3 ↗</a></details></section>`);
 const box=root.querySelector('#launch-lab'),paint=renderer(box.querySelector('canvas'));
 const [time,rate,payload,turn,power]=box.querySelectorAll('input,select');
 for(const el of [time,rate,payload,turn,power])if(el.id in prev)el.value=prev[el.id];
 const [webb,isro,early,play,reset,stage]=box.querySelectorAll('button');
 const outs=box.querySelectorAll('output'),[status,...stats]=box.querySelectorAll('strong'),note=box.querySelector('p');
 let model,duration,last,frame=0,seconds;
 function render(){
  const a=model.frames[Math.floor(seconds)],b=model.frames[Math.min(model.frames.length-1,Math.floor(seconds)+1)];
  const f=b.time>a.time?(seconds-a.time)/(b.time-a.time):0;
  const s={...a};
  for(const key of ['time','h','x','speed','pitch','drag','escape','fuel'])s[key]+=f*(b[key]-a[key]);
  if(seconds>=duration)Object.assign(s,model.frames.at(-1));
  else if(model.sep!==null&&seconds>=model.sep&&a.first){s.first=false;s.thrust=b.thrust}
  paint(model,s);
  outs[0].textContent='T+ '+seconds.toFixed(1)+' s';
  const readings=[(s.h/1000).toFixed(2)+' km',(s.speed/1000).toFixed(3)+' km/s',(s.fuel/1000).toFixed(1)+' t',(s.thrust/1e6).toFixed(2)+' MN',(s.drag/1000).toFixed(1)+' kN',(s.escape/1000).toFixed(2)+' km/s'];
  stats.forEach((el,i)=>el.textContent=readings[i]);
  status.textContent=seconds>=duration?model.label:s.first?t('Stage 1','पहला चरण'):t('Stage 2','दूसरा चरण');
 }
 function pause(){
  cancelAnimationFrame(frame);frame=0;
  play.textContent=seconds>=duration?t('Replay','दोहराएँ'):seconds?t('Resume','जारी रखें'):t('Launch','प्रक्षेपण');
 }
 function seek(v){seconds=v;time.value=v/duration*10000;pause();render()}
 function load(restore=false){
  model=flight(+payload.value,+turn.value,power.value/100);
  duration=model.frames.at(-1).time;stage.disabled=model.sep===null;
  outs[1].textContent=payload.value+' kg';outs[2].textContent=turn.value+' s';outs[3].textContent=power.value+'%';
  const result={ground:t('Ground impact','ज़मीन से टक्कर'),return:t('Orbit missed','कक्षा नहीं मिली'),escape:t('Escape trajectory','पलायन पथ'),orbit:t('Orbit achieved','कक्षा प्राप्त')};
  note.textContent=t('Prediction · ','अनुमान · ')+result[model.result]+(model.result==='orbit'?t(' · Perigee ',' · न्यूनतम ऊँचाई ')+(model.peri/1000).toFixed(1)+' km':'');
  model.label=result[model.result];
  seek(restore?duration*(time.value/10000):0);
 }
 function tick(now){
  seconds=Math.min(duration,seconds+(now-last)*rate.value/1000);last=now;
  time.value=seconds/duration*10000;render();
  if(seconds>=duration)pause();else frame=requestAnimationFrame(tick);
 }
 play.onclick=()=>{
  if(frame)return pause();
  if(seconds>=duration)seconds=0;
  last=performance.now();play.textContent=t('Pause','रोकें');frame=requestAnimationFrame(tick);
 };
 function preset(m,a){payload.value=m;turn.value=a;power.value=100;load()}
 webb.onclick=()=>preset(6200,220);isro.onclick=()=>preset(3900,220);early.onclick=()=>preset(15000,100);
 reset.onclick=()=>{rate.value=20;preset(15000,220)};
 stage.onclick=()=>seek(Math.min(duration,model.sep+2));
 time.oninput=()=>seek(duration*(time.value/10000));
 for(const el of [payload,turn,power])el.oninput=()=>load();
 const observer=new IntersectionObserver(([e])=>{if(!e.isIntersecting)pause()});
 observer.observe(box);document.addEventListener('visibilitychange',pause);load(true);
 return ()=>{pause();observer.disconnect();document.removeEventListener('visibilitychange',pause)};
}
