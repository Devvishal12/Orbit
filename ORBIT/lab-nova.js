import {tr as t} from './lab-language.js';

// Illustrative single-star tracks. The two mass boundaries are scenario
// selectors, not calibrated predictions of the final core mass.
export function track(m){
 const massive=m>=8,hole=m>=25;
 const end=hole?t('Black hole','ब्लैक होल'):massive?t('Neutron star','न्यूट्रॉन तारा'):t('White dwarf','श्वेत बौना');
 const stages=[
  [t('Birth','जन्म'),t('Gravity compresses a cold cloud of gas and dust. The centre heats up as a protostar forms.','गुरुत्व ठंडी गैस और धूल को समेटता है। केंद्र गर्म होता है और एक आदितारा बनता है।')],
  [t('Fusion','संलयन'),t('Hydrogen nuclei fuse into helium. Pressure balances gravity. A more massive star burns its fuel much faster.','हाइड्रोजन के नाभिक मिलकर हीलियम बनाते हैं। दबाव गुरुत्व को संतुलित करता है। भारी तारे तेज़ी से ईंधन खर्च करते हैं।')],
  [massive?t('Supergiant','महादानव'):t('Red giant','लाल दानव'),t('Core hydrogen runs out. The core contracts and the envelope expands. Helium fusion makes carbon and oxygen.','केंद्र की हाइड्रोजन खत्म होती है। केंद्र सिकुड़ता है और बाहरी परतें फैलती हैं। हीलियम से कार्बन और ऑक्सीजन बनते हैं।')],
  massive?[t('Collapse','पतन'),t('Successive burning stages build an iron-rich core in this example. Fusion can no longer support it. The core collapses in less than a second.','इस उदाहरण में संलयन से लौह-समृद्ध केंद्र बनता है। संलयन इसे सहारा नहीं दे पाता। एक सेकंड से भी कम समय में केंद्र ढहता है।')]:
   [t('Stellar winds','तारकीय पवन'),t('Pulses and winds carry away the envelope, exposing the hot dense core.','स्पंदन और हवाएँ बाहरी परतें उड़ा देती हैं। गर्म सघन केंद्र दिखाई देने लगता है।')],
  massive?[t('Supernova','सुपरनोवा'),t('Neutrino heating can revive the stalled shock. Here it expels gas and newly formed elements at thousands of kilometres per second.','न्यूट्रिनो से मिली ऊर्जा रुकी हुई आघात तरंग को फिर बढ़ा सकती है। यहाँ गैस और नए तत्व हज़ारों किमी प्रति सेकंड से फैलते हैं।')]:
   [t('Nebula','नीहारिका'),t('Ultraviolet light from the exposed core makes the expelled gas glow. This star avoids a core-collapse supernova.','केंद्र की पराबैंगनी किरणें निकली गैस को चमकाती हैं। इस तारे में सुपरनोवा विस्फोट नहीं होता।')],
  [end,hole?t('Some ejecta fall back. In this example the remnant becomes too heavy to resist collapse and forms a black hole.','कुछ पदार्थ वापस गिरता है। इस उदाहरण में अवशेष इतना भारी हो जाता है कि वह ढहकर ब्लैक होल बन जाता है।'):massive?t('A neutron-rich core survives. A typical neutron star packs more than a solar mass into a sphere about 20–25 km across.','न्यूट्रॉन से भरपूर केंद्र बचता है। सामान्यतः 20–25 किमी व्यास के इस तारे में सूर्य से अधिक द्रव्यमान होता है।'):t('Electron degeneracy pressure supports the exposed core. It cools slowly for billions of years.','इलेक्ट्रॉनों का अपभ्रष्टता दबाव केंद्र को सहारा देता है। यह अरबों वर्षों में धीरे-धीरे ठंडा होता है।')]
 ];
 return {massive,hole,end,stages};
}

function artist(canvas){
 const c=canvas.getContext('2d'),tau=2*Math.PI;
 const stars=Array.from({length:550},()=>[Math.random()*960,Math.random()*560,Math.random()**3*2+.4]);
 const dust=Array.from({length:1500},()=>{
  const a=Math.random()*tau,z=Math.random()*2-1,k=Math.sqrt(1-z*z);
  return [Math.cos(a)*k,Math.sin(a)*k,.56+.44*Math.random(),Math.random()*2+.5];
 });
 function glow(r,color){
  const g=c.createRadialGradient(0,0,0,0,0,r);
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
  c.fillStyle=g;c.fillRect(-r,-r,r*2,r*2);
 }
 return (f,{massive,hole},mass)=>{
  c.fillStyle='#030715';c.fillRect(0,0,960,560);
  c.fillStyle='#b6d9ff99';for(const [x,y,w] of stars)c.fillRect(x,y,w,w);
  c.save();c.translate(480,280);
  const ramp=(a,b)=>Math.max(0,Math.min(1,(f-a)/(b-a)));
  const birth=ramp(0,.17),giant=ramp(.34,.51),collapse=ramp(.51,.67),wave=ramp(.67,1);
  const radius=12+((54+mass)*(1-giant)+134*giant)*birth*(1-collapse);
  const hot=mass>3?'#78cfff':'#ffbd57',tone=giant>.45?'#ff5627':hot;
  glow(radius*2.8,tone+'9a');
  const shell=massive?12+wave**.7*326:115+collapse*62+wave*113;
  if(massive&&wave>0){
   glow(460,'#bceeff'+Math.round(245*Math.exp(-wave*11)).toString(16).padStart(2,'0'));
   c.strokeStyle='#97edff';c.globalAlpha=.55*(1-wave);
   for(const w of [24,7,2]){
    c.lineWidth=w;c.beginPath();c.arc(0,0,shell,0,tau);c.stroke();c.globalAlpha*=1.3;
   }
  }
  c.globalAlpha=1;
  if(birth<1||wave||(!massive&&collapse)){
   c.save();c.rotate(f*.8);
   for(const [x,y,v,w] of dust){
    const d=birth<1?340*(1-birth)*v:hole&&v<.7?shell*v*(1-ramp(.85,1)):shell*v;
    c.fillStyle=v>.88?'#7be6ff':w>1.6?'#ff9258':'#ffe6aa';
    c.globalAlpha=birth<1?1-birth:massive?1:collapse*.75;
    c.fillRect(x*d,y*d,w,w);
   }
   c.restore();
  }
  const dark=hole&&f>=.88;
  glow(75,dark?'#ff863b':'#b1eaff');
  const g=c.createRadialGradient(-radius*.22,-radius*.2,0,0,0,radius);
  g.addColorStop(0,'#fffefa');g.addColorStop(.71,collapse===1?'#d5faff':giant>.45?'#ffab38':'#fffbe3');g.addColorStop(1,collapse===1?'#66caff':tone);
  c.fillStyle=dark?'#000':g;c.beginPath();c.arc(0,0,radius,0,tau);c.fill();
  c.restore();
 };
}

const cuts=[0,.17,.34,.51,.67,.88];
export function mountNova(root,prev={}){
 root.insertAdjacentHTML('beforeend',`<section class="lab-panel atlas-surface" id="supernova-lab">
 <span class="kicker">04 / STELLAR EVOLUTION</span><h3>${t('Supernova simulator','सुपरनोवा सिम्युलेटर')}</h3>
 <div class="layout"><div>
 <canvas width="960" height="560" role="img"></canvas>
 <label>${t('Life stages','जीवन के चरण')}<output></output><input id="nova-time" type="range" min="0" max="1000" value="0"></label>
 <div class="line"><button class="run"></button><button>${t('Reset','रीसेट')}</button>
 <select id="nova-speed" aria-label="${t('Playback speed','गति')}"><option value=".25">0.25×</option><option value=".5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option></select></div>
 </div><div>
 <label>${t('Initial stellar mass','शुरुआती तारकीय द्रव्यमान')}<output></output><input id="nova-mass" type="range" min="1" max="40" value="15"></label>
 <div class="line presets"><button>1 M☉</button><button>15 M☉</button><button>35 M☉</button></div>
 <div class="readings"><div>${t('Current stage','वर्तमान चरण')}<strong></strong></div><div>${t('Example remnant','संभावित अवशेष')}<strong></strong></div></div>
 <p style="min-height:6em"></p>
 <div class="line presets">${cuts.map(()=>'<button></button>').join('')}</div>
 </div></div>
 <p>${t('1 M☉ is the Sun’s mass. Stages use different time and size scales. Select any stage to inspect it.','1 M☉ सूर्य का द्रव्यमान है। चरणों में समय और आकार के पैमाने अलग हैं। किसी भी चरण को चुनकर देखें।')}</p>
 <details><summary>${t('How the model chooses an ending','अंत कैसे चुना जाता है')}</summary>
 <p>${t('This single-star illustration uses 8 and 25 solar masses as rough scenario boundaries. Composition, winds, core structure and companions can change the outcome. Some stars collapse directly without a bright explosion.','एकल तारे के इन उदाहरणों में 8 और 25 सौर द्रव्यमान अनुमानित सीमाएँ हैं। संरचना, पवन, केंद्र और साथी तारे परिणाम बदल सकते हैं। कुछ तारे तेज़ विस्फोट के बिना सीधे ढह जाते हैं।')}</p>
 <a class="source-link" href="https://science.nasa.gov/universe/stars/">NASA · Stellar life cycle ↗</a></details></section>`);
 const box=root.querySelector('#supernova-lab'),canvas=box.querySelector('canvas'),paint=artist(canvas);
 const [time,speed,mass]=box.querySelectorAll('input,select');
 for(const el of [time,speed,mass])if(el.id in prev)el.value=prev[el.id];
 const [play,reset,...buttons]=box.querySelectorAll('button'),tabs=buttons.slice(3);
 const [step,value]=box.querySelectorAll('output'),[stage,end]=box.querySelectorAll('strong'),note=box.querySelector('p');
 let model,frame=0,last,pos,index=-1;
 function draw(){
  const f=time.value/1000,i=cuts.filter(x=>x<=f).length-1;
  if(index!==i){
   index=i;step.textContent=(i+1)+' / 6';
   stage.textContent=model.stages[i][0];note.textContent=model.stages[i][1];
   canvas.setAttribute('aria-label',stage.textContent);
   tabs.forEach((el,j)=>el.setAttribute('aria-pressed',String(j===i)));
  }
  paint(f,model,+mass.value);
 }
 function change(){
  model=track(+mass.value);index=-1;
  value.textContent=mass.value+' M☉';end.textContent=model.end;
  tabs.forEach((el,i)=>el.textContent=model.stages[i][0]);draw();
 }
 function stop(){
  cancelAnimationFrame(frame);frame=0;
  play.textContent=+time.value===1000?t('Replay','दोहराएँ'):t('Play','चलाएँ');
 }
 function tick(now){
  pos+=(now-last)*speed.value/18;last=now;time.value=Math.min(1000,pos);draw();
  if(+time.value===1000)stop();else frame=requestAnimationFrame(tick);
 }
 play.onclick=()=>{
  if(frame)return stop();
  if(+time.value===1000)time.value=0;
  pos=+time.value;last=performance.now();play.textContent=t('Pause','रोकें');frame=requestAnimationFrame(tick);
 };
 tabs.forEach((el,i)=>el.onclick=()=>{time.value=500*(cuts[i]+(cuts[i+1]??1));stop();draw()});
 [1,15,35].forEach((m,i)=>buttons[i].onclick=()=>{mass.value=m;change()});
 reset.onclick=()=>{mass.value=15;time.value=0;speed.value=1;stop();change()};
 time.oninput=()=>{stop();draw()};mass.oninput=change;
 const observer=new IntersectionObserver(([e])=>{if(!e.isIntersecting)stop()});
 observer.observe(box);document.addEventListener('visibilitychange',stop);
 stop();change();
 return ()=>{stop();observer.disconnect();document.removeEventListener('visibilitychange',stop)};
}
