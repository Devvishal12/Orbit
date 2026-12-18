import {tr as t} from './lab-language.js';

// SI units. Exponential atmosphere, straight entry, Cd = 1.
// After breakup a spreading cloud increases drag. Peak energy deposition
// marks the illustrative burst height for strongly decelerated entries.
export function impact(world,d,rho,v,angle){
 const sea=world==='sea',earth=world==='earth'||sea;
 const [g,air,H]=earth?[9.81,1.225,8000]:world==='mars'?[3.71,.02,11100]:[1.62,0,1];
 const mass=Math.PI*rho*d**3/6,s=Math.sin(angle*Math.PI/180);
 let speed=v*1000,peak=0,height=0,width=d,broken=false;
 const strength=rho>=7000?5e7:rho<1500?2e5:2e6;
 for(let z=120000;air&&z>0;z-=100){
  const density=air*Math.exp(-z/H);
  if(density*speed**2>strength)broken=true;
  if(broken)width=Math.min(7*d,width+100*Math.sqrt(3.5*density/rho)/s);
  const next=speed*Math.exp(-density*Math.PI*width**2*100/(8*mass*s));
  const loss=speed**2-next**2;
  if(loss>peak){peak=loss;height=z}
  speed=next;
 }
 const burst=height>0&&speed<1000,energy=mass*(v*1000)**2/2,kt=mass*speed**2/8.368e12;
 // Collins, Melosh & Marcus (2005), transient cavity (21) and
 // Earth surface burst (54). Limit blast estimate to local events.
 const cavity=burst?0:(sea?1.365:1.161)*(rho/(sea?1000:2700))**(1/3)*d**.78*speed**.44*g**(-.22)*s**(1/3);
 let blast=0;
 if(world==='earth'&&!burst&&speed>=3000&&kt<1e6){
  let lo=1,hi=10000;
  for(let i=0;i<32;i++){
   const r=(lo+hi)/2;
   if(75000*290/(4*r)*(1+3*(290/r)**1.3)>35000)lo=r;else hi=r;
  }
  blast=hi*Math.cbrt(kt);
 }
 return {mass,energy,burst,height,speed,cavity,blast,sea,air,angle,d};
}

function renderer(canvas){
 const c=canvas.getContext('2d');
 const dust=Array.from({length:430},()=>[Math.random()*2-1,Math.random(),Math.random()*3+.5]);
 function light(x,y,r,color){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,'#fffbdc');g.addColorStop(.24,color);g.addColorStop(1,color+'00');
  c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
 }
 return (m,f)=>{
  const {sea,air,burst}=m,sky=c.createLinearGradient(0,0,0,440);
  sky.addColorStop(0,'#030617');sky.addColorStop(1,!air?'#111324':air<1?'#ac5435':'#24527c');
  c.fillStyle=sky;c.fillRect(0,0,960,560);
  c.fillStyle='#cceaff90';for(const [x,y,w] of dust)c.fillRect(480+x*480,y*350,w*.6,w*.6);
  const u=Math.max(0,(f-.5)*2),x=532,y=burst?420-Math.min(310,m.height/130):420;
  const size=60+24*Math.log10(m.d),wave=sea&&!burst;
  c.fillStyle=sea?'#095581':air<1&&air?'#602f27':'#353342';
  c.beginPath();c.moveTo(0,560);
  for(let i=0;i<=960;i+=3){
   const dx=Math.abs(i-x),q=dx-530*u;
   const bump=wave?Math.sin(i*.1)*2-70*Math.sin(Math.PI*u)*Math.exp(-q*q/1700):
    burst?0:Math.min(1,u*6)*Math.max(0,1-(dx/size)**2)*72;
   c.lineTo(i,420+bump);
  }
  c.lineTo(960,560);c.closePath();c.fill();
  if(f<.5){
   const a=m.angle*Math.PI/180,r=10+Math.log10(m.d)*5;
   c.save();c.translate(x,y);c.rotate(a);c.translate(-(1-2*f)*Math.min(480/Math.cos(a),(y-32)/Math.sin(a)),0);
   if(air){
    const tail=c.createLinearGradient(-280,0,0,0);
    tail.addColorStop(0,'#ff532000');tail.addColorStop(1,'#fff6ac');
    c.fillStyle=tail;c.beginPath();c.moveTo(-280,0);c.lineTo(0,-r);c.lineTo(0,r);c.fill();
    light(0,0,r*3,'#ff792b');
   }
   c.rotate(f*7);c.fillStyle='#89766c';c.beginPath();
   for(let i=0;i<11;i++)c.lineTo(Math.cos(i*.57)*r*(i%2?.8:1),Math.sin(i*.57)*r);
   c.closePath();c.fill();c.restore();return;
  }
  c.save();c.translate(x,y);
  if(air){
   c.strokeStyle='#ffedbd';c.lineWidth=4;c.globalAlpha=1-u;
   c.beginPath();c.arc(0,0,10+620*u**.55,0,Math.PI*2);c.stroke();
  }
  c.globalAlpha=Math.min(1,3*(1-u));
  for(const [vx,vy,w] of dust){
   const h=burst?vy*300*u:vy*1100*u-1000*u*u;
   if(!burst&&h<0)continue;
   c.fillStyle=wave?'#aaeaff':w>2?'#ffc776':'#ff7645';
   c.fillRect(vx*500*u,burst?h*Math.sin(w*13):-h,w,w);
  }
  c.globalAlpha=Math.exp(-5*u);light(0,0,200+size,'#ff8026');c.restore();
 };
}

export function mountAsteroid(root,prev={}){
 const slider=(id,name,min,max,step,value)=>`<label>${name}<output></output><input id="ast-${id}" type="range" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
 root.insertAdjacentHTML('beforeend',`<section class="lab-panel atlas-surface" id="asteroid-lab">
 <span class="kicker">06 / IMPACT</span><h3>${t('Asteroid impact simulator','क्षुद्रग्रह टक्कर सिम्युलेटर')}</h3>
 <div class="line presets"><button>Chelyabinsk</button><button>Chicxulub</button><button>${t('Ocean impact','समुद्र में टक्कर')}</button></div>
 <div class="layout"><div><canvas width="960" height="560" role="img"></canvas>
 ${slider('time',t('Replay','रीप्ले'),0,1000,1,280)}
 <div class="line"><button class="run"></button><button>${t('Reset','रीसेट')}</button><button>${t('Jump to event','घटना देखें')}</button></div>
 <p></p></div><div>
 <div class="line"><label>${t('Target','लक्ष्य')}<select id="ast-world"><option value="earth">Earth · Land</option><option value="sea">Earth · Ocean</option><option value="mars">Mars</option><option value="moon">Moon</option></select></label>
 <label>${t('Material','पदार्थ')}<select id="ast-density"><option value="3000">Rock</option><option value="7800">Iron</option><option value="900">Ice</option></select></label></div>
 ${slider('diameter',t('Diameter','व्यास'),5,15000,1,140)}
 ${slider('speed',t('Entry speed','प्रवेश गति'),11,72,.1,20)}
 ${slider('angle',t('Angle above horizon','क्षितिज से कोण'),15,90,1,45)}
 <div class="readings">${Array.from({length:4},()=>'<div><span></span><strong></strong></div>').join('')}</div></div></div>
 <details><summary>${t('Model and evidence','मॉडल और स्रोत')}</summary>
 <p>${t('Mass follows diameter and density. Entry uses a simplified drag and fragmentation model without ablation. Burst altitude estimates peak energy loss. The 35 kPa area is a rough surface blast footprint for local Earth land impacts only. Ocean waves illustrate displacement. No coastal flooding or tsunami heights are predicted.','व्यास और घनत्व से द्रव्यमान निकलता है। वायुमंडलीय मॉडल में घर्षण और टूटन हैं, द्रव्यमान की हानि नहीं। विस्फोट की ऊँचाई अधिकतम ऊर्जा हानि का अनुमान है। 35 kPa क्षेत्र केवल पृथ्वी पर स्थानीय ज़मीनी धमाके का अनुमान है। समुद्री लहरें सांकेतिक हैं। तटीय बाढ़ या सुनामी की ऊँचाई की भविष्यवाणी नहीं की गई है।')}</p>
 <a class="source-link" href="https://cneos.jpl.nasa.gov/fireballs/">NASA/JPL · Fireballs ↗</a> · <a class="source-link" href="https://impact.ese.ic.ac.uk/static/effects.pdf">Collins et al. · 2005 ↗</a></details></section>`);
 const box=root.querySelector('#asteroid-lab'),canvas=box.querySelector('canvas'),draw=renderer(canvas);
 const [time,world,rho,d,v,angle]=box.querySelectorAll('input,select');
 for(const el of [time,world,rho,d,v,angle])if(el.id in prev)el.value=prev[el.id];
 const [chely,chic,ocean,play,reset,jump]=box.querySelectorAll('button');
 const outs=box.querySelectorAll('output'),cards=box.querySelectorAll('.readings div'),note=box.querySelector('p');
 let frame=0,start,m;
 function render(){
  const f=time.value/1000;
  const phase=f<.5?t('Approach','आगमन'):m.burst?t('Airburst','हवाई विस्फोट'):m.sea?t('Water waves','समुद्री लहरें'):t('Impact','टक्कर');
  outs[0].textContent=phase;canvas.setAttribute('aria-label',phase);draw(m,f);
 }
 function stop(){
  cancelAnimationFrame(frame);frame=0;
  play.textContent=+time.value===1000?t('Replay','दोहराएँ'):t('Play','चलाएँ');
 }
 function update(){
  m=impact(world.value,+d.value,+rho.value,+v.value,+angle.value);
  outs[1].textContent=d.value+' m';outs[2].textContent=v.value+' km/s';outs[3].textContent=angle.value+'°';
  const fmt=n=>Number(n.toPrecision(3)).toLocaleString('en-US',{maximumSignificantDigits:3});
  const kt=m.energy/4.184e12;
  const data=[
   [t('Mass','द्रव्यमान'),m.mass.toExponential(2)+' kg'],
   [t('Entry energy · TNT','प्रवेश ऊर्जा · TNT'),kt>=1000?fmt(kt/1000)+' Mt':fmt(kt)+' kt'],
   m.burst?[t('Burst height','विस्फोट की ऊँचाई'),fmt(m.height/1000)+' km']:
    [m.sea?t('Water cavity','जल गुहा'):t('Transient crater','प्रारंभिक गड्ढा'),m.speed<3000?'—':fmt(m.cavity/1000)+' km'],
   m.blast?[t('Area ≥ 35 kPa','क्षेत्र ≥ 35 kPa'),fmt(Math.PI*(m.blast/1000)**2)+' km²']:
    [t('Entry density','घनत्व'),rho.value+' kg/m³']
  ];
  cards.forEach((card,i)=>{card.firstChild.textContent=data[i][0];card.lastChild.textContent=data[i][1]});
  note.textContent=world.value==='earth'&&+d.value===18&&+v.value===18.6&&+angle.value===18&&+rho.value===3000?
   t('Chelyabinsk example · NASA/JPL estimates 441 kt TNT. Peak brightness was at 23.3 km.','चेल्याबिंस्क उदाहरण · NASA/JPL के अनुसार 441 kt TNT। अधिकतम चमक 23.3 km पर थी।'):
   world.value==='earth'&&+d.value===10000?t('Chicxulub scale · simplified rock target. The original site was a shallow sea.','चिक्सुलूब के आकार का उदाहरण। मूल स्थान उथला समुद्र था। यहाँ चट्टान मानी गई है।'):
   m.burst?t('Most energy is lost in the atmosphere. Fragments may survive.','अधिकांश ऊर्जा वायुमंडल में निकलती है। कुछ टुकड़े बच सकते हैं।'):
   m.sea?t('Illustrative tsunami waves. Local depth and coastlines change the outcome.','सुनामी की सांकेतिक लहरें। गहराई और तट के आकार से परिणाम बदलता है।'):
   t('Crater width estimates the initial cavity before the walls collapse. Playback is illustrative.','गड्ढे का व्यास किनारे ढहने से पहले का अनुमान है। दृश्य सांकेतिक है।');
  stop();render();
 }
 function tick(now){
  time.value=Math.min(1000,(now-start)/10);render();
  if(+time.value===1000)stop();else frame=requestAnimationFrame(tick);
 }
 play.onclick=()=>{
  if(frame)return stop();
  if(+time.value===1000)time.value=0;
  start=performance.now()-time.value*10;play.textContent=t('Pause','रोकें');frame=requestAnimationFrame(tick);
 };
 function preset(target,size,speed,slope){
  world.value=target;d.value=size;v.value=speed;angle.value=slope;rho.value=3000;time.value=0;update();
 }
 chely.onclick=()=>preset('earth',18,18.6,18);
 chic.onclick=()=>preset('earth',10000,20,60);
 ocean.onclick=()=>preset('sea',500,20,45);
 reset.onclick=()=>{time.value=0;stop();render()};
 jump.onclick=()=>{time.value=570;stop();render()};
 time.oninput=()=>{stop();render()};
 for(const el of [world,d,rho,v,angle])el.oninput=update;
 const observer=new IntersectionObserver(([e])=>{if(!e.isIntersecting)stop()});
 observer.observe(box);document.addEventListener('visibilitychange',stop);update();
 return ()=>{stop();observer.disconnect();document.removeEventListener('visibilitychange',stop)};
}
