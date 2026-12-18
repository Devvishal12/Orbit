import {pairFilm,pairScenario} from './lab-pair.js';
import {body,giantFilm} from './lab-giants.js';
import {impactFilm} from './lab-impact.js';
import {worlds,flightTime,anomaly,sampleConic} from './lab-orbit.js';
import {tr as t} from './lab-language.js';

export function drop(index,height,mass){
 const [,,radius,mu]=worlds[index];
 // Radial free fall from rest. r = r0 cos²(theta).
 const start=radius+height/1000;
 const g=1000*mu/start**2,limit=Math.asin(Math.sqrt(height/(1000*start)));
 const factor=Math.sqrt(start**3/(2*mu));
 const clock=a=>factor*(a+.5*Math.sin(2*a));
 const time=clock(limit),speed=1000*Math.sqrt(2*mu/start)*Math.tan(limit);
 function state(seconds){
  const u=Math.min(1,Math.max(0,seconds/time));
  let a=limit*u;
  for(let i=0;i<3;i++)a-=(clock(a)-u*time)/(2*factor*Math.cos(a)**2);
  const r=start*Math.cos(a)**2;
  return {fallen:1000*start*Math.sin(a)**2,velocity:1000*Math.sqrt(2*mu/start)*Math.tan(a),acceleration:1000*mu/r**2};
 }
 return {g,weight:g*mass,time,speed,energy:.5*mass*speed**2,state};
}

// Relative two-body motion, km and seconds. Keep each body's density fixed
// when changing its mass. Terminate at first contact or the initial distance.
export function encounter(a,b,ma,mb,speed,offset,angle=null){
 const first=body(worlds[a][0],ma),second=body(worlds[b][0],mb);
 const ra=first.radius,rb=second.radius,u=first.mu,v=second.mu,mu=u+v,R=ra+rb;
 const giant=(ra>=rb?first:second).giant;
 const share=v/mu,escape=Math.sqrt(2*mu/R),initial=angle===null?6*R:R+1000;
 // Incoming angle is measured from the inward radius. h = r v sin(theta).
 if(angle!==null)offset=initial/R*Math.sin(angle*Math.PI/180);
 const angular=R*speed*offset,energy=speed**2/2-mu/initial;
 const ecc=Math.sqrt(Math.max(0,1+2*energy*(angular/mu)**2));
 const peri=angular**2/(mu*(1+ecc));
 const hit=peri<=R*(1+1e-13),closest=hit?R:peri;
 const peak=Math.sqrt(2*(energy+mu/closest));
 const joules=.5*(u*share/6.67430e-20)*(peak*1000)**2;
 // Parametric Kepler solution in the centre-of-mass frame. The incoming
 // branch has negative anomaly. A miss includes the exact periapsis.
 const alpha=-2*energy/mu;
 const begin=-anomaly(initial,alpha,peri,ecc);
 const finish=hit?-anomaly(R,alpha,peri,ecc):-begin;
 const elapsed=chi=>flightTime(chi,alpha,peri,ecc,mu);
 const epoch=elapsed(begin);
 function point(chi){
  const b=Math.sqrt(Math.abs(alpha)),w=b*chi/2;
  const half=b?(alpha>0?Math.sin(w):Math.sinh(w))/b:chi/2;
  const x=peri-2*half**2;
  const y=2*half*angular/Math.sqrt(mu)*(alpha>0?Math.cos(w):Math.cosh(w));
  return {x,y};
 }
 const origin=point(begin);
 const rotation=Math.atan2(origin.y,origin.x),cos=Math.cos(rotation),sin=Math.sin(rotation);
 const samples=sampleConic(begin,finish,chi=>{
  const {x,y}=point(chi);
  return {x:x*cos+y*sin,y:y*cos-x*sin,time:elapsed(chi)-epoch,speed:Math.sqrt(2*(energy+mu/Math.hypot(x,y)))};
 });
 const incidence=hit?Math.min(1,angular/(R*peak)):null;
 const grazing=hit&&incidence>Math.max(ra,rb)/R;
 const specific=joules*6.67430e-20/mu;
 // Leinhardt & Stewart 2012, eqs. 23 and 28. Head-on fluid-planet
 // approximation only. Use SI units and the paper's reference density.
 let threshold=null;
 if(hit&&!first.giant&&!second.giant&&angular===0){
  const G=6.67430e-11,rho=1000,gamma=Math.min(u,v)/Math.max(u,v);
  const rc=Math.cbrt(3*(mu*1e9/G)/(4*Math.PI*rho));
  const correction=((1+gamma)**2/(4*gamma))**(2/(3*.36)-1);
  threshold=1.9*(4*Math.PI/5)*rho*G*rc**2*correction;
 }
 // V∞ and the asymptotic deflection apply only to an unbound miss.
 const unbound=energy>1e-10;
  // u and v are GM in km³/s². Convert acceleration to SI before F = ma.
  function pull(distance){
   const a=1000*v/distance**2,b=1000*u/distance**2;
   return {a,b,force:u/6.67430e-20*a,relative:(initial/distance)**2};
  }
 const flyby=hit?null:{
  eccentricity:ecc,closestTime:samples.time/2,
  pull,
  excess:unbound?Math.sqrt(2*energy):null,
  turn:unbound?360/Math.PI*Math.asin(Math.min(1,1/ecc)):null
 };
 return {flyby,pull,initial,threshold,pair:first.giant&&second.giant,giant,peri,incidence,grazing,specific,energy,mu,angular,ra,rb,share,hit,peak,escape,joules,gap:closest-R,...samples,bound:energy<0};
}

// Equal and opposite prescribed impulses at periapsis, in the relative frame.
export function capture(m,mode){
 if(!m.flyby?.turn||!['hold','release'].includes(mode))return m;
 const release=mode==='release',start=m.flyby.closestTime,r=m.peri;
 const e=.45,a=r/(1-e),tau=Math.sqrt(a**3/m.mu);
 const axis=m.path[360],dx=axis.x/r,dy=axis.y/r;
 const loop=sampleConic(0,2*Math.PI,E=>{
  const x=a*(Math.cos(E)-e),y=a*Math.sqrt(1-e*e)*Math.sin(E);
  return {x:x*dx-y*dy,y:x*dy+y*dx,time:tau*(E-e*Math.sin(E)),
   speed:Math.sqrt(m.mu*(2/Math.hypot(x,y)-1/a))};
 });
 const end=start+loop.time;
 const path=m.path.slice(0,360).concat(loop.path.map(p=>({...p,time:start+p.time})));
 if(release)path.push(...m.path.slice(361).map(p=>({...p,time:p.time+loop.time})));
 function state(t){
  if(t<start-1e-8)return m.state(t);
  if(release&&t>=end){
   const p=m.state(t-loop.time);
   return {...p,index:p.index+720,time:t};
  }
  const p=loop.state(t-start);
  return {...p,index:p.index+360,time:t};
 }
 return {...m,path,state,time:release?end+start:end,
  capture:{release,end,period:loop.time,dv:m.peak-loop.path[0].speed}};
}

// r0 = 6R. Solve h = b v0 = rp vp, with vp from conservation of energy.
// Target a surface gap of 0.5R. Allow a positive-energy margin at 6R.
export function flybyPreset(escape,requested){
 const speed=Math.max(requested,Math.ceil(2.1*escape/Math.sqrt(6))/2);
 const k=1.5;
 const offset=Math.round(100*k*Math.sqrt(1+(escape/speed)**2*(1/k-1/6)))/100;
 return {speed,offset};
}

const css=`
#physics-lab{--cyan:#74e4fa;--amber:#ffc181}
#physics-lab section{scroll-margin-top:88px;margin:0 0 20px;line-height:1.55}
#physics-lab .kicker{font:600 12px/2 monospace;color:var(--accent);letter-spacing:.1em}
#physics-lab .layout{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(300px,1fr);gap:clamp(14px,2.5vw,36px);align-items:center}
#physics-lab canvas{display:block;position:static;inset:auto;width:100%;height:auto;border-radius:18px;background:radial-gradient(ellipse at 40% 50%,#152945,#050a16 78%)}
#physics-lab .line{display:flex;gap:9px;align-items:center;flex-wrap:wrap;margin-block:10px}
#physics-lab .line>*{flex:1;min-width:0}
#physics-lab :is(button,select){min-height:44px;padding:8px 12px;max-width:100%;font:inherit;font-size:14px;color:inherit;border:1px solid var(--line);border-radius:12px;background:var(--panel);cursor:pointer}
#physics-lab option{background:var(--panel);color:var(--text)}
#physics-lab select{display:block;width:100%;margin-top:4px}
#physics-lab button:hover,#physics-lab button[aria-pressed=true]{border-color:var(--accent)}
#physics-lab button.run{background:var(--accent,#ffc181);color:#111827;font-weight:700}
#physics-lab label{display:block;font-size:14px;margin:8px 0;min-width:0}
#physics-lab input{display:block;width:100%;margin:3px 0;height:24px;accent-color:var(--accent)}
#physics-lab output{float:right;font-weight:600;font-variant-numeric:tabular-nums}
#physics-lab .readings{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:14px}
#physics-lab .readings div{padding:12px;border:1px solid var(--line);border-radius:14px;font-size:13px;overflow-wrap:anywhere}
#physics-lab strong{display:block;font:600 clamp(16px,1.5vw,22px)/1.5 var(--display);font-variant-numeric:tabular-nums}
#physics-lab .readings div:first-child{border-top:2px solid #47b9d6}
#physics-lab .readings div:nth-child(2){border-top:2px solid #e7984e}
#physics-lab :is(details,p){font-size:14px;margin:12px 0}
#physics-lab details{padding-top:14px;border-top:1px solid var(--line)}
#physics-lab summary{cursor:pointer;font-weight:600}
#physics-lab .presets button{flex:1 1 95px}
@media(max-width:840px){#physics-lab .layout{grid-template-columns:minmax(0,1fr);gap:2px}}
@media(max-width:440px){#physics-lab .playback>*{flex-basis:42%}#physics-lab .readings div{padding:8px}}
`;

function markup(collision){
 const id=collision?'collision':'gravity';
 const title=collision?t('Planet collision simulator','ग्रहों की टक्कर सिम्युलेटर'):t('Gravity simulator','गुरुत्वाकर्षण सिम्युलेटर');
 const slider=(name,label,min,max,step,value)=>`<label>${label}<output id="${id}-${name}-out"></output><input type="range" id="${id}-${name}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
 const select=(name,label,initial)=>`<label>${label}<select id="${id}-${name}">${worlds.map(([en,hi],i)=>`<option value="${i}" ${i===initial?'selected':''}>${t(en,hi)}</option>`).join('')}</select></label>`;
 const presets=collision?t(['Head-on','Grazing','Flyby','Earth + Mars · 1,000 km'],['सीधी','किनारे पर','पास से','पृथ्वी + मंगल · 1,000 km']):t(['Earth / Moon','Mars / Jupiter','Same world'],['पृथ्वी / चंद्रमा','मंगल / बृहस्पति','एक ही ग्रह']);
 return `<section class="lab-panel atlas-surface" id="${id}-lab">
 <span class="kicker">${collision?'02 / TWO-BODY':'01 / FREE FALL'}</span><h3>${title}</h3>
 ${collision?`<div class="line presets"><button id="collision-pair">${t("Jupiter + Saturn","बृहस्पति + शनि")}</button><button id="collision-jovian">${t('Earth → Jupiter','पृथ्वी → बृहस्पति')}</button><button id="collision-rocky">${t('Earth + Mars','पृथ्वी + मंगल')}</button></div>`:''}
 <div class="layout"><div>
 <canvas width="960" height="560" role="img" aria-label="${title}"></canvas>
 ${slider('progress',collision?t('Replay','रीप्ले'):t('Simulated time','सिमुलेशन का समय'),0,1000,1,0)}
 <div class="line playback"><button class="run" id="${id}-run"></button><button id="${id}-reset">${t('Reset','रीसेट')}</button>
 <select id="${id}-rate" aria-label="${t('Playback speed','प्लेबैक गति')}"><option value=".5">0.5×</option><option selected value="1">1×</option><option value="2">2×</option></select></div>
 ${collision?`<label>${t('After contact','टक्कर के बाद')}<select id="collision-mode"><option value="physics">${t('Stop at calculated contact','पहले संपर्क तक गणना')}</option><option value="film">${t('Continue with illustration','सांकेतिक दृश्य भी देखें')}</option></select></label><button id="collision-contact">${t('Jump to impact','टक्कर पर जाएँ')}</button>`:''}
 ${collision?`<div id="collision-gravity" hidden>
 <div>${t('Local escape speed','स्थानीय पलायन वेग')} · <strong id="collision-local"></strong></div>
 <div class="line"><b>${t('Mutual gravity','आपसी गुरुत्वाकर्षण')}</b><button type="button" id="collision-vectors" aria-pressed="true">${t('Force arrows','बल के तीर')}</button></div>
 <div class="readings">
 <div><span id="collision-nameA"></span><strong id="collision-accA"></strong></div>
 <div><span id="collision-nameB"></span><strong id="collision-accB"></strong></div>
 <div>${t('Force on each world','प्रत्येक पर बल')}<strong id="collision-force"></strong></div>
 <div>${t('Pull vs start','शुरुआत की तुलना में बल')}<strong id="collision-factor"></strong></div>
 </div>
 <p>${t('Equal forces, opposite directions. The lighter body accelerates more. Arrow length is illustrative. Halving the centre distance quadruples the pull.','बल बराबर और विपरीत हैं। हल्के पिंड का त्वरण अधिक होता है। तीरों की लंबाई सांकेतिक है। केंद्रों की दूरी आधी होने पर बल चार गुना होता है।')}</p>
 </div>`:''}
 <p id="${id}-insight"></p></div>
 <div><div class="line">${select('a',t('World A','ग्रह A'),0)}${select('b',t('World B','ग्रह B'),collision?5:1)}</div>
 <div class="line presets">${presets.map((name,i)=>`<button data-case="${i}">${name}</button>`).join('')}</div>
 ${collision?`<label>${t('Initial separation','शुरुआती दूरी')}<select id="collision-start"><option value="0">${t('Centres · 6 R','केंद्र · 6 R')}</option><option value="1">${t('Surface gap · 1,000 km','सतहों का अंतर · 1,000 km')}</option></select></label>
 ${slider('angle',t('Angle from head-on','सीधी टक्कर से कोण'),0,89.9,.1,85)}
 <label>${t('Flyby experiment','फ़्लाइबाय प्रयोग')}<select id="collision-capture">
 <option value="off">${t('Gravity only','केवल गुरुत्व')}</option>
 <option value="hold">${t('Capture · brake at closest pass','कक्षा में बाँधें · गति घटाएँ')}</option>
 <option value="release">${t('Temporary · restore speed after one orbit','अस्थायी · एक चक्कर बाद गति लौटाएँ')}</option>
 </select></label><small>${t('Select Flyby first. Speed changes are imposed for this experiment.','पहले फ़्लाइबाय चुनें। गति में बदलाव प्रयोग के लिए दिए जाते हैं।')}</small>`:''}
 ${collision?slider('ma',t('Mass A','द्रव्यमान A'),.25,3,.05,1)+slider('mb',t('Mass B','द्रव्यमान B'),.25,3,.05,1)+slider('speed',t('Relative speed','सापेक्ष गति'),1,90,.5,12)+slider('offset',t('Aim offset','मार्ग का विचलन'),0,4,.01,0):slider('height',t('Drop height','ऊँचाई'),1,1000,1,100)+slider('mass',t('Object mass','वस्तु का द्रव्यमान'),1,250,1,70)}
 <strong role="status" id="${id}-status"></strong><div class="readings" id="${id}-stats"></div></div></div>
 ${collision?`<details><summary>${t('Data & evidence','आँकड़े और वैज्ञानिक स्रोत')}</summary>
 <p>${t('The default gravity-only flyby starts and ends six combined radii apart. The gold dash marks the closest gap. V∞ and the turn between the two asymptotes (2 asin(1/e)) refer to infinity, beyond the replay. A near miss can still cause tidal stripping or capture outside this two-body model.','डिफ़ॉल्ट फ़्लाइबाय की शुरुआत और अंत में केंद्रों की दूरी संयुक्त त्रिज्या की छह गुना है। सुनहरी रेखा न्यूनतम अंतर दिखाती है। V∞ और कुल मोड़ (2 asin(1/e)) अनंत दूरी के लिए हैं। ज्वारीय प्रभाव से वास्तविक रास्ता बदल सकता है।')}</p>
 <p><a class="source-link" href="https://science.nasa.gov/learn/basics-of-space-flight/chapter4-1/">NASA · Gravity assist ↗</a> · <a class="source-link" href="https://orbital-mechanics.space/the-orbit-equation/hyperbolic-trajectories/">Hyperbolic trajectories ↗</a></p>
 <p>${t('Gravity uses individual JPL DE440 GM values. Qᵣ is centre-of-mass kinetic energy divided by total mass. Grazing means sin(angle) exceeds the larger radius divided by the sum of the radii. This geometric test is not a disruption threshold.','गुरुत्व के लिए JPL DE440 के अलग-अलग GM मान हैं। Qᵣ द्रव्यमान केंद्र में गतिज ऊर्जा और कुल द्रव्यमान का अनुपात है। किनारे का संपर्क ज्यामिति से तय होता है, इससे विखंडन तय नहीं होता।')}</p>
 <p>${t('Q* uses the strengthless planet fit (equations 23 and 28, c* = 1.9, μ̄ = 0.36). Shown only for head-on rocky collisions. Composition, spin and internal structure can change the result.','Q* के लिए समीकरण 23 और 28 में c* = 1.9 और μ̄ = 0.36 हैं। अनुमान केवल सीधी चट्टानी टक्कर के लिए है। संरचना और घूर्णन परिणाम बदल सकते हैं।')}</p>
 <p><a class="source-link" href="https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/gm_de440.tpc">DE440 ↗</a> · <a class="source-link" href="https://doi.org/10.1088/0004-637X/745/1/79">Leinhardt &amp; Stewart (2012) ↗</a></p>
 <p>${t('Mean radii and gravitational parameters come from NASA/JPL. Mass is GM divided by G. A multiplier of 1× uses the reference values. The Moon uses lunar GM. Giant planets have no solid landing surface at the displayed radius.','औसत त्रिज्या और GM के मान NASA/JPL के हैं। द्रव्यमान = GM/G। 1× पर मूल मान हैं। चंद्रमा के लिए चंद्र GM लिया गया है। विशाल ग्रहों में दिखाई गई त्रिज्या पर ठोस सतह नहीं है।')}</p>
 <p><a class="source-link" href="https://ssd.jpl.nasa.gov/planets/phys_par.html">JPL · Planet data ↗</a> · <a class="source-link" href="https://ssd.jpl.nasa.gov/astro_par.html">JPL · GM ↗</a> · <a class="source-link" href="https://science.nasa.gov/jupiter/facts/">NASA · Jupiter ↗</a> · <a class="source-link" href="https://www.esa.int/Science_Exploration/Space_Science/Juice/Juice_factsheet">ESA · Juice ↗</a></p>
 <p>${t('Li et al. simulated near-parabolic encounters between planets of one and two Jupiter masses. Direct collisions merged rapidly in those runs. We use binding energy and the unperturbed closest distance to choose an illustration. Neither the final radius nor gas loss is a quantitative prediction for Jupiter and Saturn or ice giants.','Li और सहयोगियों ने बृहस्पति के एक और दो गुना द्रव्यमान वाले ग्रहों की लगभग परवलयाकार मुलाकातों में सीधी टक्कर पर तेज़ विलय पाया। यहाँ ऊर्जा और अनुमानित न्यूनतम दूरी से दृश्य चुना जाता है। अंतिम आकार और गैस की हानि सांकेतिक हैं।')} <a class="source-link" href="https://doi.org/10.1093/mnras/staa3779">Li et al. · MNRAS ↗</a></p>
 <p>${t('The animation is conceptual. The paper below models an impact on young Jupiter, a different scenario from Earth striking Jupiter today.','दृश्य सांकेतिक है। नीचे का शोध शुरुआती बृहस्पति पर टक्कर का मॉडल है। आज की पृथ्वी और बृहस्पति की टक्कर की परिस्थितियाँ अलग हैं।')} <a class="source-link" href="https://www.nature.com/articles/s41586-019-1470-2">Liu et al. · Nature (2019) ↗</a></p></details>`:''}
 <details><summary>${t('Experiment guide & assumptions','प्रयोग की जानकारी और मान्यताएँ')}</summary><p>${collision?
 t('Mass multipliers preserve density. By default the centres start six combined radii apart. Offset is the unbent path’s miss distance in combined radii. Mutual gravity bends both paths around their shared centre of mass. A bound pair may return. The calculated path ends at first contact or when the initial separation is regained. After contact, the replay shows a possible outcome with a changing camera scale. Energy is relative kinetic energy at contact, not an explosion yield. Actual outcomes depend on composition, speed and angle. The animation does not predict the final body or elapsed time.','द्रव्यमान बदलने पर घनत्व स्थिर रहता है। डिफ़ॉल्ट शुरुआती दूरी दोनों त्रिज्याओं के योग की छह गुना है। विचलन इसी योग की इकाइयों में बिना गुरुत्व के मार्ग की न्यूनतम दूरी है। दोनों ग्रह साझा द्रव्यमान केंद्र के चारों ओर मुड़ते हैं। बंधे हुए ग्रह वापस आ सकते हैं। गणना पहले संपर्क या शुरुआती दूरी पर रुकती है। इसके बाद कैमरा पास आता है और एक संभावित परिणाम दिखाता है। ऊर्जा संपर्क पर सापेक्ष गतिज ऊर्जा है। वास्तविक परिणाम संरचना, गति और कोण पर निर्भर है।'):
 t('Drop both objects from rest in vacuum. Double the mass, then repeat. Weight doubles but landing time stays the same. Gravitational force = GMm/r². Acceleration increases as distance r to the centre decreases. A freely falling scale would read zero. Giant planets use a reference level. Air resistance and rotation are excluded.','दोनों वस्तुओं को निर्वात में विराम से गिराएँ। द्रव्यमान दोगुना करने पर भार दोगुना होगा, गिरने का समय समान रहेगा। गुरुत्व बल = GMm/r²। केंद्र की दूरी घटने पर त्वरण बढ़ता है। साथ गिरता तराज़ू शून्य दिखाएगा। विशाल ग्रहों के लिए संदर्भ स्तर है। हवा और घूर्णन शामिल नहीं हैं।')}</p><a class="source-link" href="https://ssd.jpl.nasa.gov/planets/phys_par.html">NASA / JPL ↗</a></details></section>`;
}

function mount(root,collision,prev){
 const id=collision?'collision':'gravity',q=name=>root.querySelector('#'+id+'-'+name);
 const canvas=root.querySelector('canvas'),c=canvas.getContext('2d');
 const controls=[...root.querySelectorAll('input,select')];
 const defaults=controls.map(el=>el.value);
 for(const el of controls)if(el.id in prev)el.value=prev[el.id];
 const val=name=>Number(q(name).value),out=(name,text)=>q(name+'-out').textContent=text;
 const run=q('run'),progress=q('progress'),clock=q('progress-out');
 const unit=n=>n.toLocaleString('en-IN',{maximumFractionDigits:2});
 const images=[new Image(),new Image()];
 const colors=['#74e4fa','#ffc181'];
 const stars=Array.from({length:95},()=>[Math.random()*960,72+Math.random()*410,Math.random()*1.8+.5]);
 let contact=1,checkpoint=1;
 let frame,playing=false,last,fraction=val('progress')/1000,duration,paint;
 function dot(x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
 }
 function label(x,y,text,color='white',size=26){
  c.font='600 '+size+'px sans-serif';c.textAlign='center';c.fillStyle=color;c.fillText(text,x,y,440);
 }
 function planet(i,x,y,r){
  const img=images[i];
  c.save();c.beginPath();c.arc(x,y,r,0,7);c.clip();
  if(img.complete&&img.naturalWidth){
   // Remove transparent padding in the local WebP artwork at the contact boundary.
   const size=collision?r*150/(img.src.endsWith('saturn.webp')?101:140):r;
   c.drawImage(img,x-size,y-size,size*2,size*2);
  }
  else dot(x,y,r,colors[i]);
  c.restore();
 }
 function stats(rows){
  q('stats').innerHTML=rows.map(([title,value])=>`<div>${title}<strong>${value}</strong></div>`).join('');
 }
 function gravity(a,b){
  const h=val('height'),mass=val('mass'),drops=[a,b].map(i=>drop(i,h,mass));
  duration=Math.max(...drops.map(d=>d.time));
  out('height',h+' m');out('mass',mass+' kg');
  const diff=drops[0].time-drops[1].time;
  q('status').textContent=Math.abs(diff)<1e-9?t('Simultaneous landing','एक साथ उतरेंगे'):
   (diff<0?'A':'B')+t(' lands first by ',' पहले पहुँचेगा · ')+(Math.abs(diff)<.01?unit(Math.abs(diff)*1000)+' ms':unit(Math.abs(diff))+' s');
  q('insight').textContent=t('Same height, same mass, no air. Drag the timeline to compare speeds before landing.','समान ऊँचाई और द्रव्यमान, बिना हवा के। गिरते समय गति देखने के लिए टाइमलाइन खिसकाएँ।');
  stats(drops.map((d,i)=>[i?'B · g₀':'A · g₀',d.g.toFixed(4)+' m/s²']).concat(...[
   [t('Initial force','आरंभिक बल'),d=>unit(d.weight)+' N'],[t('Landing','गिरने का समय'),d=>unit(d.time)+' s'],[t('Impact speed','अंतिम गति'),d=>unit(d.speed)+' m/s']
  ].map(([title,fn])=>drops.map((d,i)=>[(i?'B · ':'A · ')+title,fn(d)]))));
  return elapsed=>{
   drops.forEach(({g,time},i)=>{
    const u=Math.min(time,elapsed),state=drops[i].state(u);
    const x=240+i*480,color=colors[i],y=116+277*state.fallen/h;
    label(x,52,(i?'B  /  ':'A  /  ')+t(...worlds[i?b:a]),color,32);
    c.strokeStyle='#ffffff38';c.lineWidth=2;c.beginPath();c.moveTo(x,93);c.lineTo(x,410);c.stroke();
    for(let j=0;j<=5;j++){
     const line=116+277*j/5;
     c.fillStyle='#ffffff50';c.fillRect(x-100,line,15,2);
     label(x-160,line+7,unit(h*(5-j)/5)+' m','#bdcadc',20);
    }
    planet(i,x,628,218);
    c.fillStyle='#0209178a';c.fillRect(x-215,436,430,124);
    label(x,482,elapsed>=time?t('Landed','पहुँचा'):unit(state.velocity)+' m/s',color,30);
    label(x,525,'g = '+state.acceleration.toFixed(4)+' m/s²','#fff');
    c.fillStyle=color;c.fillRect(x-2,116,4,y-116);
    dot(x,y,17,color);dot(x-4,y-4,6,'white');
   });
  };
 }
 function collisionScene(a,b){
  const close=val('start')===1;
  q('speed').min=close?0:1;
  if(!close&&val('speed')<1)q('speed').value=1;
  const speed=val('speed'),offset=val('offset');
  q('angle').parentElement.style.display=close?'':'none';
  q('offset').parentElement.style.display=close?'none':'';
  out('angle',val('angle')+'°');
  const m=capture(encounter(a,b,val('ma'),val('mb'),speed,offset,close?val('angle'):null),q('capture').value);
  const cap=m.capture,local=q('local');
  const {path,ra,rb,share,hit}=m;
  duration=m.time;
  const illustrate=hit&&q('mode').value==='film';
  contact=illustrate ? .55 : 1;
  q('mode').disabled=!hit;
  checkpoint=hit?contact:m.flyby.closestTime/duration;
  q('gravity').hidden=hit&&!close;
  const vectors=q('vectors'),accA=q('accA'),accB=q('accB'),force=q('force'),factor=q('factor');
  const accel=value=>Number(value.toPrecision(4))+' m/s²';
  q('nameA').textContent='A · '+t(...worlds[a])+t(' acceleration',' का त्वरण');
  q('nameB').textContent='B · '+t(...worlds[b])+t(' acceleration',' का त्वरण');
  q('mode').parentElement.hidden=!hit;
  q('contact').textContent=!hit?t('Closest approach','निकटतम बिंदु'):illustrate?t('Jump to impact','टक्कर पर जाएँ'):t('Show contact','संपर्क देखें');
  out('ma',unit(val('ma'))+'×');out('mb',unit(val('mb'))+'×');
  out('speed',unit(speed)+' km/s');out('offset',unit(offset)+' R');
  q('status').textContent=hit?t('Contact predicted','टक्कर होगी'):m.bound?t('Bound orbit · no contact','बंधी कक्षा · टक्कर नहीं'):t('Flyby · no contact','पास से गुज़रेंगे');
  q('insight').textContent=t('The cross marks the centre of mass. R is the sum of both radii. Try the flyby preset, then lower the speed to see gravitational focusing.','क्रॉस साझा द्रव्यमान केंद्र है। R दोनों त्रिज्याओं का योग है। पास से गुजरने वाला विकल्प चुनकर गति घटाएँ और देखें कि गुरुत्व कैसे रास्ता मोड़ता है।');
  stats([[hit?t('Contact speed','टक्कर की गति'):t('Peak speed','अधिकतम गति'),unit(m.peak)+' km/s'],
   [t('Minimum gap','न्यूनतम अंतर'),unit(m.gap)+' km'],
   [hit?t('Mutual escape at contact','संपर्क पर पलायन वेग'):t('Escape at closest approach','निकटतम बिंदु पर पलायन वेग'),unit(hit?m.escape:Math.sqrt(2*m.mu/m.peri))+' km/s'],
   [hit?t('Contact energy','टक्कर की ऊर्जा'):t('Closest approach energy','निकटतम बिंदु पर ऊर्जा'),m.joules.toExponential(2)+' J']]);
  const factors=[-share,1-share],radii=[ra,rb];
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const p of path)factors.forEach((k,i)=>{
   left=Math.min(left,p.x*k-radii[i]);right=Math.max(right,p.x*k+radii[i]);
   top=Math.min(top,-p.y*k-radii[i]);bottom=Math.max(bottom,-p.y*k+radii[i]);
  });
  const scale=Math.min(868/(right-left),360/(bottom-top));
  const cx=480-(left+right)*scale/2,cy=276-(top+bottom)*scale/2;
  const scenario=illustrate&&m.pair?pairScenario(m):null;
  const disruption=m.threshold!==null&&m.specific>=m.threshold;
  const uncertainRock=hit&&!m.giant&&(disruption||m.grazing||(!m.bound&&!m.threshold));
  const renderer=scenario?pairFilm:m.giant?giantFilm:impactFilm;
  const film=illustrate?renderer(c,m,scale,cx,cy,planet,scenario):null;
  if(hit)q('insight').textContent=t('After contact, watch an illustrative merger. Real collisions can also scatter material or leave two survivors.','टक्कर के बाद विलय का एक सांकेतिक दृश्य देखें। वास्तविक टक्कर में मलबा बिखर सकता है या दोनों ग्रह अलग रह सकते हैं।');
  const ratio=Math.max(share,1-share)/Math.min(share,1-share);
  const larger=t(...worlds[ra>=rb?a:b]),smaller=t(...worlds[ra>=rb?b:a]);
  const skim=m.grazing;
  if(scenario){
   q('status').textContent=scenario.title;
   q('insight').textContent=scenario.note;
  }else if(m.giant&&hit){
   q('status').textContent=skim?t('Grazing atmospheric encounter','वायुमंडल के किनारे से टक्कर'):t('Atmospheric entry','वायुमंडल में प्रवेश');
   q('insight').textContent=skim?t('The outer layers overlap. Drag and mass loss determine whether the bodies separate.','बाहरी परतों का संपर्क होता है। आगे का रास्ता घर्षण और पदार्थ की हानि पर निर्भर है।'):
    ratio>10&&!body(worlds[ra<rb?a:b][0],1).giant?
     t(smaller+' enters the atmosphere of '+larger+'. Shock heating, compression and drag can break up the incoming planet. The depth of disruption is uncertain.',smaller+' का '+larger+' के वायुमंडल में प्रवेश। दबाव, घर्षण और गर्मी से आने वाला ग्रह टूट सकता है। सटीक गहराई अनिश्चित है।'):
     t('The envelopes interact. A merger, stripping or separation depends on the internal structure and impact angle.','बाहरी परतें टकराती हैं। विलय, पदार्थ की हानि या अलगाव ग्रहों की बनावट और टक्कर के कोण पर निर्भर हैं।');
  }
  if(hit&&!illustrate){
   q('status').textContent=m.grazing?t('Grazing contact','किनारे पर संपर्क'):t('Direct contact','सीधा संपर्क');
   q('insight').textContent=t('Calculation ends when the reference spheres touch. The initial orbital energy alone cannot determine merger, breakup or survival. Choose the illustration to explore a possible outcome.','गणना दोनों संदर्भ गोलों के पहले संपर्क तक है। केवल आरंभिक कक्षीय ऊर्जा से विलय या विखंडन तय नहीं होता। संभावित दृश्य देखने के लिए सांकेतिक विकल्प चुनें।');
  }
  if(hit&&!m.giant&&m.threshold){
   const qRatio=m.specific/m.threshold;
   q('insight').textContent=t('Head-on scaling · Qᵣ / Q* = '+qRatio.toFixed(2)+'. At 1, the largest remnant is estimated to hold half the combined mass. The threshold is approximate, not a sharp boundary.', 'सीधी टक्कर · Qᵣ / Q* = '+qRatio.toFixed(2)+'। अनुपात 1 पर सबसे बड़े अवशेष में लगभग आधा कुल द्रव्यमान रहता है। यह अनुमानित सीमा है।');
  }else if(illustrate&&uncertainRock){
   q('insight').textContent=t('The illustration ends at ejecta formation. The fate of the remaining bodies is unresolved.','दृश्य मलबा फैलने पर रुकता है। शेष पिंडों का भविष्य अनिश्चित है।');
  }
  const extra=(key,value)=>{const row=document.createElement('div'),num=document.createElement('strong');num.textContent=value;row.append(key,num);q('stats').append(row)};
  if(m.flyby){
   const f=m.flyby;
   q('status').textContent=f.turn!==null?t('Hyperbolic flyby','अतिपरवलयिक फ़्लाइबाय'):Math.abs(m.energy)<1e-10?t('Parabolic passage','परवलयिक मार्ग'):t('Bound orbit · return expected','बंधी कक्षा · फिर लौटेंगे');
   q('insight').textContent=t('Closest approach is halfway through the replay. Both bodies speed up together on approach. At the original separation their relative speed returns to ','रीप्ले के बीच में दोनों सबसे पास आते हैं। नज़दीक आने पर सापेक्ष गति बढ़ती है और शुरुआती दूरी पर वापस होती है ')+unit(speed)+' km/s. '+t('Tides, gas drag and other bodies are excluded.','ज्वार, गैस का घर्षण और अन्य पिंड शामिल नहीं हैं।');
   extra(t('Centre distance at closest pass','केंद्रों की न्यूनतम दूरी'),unit(m.peri)+' km');
   extra(t('Time to closest approach','निकटतम बिंदु तक समय'),unit(f.closestTime/60)+' min');
   extra(t('Eccentricity','उत्केन्द्रता'),f.eccentricity.toFixed(5));
   if(!cap)extra(t('Entry & exit speed','आने और जाने की गति'),unit(speed)+' km/s');
   if(f.turn!==null&&!cap){
    extra(t('Relative speed at infinity','अनंत दूरी पर सापेक्ष गति'),unit(f.excess)+' km/s');
    extra(t('Full asymptotic turn','अनंत दूरी तक कुल मोड़'),f.turn.toFixed(2)+'°');
   }
  }
  if(cap){
   q('status').textContent=cap.release?t('Temporary capture → escape','अस्थायी कक्षा → पलायन'):t('Captured · repeating ellipse','बंधी हुई दीर्घवृत्ताकार कक्षा');
   q('insight').textContent=t('At closest approach an imposed speed reduction creates an ellipse (e = 0.45). ','निकटतम बिंदु पर गति घटाकर दीर्घवृत्त बनाया गया है (e = 0.45)। ')+(cap.release?t('A second impulse restores the original speed after one orbit.','एक चक्कर बाद फिर गति बढ़ाकर ग्रह अलग होते हैं।'):t('Replay shows one orbit. Without further forces the orbit repeats.','एक चक्कर दिखाया है। बाहरी बल के बिना कक्षा दोहराती रहेगी।'));
   extra(t('Relative speed reduction','सापेक्ष गति में कमी'),unit(cap.dv)+' km/s');
   extra(t('Orbital period','परिक्रमा समय'),unit(cap.period/60)+' min');
  }else if(q('capture').value!=='off'){
   q('insight').textContent+=' '+t('No impulse applied. Select Flyby for an unbound miss.','गति नहीं बदली। खुले मार्ग के लिए फ़्लाइबाय चुनें।');
  }
  const small=share>.5?0:1,roche=2.44*radii[small]*Math.cbrt(ratio);
  const tides=!hit&&ratio>=10&&m.peri<roche;
  if(!hit&&ratio>=10)extra(t('Fluid Roche estimate','अनुमानित रोश सीमा'),unit(roche)+' km');
  if(tides)q('insight').textContent+=' '+t('Possible tidal stripping. Stretch and debris are illustrative. The orbit assumes intact masses.','ज्वारीय टूटन संभव है। खिंचाव और मलबा सांकेतिक हैं। गणना में द्रव्यमान स्थिर हैं।');
  if(close){
   extra(t('Initial gap','शुरुआती अंतर'),'1,000 km');
   extra(t('Initial centre distance','केंद्रों की शुरुआती दूरी'),unit(m.initial)+' km');
   if(hit)extra(t('Time to contact','टक्कर तक समय'),unit(m.time)+' s');
   q('insight').textContent=t('0° aims directly inward. Near 90° the motion is mostly sideways. At this distance tides can deform the planets. Contact assumes spherical bodies. ','0° पर दोनों सीधे पास आते हैं। 90° के करीब गति अधिकतर बगल की ओर है। ज्वारीय बल ग्रहों का आकार बदल सकते हैं। गणना दोनों को गोल मानती है। ')+q('insight').textContent;
  }
  extra(t('Mass ratio · heavier / lighter','द्रव्यमान अनुपात · भारी / हल्का'),unit(ratio)+' : 1');
  extra(t('Mean radii · A / B','औसत त्रिज्या · A / B'),unit(Math.round(ra))+' / '+unit(Math.round(rb))+' km');
  if(hit)extra(t('Contact / escape speed','संपर्क / पलायन गति'),(m.peak/m.escape).toFixed(3)+'×');
  if(hit)extra(t('Angle from head-on','सीधी टक्कर से कोण'),unit(Math.asin(Math.min(1,m.incidence))*180/Math.PI)+'°');
  extra(t('Initial orbit','आरंभिक कक्षा'),Math.abs(m.energy)<1e-10?t('Parabolic','परवलय'):m.bound?t('Bound','बंधी हुई'):t('Unbound','अबंधित'));
  if(m.threshold)extra(t('Disruption scale Q*','विखंडन सीमा Q*'),m.threshold.toExponential(3)+' J/kg');
  if(hit)extra(t('Specific impact energy Qᵣ','प्रति कुल द्रव्यमान ऊर्जा Qᵣ'),m.specific.toExponential(3)+' J/kg');
  return elapsed=>{
   if(close&&hit)q('gravity').hidden=illustrate&&fraction>=contact;
   if(illustrate&&fraction>=contact){
    const u=(fraction-contact)/(1-contact);
    const stage=film(uncertainRock?u*.37:u);
    if(uncertainRock){
     label(480,45,t('EJECTA SCENARIO','मलबे का उदाहरण'),'#ffc181',24);
     label(480,526,u<.2?t('First contact','पहला संपर्क'):t('Material ejected','मलबा निकल रहा है'),'white',30);
     return;
    }
    if(m.giant){
     label(480,45,scenario?scenario.title:larger+' · '+t('Atmosphere model','वायुमंडल मॉडल'),'#ffc181',24);
     label(480,526,stage,'white',29);
     return;
    }
    const phase=u<.06?t('First contact','पहला संपर्क'):u<.25?t('Fracture','विखंडन'):u<.46?t('Debris expands','मलबा फैल रहा है'):u<.88?t('Reassembly','टुकड़े जुड़ रहे हैं'):t('Merged world','नया संयुक्त ग्रह');
    label(480,45,t('MERGER SCENARIO','विलय का उदाहरण'),'#ffc181',24);
    label(480,526,phase,'white',32);
    return;
   }
   const {x,y,index:lo,speed:currentSpeed}=m.state(elapsed);
   if(!hit||close){
    local.textContent=unit(Math.sqrt(2*m.mu/Math.hypot(x,y)))+" km/s";
    const pull=m.pull(Math.hypot(x,y));
    accA.textContent=accel(pull.a);accB.textContent=accel(pull.b);
    force.textContent=pull.force.toExponential(3)+' N';
    factor.textContent=pull.relative.toFixed(2)+'×';
   }
   if(!hit){
    const closest=path[360];
    c.save();c.setLineDash([6,6]);c.strokeStyle='#ffdc90';c.lineWidth=2;c.beginPath();
    for(const [i,k] of factors.entries()){
     const edge=k+(i===0?ra:-rb)/m.peri;
     c.lineTo(cx+edge*closest.x*scale,cy-edge*closest.y*scale);
    }
    c.stroke();c.restore();
    const phase=cap&&elapsed>=m.flyby.closestTime-1e-8?
     cap.release&&elapsed>=cap.end?t('Released','पलायन'):t('Bound orbit','बंधी कक्षा'):
     Math.abs(fraction-checkpoint)<.001?t('Closest approach','निकटतम बिंदु'):fraction<checkpoint?t('Approaching','पास आते हुए'):t('Receding','दूर जाते हुए');
    label(480,484,phase,'#ffdc90',24);
   }
   factors.forEach((k,i)=>{
    label(240+i*480,50,(i?'B · ':'A · ')+t(...worlds[i?b:a]),colors[i],31);
    c.strokeStyle=colors[i];c.lineWidth=3;c.beginPath();
    path.forEach((point,j)=>{
     c.lineTo(cx+k*point.x*scale,cy-k*point.y*scale);
     if(j===lo){c.stroke();c.globalAlpha=.27;c.beginPath();c.moveTo(cx+k*point.x*scale,cy-k*point.y*scale)}
    });
    c.stroke();c.globalAlpha=1;
    const px=cx+k*x*scale,py=cy-k*y*scale,r=radii[i]*scale;
    const stretch=tides&&small===i?Math.max(0,1-Math.hypot(x,y)/roche):0;
    if(stretch){
     c.save();c.translate(px,py);c.rotate(Math.atan2(-y,x));
     c.fillStyle=colors[i];
     for(let n=1;n<=32;n++){
      const side=n%2?1:-1;
      c.fillRect(side*(r+stretch*n*3),stretch*12*Math.sin(n*7),2,2);
     }
     c.scale(1+stretch,1/(1+stretch));planet(i,0,0,r);c.restore();
    }else planet(i,px,py,r);
   });
   c.fillStyle='#ffffffaa';c.fillRect(cx-9,cy-1,18,2);c.fillRect(cx-1,cy-9,2,18);
   if((!hit||close)&&vectors.getAttribute('aria-pressed')==='true'){
    const d=Math.hypot(x,y);
    const length=Math.min(d*scale*.4,23+46*(hit?ra+rb:m.peri)/d);
    c.save();c.translate(cx,cy);c.rotate(Math.atan2(-y,x));
    c.lineJoin='round';c.lineCap='round';
    factors.forEach((k,i)=>{
     c.save();c.translate(k*d*scale,0);
     if(i)c.rotate(Math.PI);
     c.beginPath();c.moveTo(0,0);c.lineTo(length,0);
     c.moveTo(length-10,-8);c.lineTo(length,0);c.lineTo(length-10,8);
     c.lineWidth=9;c.strokeStyle='#07101ebf';c.stroke();
     c.lineWidth=4;c.strokeStyle=colors[i];c.stroke();c.restore();
    });
    c.restore();
   }
   label(480,526,t('Gap ','अंतर ')+unit(Math.max(0,Math.hypot(x,y)-ra-rb))+' km · '+unit(currentSpeed)+' km/s');
  };
 }
 function draw(){
  c.clearRect(0,0,960,560);c.fillStyle='#ffffff55';
  for(const [x,y,w] of stars)c.fillRect(x,y,w,w);
  const elapsed=duration*Math.min(1,fraction/contact);
  paint(elapsed);
  const divisor=collision?60:1;
  clock.textContent=fraction>contact?t('Illustration','सांकेतिक दृश्य'):unit(elapsed/divisor)+' / '+unit(duration/divisor)+(collision?' min':' s');
 }
 function pause(){
  cancelAnimationFrame(frame);playing=false;
  run.textContent=fraction===1?t('Replay','दोहराएँ'):fraction?t('Resume','आगे चलाएँ'):t('Play','चलाएँ');
 }
 function update(reset=true){
  if(reset)fraction=progress.value=0;
  pause();
  const a=val('a'),b=val('b');
  images.forEach((img,i)=>{
   const src='assets/'+worlds[i?b:a][0].toLowerCase()+'.webp';
   if(img.getAttribute('src')!==src)img.src=src;
  });
  paint=collision?collisionScene(a,b):gravity(a,b);
  draw();
 }
 function tick(now){
  fraction=Math.min(1,fraction+(now-last)*val('rate')*contact/8000);
  last=now;progress.value=fraction*1000;draw();
  if(fraction===1)pause();else frame=requestAnimationFrame(tick);
 }
 run.onclick=()=>{
  if(playing)return pause();
  if(fraction===1)fraction=0;
  playing=true;run.textContent=t('Pause','रोकें');last=performance.now();frame=requestAnimationFrame(tick);
 };
 for(const el of controls)if(el!==progress&&el!==q('rate'))el.oninput=()=>update();
 if(collision)q('mode').oninput=()=>{
  const at=fraction/contact;
  update();
  fraction=Math.min(1,at)*contact;progress.value=1000*fraction;pause();draw();
 };
 if(collision)q('vectors').onclick=()=>{
  const button=q('vectors');
  button.setAttribute('aria-pressed',button.getAttribute('aria-pressed')!=='true');
  draw();
 };
 if(collision)q('contact').onclick=()=>{
  fraction=checkpoint;progress.value=checkpoint*1000;pause();draw();
 };
 progress.oninput=()=>{fraction=progress.value/1000;pause();draw()};
 q('reset').onclick=()=>{controls.forEach((el,i)=>el.value=defaults[i]);update()};
 if(collision)q('pair').onclick=()=>{
  q('start').value=0;q('a').value=5;q('b').value=6;q('ma').value=q('mb').value=1;
  q('speed').value=14;q('offset').value=0;update();
 };
 if(collision)for(const [id,index] of [['jovian',5],['rocky',2]])q(id).onclick=()=>{
  q('start').value=0;q('a').value=0;q('b').value=index;q('ma').value=q('mb').value=1;
  q('speed').value=12;q('offset').value=0;update();
 };
 for(const button of root.querySelectorAll('[data-case]'))button.onclick=()=>{
  const i=Number(button.dataset.case);
  if(collision){
   q('offset').value=0;
   q('start').value=i===3?1:0;
   if(i===3){
    q('a').value=0;q('b').value=2;q('ma').value=q('mb').value=1;
    q('capture').value='off';q('mode').value='physics';
    q('speed').value=5;q('angle').value=85;update();return;
   }
   if(i===0){update();return}
   const m=encounter(val('a'),val('b'),val('ma'),val('mb'),10,0);
   if(i===2){
    const requested=val('speed'),preset=flybyPreset(m.escape,requested);
    q('speed').value=preset.speed;q('offset').value=preset.offset;
    update();
    if(requested!==preset.speed)q('insight').textContent+=' '+t('Flyby preset raised the initial speed from ','खुले मार्ग के लिए शुरुआती गति बढ़ाई गई ')+requested+' → '+preset.speed+' km/s.';
    return;
   }
   q('speed').value=Math.min(90,Math.max(5,Math.round(m.escape*1.45)));
   if(i===1){
    // Aim just inside the grazing limit after allowing for gravitational focusing.
    const critical=Math.sqrt(1+5/6*(m.escape/val('speed'))**2);
    q('offset').value=Math.floor(critical*100)/100;
   }
  }else{
   q('a').value=[0,2,0][i];q('b').value=[1,5,0][i];
  }
  update();
 };
 for(const img of images)img.onload=draw;
 const observer=new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)pause()});
 observer.observe(canvas);document.addEventListener('visibilitychange',pause);
 update(false);
 return ()=>{pause();observer.disconnect();document.removeEventListener('visibilitychange',pause);for(const img of images)img.onload=null};
}
export function mountPhysics(root,prev){
 root.innerHTML='<style>'+css+'</style>'+markup(false)+markup(true);
 const clean=[...root.querySelectorAll('section')].map((section,i)=>mount(section,!!i,prev));
 return ()=>clean.forEach(fn=>fn());
}
