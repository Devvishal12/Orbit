import {barycentre,orbit,strongest} from './sandbox-analysis.js';
import {tr as t} from './lab-language.js';
import {fieldAt,tides,extraBody,predictImpact,aim,AU,initial,simulation,companion,distance} from './sandbox-gravity.js';

const names=['Sun','Mercury','Venus','Earth','Mars','Jupiter','Saturn','Uranus','Neptune','Companion','Custom','Black hole'];
const hindi=['सूर्य','बुध','शुक्र','पृथ्वी','मंगल','बृहस्पति','शनि','अरुण','वरुण','दूसरा तारा','नया ग्रह','ब्लैक होल'];
const name=i=>t(names[i],hindi[i]);
const colors=['#ffbd54','#beb5a6','#ffdf9a','#56ccff','#ff8355','#ffc391','#f6deab','#8efaff','#739aff','#fff5ce','#79f5aa','#cf97ff'];
const rel=(a,b)=>a.map((x,k)=>x-b[k]);
const number=new Intl.NumberFormat('en-US',{maximumSignificantDigits:5});
const fmt=x=>number.format(x);

const outcome=mode=>({
 absorb:t('Absorption','अवशोषण'),merge:t('Merger','विलय'),skim:t('Hit and run','टकराकर अलग'),
 break:t('Disruption','विखंडन'),erode:t('Partial breakup','आंशिक टूटन'),strip:t('Gas loss','गैस का नुकसान')
})[mode];
// The close-up illustrates the event. The main map integrates the massive fragments.
function impactFilm(c,event,u){
 const gas=[event.id,event.lost].some(i=>i===0||(i>=5&&i<=9));
 c.save();c.translate(758,500);
 c.fillStyle='#040917f5';c.fillRect(-190,-146,380,292);
 c.strokeStyle='#476077';c.strokeRect(-190,-146,380,292);
 c.beginPath();c.rect(-189,-145,378,290);c.clip();
 function orb(x,r,color){
  const g=c.createRadialGradient(x-r*.4,-r*.45,0,x,0,r);
  g.addColorStop(0,'#fff5cf');g.addColorStop(.5,color);g.addColorStop(1,'#321624');
  c.fillStyle=g;c.beginPath();c.arc(x,0,r,0,7);c.fill();
 }
 const k=Math.min(1,u*3),fade=Math.min(1,4*u);
 if(event.mode==='absorb'){
  orb(0,51,'#bc74fa');orb(110*(1-u),22*(1-u),'#ffab50');
  c.fillStyle='black';c.beginPath();c.arc(0,0,44,0,7);c.fill();
 }else if(event.mode==='skim'){
  orb(-27-92*u,43,colors[event.id]);
  c.save();c.translate(0,-85*u);orb(48+72*u,25,colors[event.lost]);c.restore();
 }else{
  if(k<1){orb(-27*(1-k),48,colors[event.id]);orb(48*(1-k),27,colors[event.lost])}
  const r=52*Math.cbrt(1-event.fraction);
  if(u>.21)orb(0,r+10*Math.sin(Math.PI*u),'#fe773c');
  if(u>.44){c.globalAlpha=(u-.44)/.56;orb(0,r,colors[event.id]);c.globalAlpha=1}
  if(event.fraction)for(let i=0;i<8;i++){
   const theta=i*Math.PI/4+.2,dist=40+105*u;
   c.save();c.translate(0,dist*Math.sin(theta));orb(dist*Math.cos(theta),24*Math.cbrt(event.fraction)*fade,'#ff9142');c.restore();
  }
 }
 c.globalCompositeOperation='lighter';
 const flash=c.createRadialGradient(16,0,0,16,0,147);
 flash.addColorStop(0,'#fffadd');flash.addColorStop(1,'#ff693000');
 c.globalAlpha=Math.exp(-((u-.17)**2)/.018);c.fillStyle=flash;c.fillRect(-155,-145,330,290);
 c.globalAlpha=(1-u)**2;c.strokeStyle='#ffe0a2';c.lineWidth=4;
 c.beginPath();c.arc(12,0,260*Math.sqrt(u),0,7);c.stroke();
 for(let i=0;i<180;i++){
  const a=i*2.4+u*(gas?2:.3),r=(42+Math.sin(i*91)*31)*Math.sqrt(u)*3;
  c.globalAlpha=(1-u)*fade;c.fillStyle=i%3?'#ffb261':'#fff9d8';
  const x=14+r*Math.cos(a),y=r*Math.sin(a);
  if(gas){c.beginPath();c.arc(x,y,3+u*8,0,7);c.globalAlpha*=.22;c.fill()}
  else c.fillRect(x,y,2+i%5,2+i%4);
 }
 c.globalCompositeOperation='source-over';c.globalAlpha=1;c.fillStyle='white';c.font='bold 21px sans-serif';c.textAlign='center';
 c.fillText(name(event.id)+' + '+name(event.lost),0,-112);
 c.fillText(u<.35?t('Contact','टक्कर'):u<.7?gas?t('Gas plume','गैस का फैलाव'):t('Debris','मलबा'):outcome(event.mode),0,122);
 c.restore();
}

function plotTrajectory(ctx,data){
 const {path,point,ra,rb,source,target,event}=data;
 const xs=path.map(p=>p[0]),ys=path.map(p=>-p[1]);
 const left=Math.min(-rb,Math.min(...xs)-ra),right=Math.max(rb,Math.max(...xs)+ra);
 const top=Math.min(-rb,Math.min(...ys)-ra),bottom=Math.max(rb,Math.max(...ys)+ra);
 const scale=Math.min(636/(right-left),246/(bottom-top));
 const X=p=>360+scale*(p[0]-(left+right)/2),Y=p=>180-scale*(p[1]+(top+bottom)/2);
 ctx.save();ctx.fillStyle='#051020';ctx.fillRect(0,0,720,360);
 ctx.strokeStyle='#37516b';ctx.strokeRect(1,1,718,358);
 ctx.font='bold 25px sans-serif';ctx.fillStyle='#dceeff';
 ctx.fillText(name(source)+' → '+name(target),22,34);
 ctx.textAlign='right';ctx.fillStyle='#ffb375';ctx.fillText(t('Impact view','टक्कर दृश्य'),698,34);
 function orb(p,r,id){
  const x=X(p),y=Y(p),radius=Math.max(3,r*scale);
  const g=ctx.createRadialGradient(x-radius*.4,y-radius*.4,0,x,y,radius);
  g.addColorStop(0,'#fff9de');g.addColorStop(.55,colors[id]);g.addColorStop(1,'#1c2840');
  ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,radius,0,7);ctx.fill();
 }
 orb([0,0],rb,target);
 ctx.strokeStyle='#78eaff';ctx.lineWidth=4;ctx.setLineDash([10,6]);ctx.beginPath();
 for(const p of path)ctx.lineTo(X(p),Y(p));
 ctx.stroke();ctx.setLineDash([]);orb(path[0],ra,source);
 if(point){
  const last=path.at(-1);
  ctx.strokeStyle=colors[source];ctx.lineWidth=2;ctx.beginPath();
  ctx.arc(X(last),Y(last),ra*scale,0,7);ctx.stroke();
  ctx.strokeStyle='#ff682e';ctx.lineWidth=5;ctx.beginPath();ctx.arc(X(point),Y(point),10,0,7);ctx.stroke();
  ctx.fillStyle='white';ctx.beginPath();ctx.arc(X(point),Y(point),5,0,7);ctx.fill();
 }
 ctx.textAlign='center';ctx.fillStyle='#ffce94';ctx.font='bold 24px sans-serif';
 ctx.fillText(event?'T+ '+(event.day*1440).toFixed(2)+' min  ·  '+event.speed.toFixed(2)+' km/s  ·  '+event.angle.toFixed(1)+'°':t('No contact predicted','टक्कर का अनुमान नहीं'),360,342);
 ctx.restore();
}

function mountAnalysis(box,getSim,selected,redraw){
 const id=k=>box.querySelector('#sb-'+k);
 id('log').insertAdjacentHTML('afterend',`<div class="atlas-surface" style="padding:16px;margin-top:16px">
 <span class="kicker">ORBIT / ANALYSIS</span>
 <div class="line"><label>${t('Track body or debris','पिंड या मलबा चुनें')}<select id="sb-track"></select></label>
 <label>${t('After impact','टक्कर के बाद')}<select id="sb-return"><option value="sun">${t('Return to Sun','सूर्य पर लौटें')}</option><option value="keep">${t('Keep camera','कैमरा बनाए रखें')}</option></select></label></div>
 <strong id="sb-state"></strong><div class="readings">${t(['Solar escape speed','Sun-relative speed','Perihelion','Aphelion','Eccentricity · change','Strongest pull'],['सौर पलायन गति','सूर्य के सापेक्ष गति','सूर्य से न्यूनतम दूरी','अधिकतम दूरी','उत्केन्द्रता · बदलाव','सबसे अधिक खिंचाव']).map(x=>'<div>'+x+'<strong></strong></div>').join('')}</div>
 <p>${t('These are instantaneous Sun-relative estimates. An unbound path can change after another encounter. Eccentricity change is measured from the start or the last collision.','ये सूर्य के सापेक्ष वर्तमान अनुमान हैं। अगली मुलाकात से पथ बदल सकता है। उत्केन्द्रता का बदलाव शुरुआत या पिछली टक्कर से है।')}</p>
 <span class="kicker">${t('Future path · Sun centred','भविष्य का पथ · सूर्य केंद्र')}</span>
 <div class="line" id="sb-years">${[1,10,100].map(n=>`<button data-years="${n}">+${n} ${t(n===1?'year':'years','वर्ष')}</button>`).join('')}</div>
 <div id="sb-progress" role="status"></div>
 <canvas style="display:none;max-width:760px;margin:auto" width="800" height="440" aria-label="Predicted orbit"></canvas>
 <p>${t('A separate N-body run starts at the displayed snapshot. The report uses e for eccentricity and q for perihelion. Long-range forecasts are uncertain, especially after close passes. Cyan marks the start, gold the last sample.','अलग गणना चुने हुए समय से शुरू होती है। रिपोर्ट में e उत्केन्द्रता और q सूर्य से न्यूनतम दूरी है। दूर के अनुमान अनिश्चित हैं, खासकर करीबी मुलाकातों के बाद। नीला बिंदु शुरुआत और सुनहरा अंतिम नमूना है।')}</p>
 <div class="layout"><div><span class="kicker">${t('Collision report','टक्कर रिपोर्ट')}</span><div id="sb-report"></div></div>
 <div><span class="kicker">${t('Event timeline','घटनाक्रम')}</span><ol id="sb-events" style="max-height:330px;overflow:auto;padding-left:24px"></ol></div></div></div>`);
 const track=id('track'),state=id('state'),values=box.querySelectorAll('#sb-state + div strong');
 const progress=id('progress'),plot=progress.nextElementSibling,timeline=id('events'),report=id('report');
 const title=b=>b>=12?t('Debris ','मलबा ')+(b-11):name(b);
 const full=b=>(b.parts||[b.id]).map(title).join(' + ');
 const tracked=()=>getSim().list.find(b=>b.id===+track.value);
 let worker,key='',cursor=0,stamp=-1;
 const reference=new Map(),states=new Map();
 const add=(day,text,event)=>{
  const item=document.createElement('li');item.textContent='+'+day.toFixed(4)+' d · '+text;
  if(event){
   const open=document.createElement('button');open.textContent=t('Report','रिपोर्ट');
   open.onclick=()=>collision(event);item.append(' ',open);
  }
  timeline.prepend(item);if(timeline.children.length>100)timeline.lastChild.remove();
 };
 function clear(){
  worker?.terminate();worker=null;plot.style.display='none';progress.textContent='';
 }
 function reset(){
  clear();key='';stamp=-1;cursor=0;reference.clear();states.clear();timeline.replaceChildren();
  report.textContent=t('Waiting for an impact','टक्कर का इंतज़ार है');
  add(0,t('Simulation started','प्रयोग शुरू हुआ'));
 }
 function describe(o){
  if(o.crossing&&o.radial<0)return t('Sun crossing possible','सूर्य से टक्कर संभव');
  if(o.unbound)return o.radial>=0?t('Possible ejection · outbound','बाहर निकलने की संभावना'):t('Unbound · inbound','अबंधित · भीतर की ओर');
  return t('Bound orbit','बंधी कक्षा');
 }
 function collision(e){
  const before=e.before,after=e.after;
  const M=before[0].gm+before[1].gm;
  const v=before[0].v.map((x,k)=>(x*before[0].gm+before[1].v[k]*before[1].gm)/M);
  // Centre-of-mass kinetic energy in joules, including massive ejecta.
  const kinetic=rows=>rows.reduce((s,b)=>s+.5*b.gm*(AU*1000)**3/(86400**2*6.67430e-11)*(distance(b.v,v)*AU*1000/86400)**2,0);
  const kin=kinetic(before),remaining=kinetic(after);
  const row=(b,sun)=>{
   const o=orbit(b,sun);
   return full(b)+' · '+(o?fmt(o.speed)+' km/s · '+describe(o)+' · e '+fmt(o.e)+' · q '+fmt(o.peri)+' AU':'—');
  };
  report.replaceChildren();
  for(const text of ['T+'+fmt(e.day)+' d · '+outcome(e.mode)+' · '+fmt(e.speed)+' km/s · '+fmt(e.angle)+'°',
    t('Before','पहले'),...before.map(b=>row(b,e.sun)),
    t('After','बाद में'),...after.filter(b=>b.id<12).map(b=>row(b,e.sunAfter)),
    t('Ejected mass ','निकला द्रव्यमान ')+fmt(e.fraction*100)+'%',
    t('Relative kinetic energy ','सापेक्ष गतिज ऊर्जा ')+kin.toExponential(3)+' → '+remaining.toExponential(3)+' J',
    t('Kinetic energy lost ','गतिज ऊर्जा में कमी ')+Math.max(0,kin-remaining).toExponential(3)+' J',
    t('Heating, deformation and breakup are not resolved separately.','गर्मी, विकृति और टूटन का अलग-अलग हिस्सा ज्ञात नहीं है।')]){
   const p=document.createElement('p');p.textContent=text;report.append(p);
  }
 }
 function update(force=false){
  const sim=getSim(),list=sim.list,sun=list[0];
  if(!force&&stamp===sim.days&&cursor===sim.events.length)return;
  stamp=sim.days;
  for(;cursor<sim.events.length;cursor++){
   const e=sim.events[cursor];
   if(e.mode==='accretion')add(e.day,e.ids.map(title).join(' + ')+t(' · accretion',' · पुनः जुड़ाव'));
   else if(e.mode==='tide')add(e.day,title(e.id)+t(' · tidal stripping',' · ज्वारीय टूटन'));
   else{
    add(e.day,e.before.map(full).join(' / ')+' · '+outcome(e.mode),e);
    for(const b of e.after)reference.delete(b.id);
    collision(e);clear();
   }
  }
  const next=list.map(b=>b.id).join();
  if(force&&key)clear();
  if(next!==key||force){
   const old=+track.value;
   track.replaceChildren();
   for(const b of list.slice(1)){
    const op=document.createElement('option');op.value=b.id;op.textContent=full(b);track.append(op);
   }
   const fallback=list.find(b=>b.id===3)||list[1];
   const choice=force?selected():list.find(b=>b.id===old);
   track.value=choice&&choice!==sun?choice.id:fallback?.id;
   key=next;
  }
  for(const b of list.slice(1)){
   const o=orbit(b,sun);if(!o)continue;
   if(!reference.has(b.id))reference.set(b.id,o.e);
   if(states.get(b.id)!==o.unbound&&(o.unbound||states.has(b.id)))add(sim.days,full(b)+' · '+describe(o));
   states.set(b.id,o.unbound);
  }
  const b=tracked(),o=orbit(b,sun);
  if(!o){state.textContent='—';values.forEach(el=>el.textContent='—');return}
  const delta=o.e-reference.get(b.id),host=strongest(b,list);
  state.textContent=full(b)+' · '+describe(o)+' · '+fmt(o.radial)+' km/s '+t('radial','त्रिज्यीय');
  const texts=[fmt(o.escape)+' km/s',fmt(o.speed)+' km/s',fmt(o.peri)+' AU',o.unbound?'∞':fmt(o.apo)+' AU',fmt(o.e)+' · Δ '+fmt(delta),host?full(host):'—'];
  values.forEach((el,i)=>el.textContent=texts[i]);
 }
 track.onchange=()=>{clear();stamp=-1;redraw()};
 function graph(points){
  plot.style.display='block';
  const c=plot.getContext('2d'),scale=190/Math.max(1e-8,...points.map(p=>Math.hypot(p[0],p[1])));
  c.fillStyle='#040b1a';c.fillRect(0,0,800,440);
  c.strokeStyle='#74e4fa99';c.lineWidth=2;c.beginPath();
  for(const [x,y] of points)c.lineTo(400+x*scale,220-y*scale);
  c.stroke();
  for(const [[x,y],color] of [[[0,0],'#fff2bf'],[points[0],'#78eaff'],[points.at(-1),'#ffab55']]){
   c.fillStyle=color;c.beginPath();c.arc(400+x*scale,220-y*scale,6,0,7);c.fill();
  }
  c.font='21px monospace';c.fillText(fmt(190/scale)+' AU',20,410);
 }
 for(const button of id('years').querySelectorAll('button'))button.onclick=()=>{
  clear();const sim=getSim(),b=tracked();if(!b)return;
  const prefix=full(b)+' · T+'+fmt(sim.days)+' d · +'+button.dataset.years+' yr · ';
  progress.textContent=prefix+'0%';
  worker=new Worker(new URL('./sandbox-analysis.js',import.meta.url),{type:'module'});
  worker.onerror=()=>{progress.textContent=prefix+t('Forecast unavailable','अनुमान उपलब्ध नहीं')};
  worker.onmessage=({data})=>{
   if(data.value!=null){progress.textContent=prefix+Math.floor(data.value*100)+'%';return}
   graph(data.points);
   progress.textContent=prefix+fmt(data.days)+' d · '+(data.reason==='impact'?t('Stopped at contact','टक्कर तक'):data.reason==='limit'?t('Partial forecast','आंशिक अनुमान'):describe(data.final));
   worker.terminate();worker=null;
  };
  worker.postMessage({list:sim.list,id:b.id,tidal:sim.tidal,years:+button.dataset.years});
 };
 return {reset,update,clear,tracked,auto:()=>id('return').value==='sun'};
}

export function mountSandbox(root,prev={}){
 const labels=t(['Earth shift vs original','Distance from Sun','Sun-relative speed','Energy drift','Net gravity','Active bodies'],['मूल पथ से पृथ्वी का अंतर','सूर्य से दूरी','सूर्य के सापेक्ष गति','ऊर्जा की संख्यात्मक त्रुटि','कुल गुरुत्वीय त्वरण','सक्रिय पिंड']);
 root.insertAdjacentHTML('beforeend',`<section class="lab-panel atlas-surface" id="sandbox-lab">
 <span class="kicker">08 / N-BODY</span><h3>Solar System Sandbox</h3>
 <div class="line presets"><button>${t('Original','मूल सिस्टम')}</button><button>${t('Half-mass Sun','आधा सौर द्रव्यमान')}</button><button>${t('No Jupiter','बिना बृहस्पति')}</button><button>${t('Binary stars','दो तारे')}</button></div>
 <div class="layout"><div>
 <small>${t('Drag a planet onto another to set up an impact ↓','टक्कर सेट करने के लिए एक ग्रह को दूसरे पर खींचें ↓')}</small>
 <canvas width="960" height="680" role="img" aria-label="${t('Top view of simulated solar system','सौर मंडल का ऊपरी दृश्य')}"></canvas>
 <div class="line playback"><button class="run"></button><button>+1 ${t('day','दिन')}</button><button>${t('Restart','फिर से')}</button>
 <select id="sb-rate" aria-label="Days per second"><option value="1">1 d/s</option><option value="30">30 d/s</option><option selected value="120">120 d/s</option><option value="365">365 d/s</option><option value="1000">1000 d/s</option></select></div>
 <div class="line"><label>${t('View radius','दृश्य त्रिज्या')}<select id="sb-zoom">${[.002,.01,.1,1.3,2.2,7,15,36,75,150].map(r=>`<option value="${r}" ${r===7?'selected':''}>${r} AU</option>`).join('')}</select></label>
 <label>${t('Camera','कैमरा')}<select id="sb-focus"><option value="bary">${t("Barycentre","द्रव्यमान केंद्र")}</option><option value="sun" selected>${name(0)}</option><option value="body">${t('Follow selection','चुना पिंड')}</option></select></label></div>
 <p role="status"></p>
 </div><div>
 <label>${t('Select a body or tap it on the map','पिंड चुनें या नक्शे पर टैप करें')}<select id="sb-body"></select></label>
 <label>${t('Mass relative to original','मूल द्रव्यमान से अनुपात')}<output></output><input type="range" id="sb-mass" min=".1" max="5" step=".05" value="1"></label>
 <div class="line"><button></button><button></button></div>
 <label>${t('Second star starting distance','दूसरे तारे की शुरुआती दूरी')}<select id="sb-distance">${[3,8,20,50].map(r=>`<option ${r===8?'selected':''} value="${r}">${r} AU</option>`).join('')}</select></label>
 <div class="readings">${labels.map(l=>`<div>${l}<strong></strong></div>`).join('')}</div>
 <p></p><small>${t('Each edit restarts the experiment from the same initial positions and velocities. The dashed trail shows the original Earth.','हर बदलाव उसी शुरुआती स्थिति और गति से प्रयोग फिर शुरू करता है। टूटी रेखा मूल पृथ्वी का पथ है।')}</small>
 </div></div>
 <div class="line"><button id="sb-demo">${t('Earth + Mars collision demo','पृथ्वी + मंगल टक्कर डेमो')}</button><button id="sb-replay">${t('Replay last impact','पिछली टक्कर देखें')}</button></div>
 <div class="line presets"><button id="sb-fast">${t('High speed · 55 km/s','तेज़ टक्कर · 55 km/s')}</button><button id="sb-skim">${t('Grazing · 25 km/s','तिरछी टक्कर · 25 km/s')}</button><button id="sb-chip">${t('Partial breakup · 20 km/s','आंशिक टूटन · 20 km/s')}</button></div>
 <div id="sb-aim" style="border-top:1px solid var(--line);padding-top:12px">
 <strong>${t('Custom collision','अपनी टक्कर बनाएँ')}</strong>
 <div class="line"><label>${t('Drag from','किस ग्रह को खींचें')}<select id="sb-from"></select></label><label>${t('Drop onto','लक्ष्य ग्रह')}<select id="sb-to"></select></label></div>
 <label>${t('Initial relative speed','शुरुआती सापेक्ष गति')}<output></output><input id="sb-speed" type="range" min="1" max="120" value="25" step="0.1"></label>
 <label>${t('Target impact angle · 0° head-on','टक्कर का कोण · 0° सीधा')}<output></output><input id="sb-angle" type="range" min="0" max="85" value="30"></label>
 <canvas width="720" height="360" role="img" aria-label="${t('Predicted trajectory relative to the target','लक्ष्य के सापेक्ष अनुमानित पथ')}" style="max-width:720px;margin:12px auto"></canvas>
 <div>${t('Cyan shows the flight path relative to the target. The orange ring marks first contact on its surface.','नीली रेखा लक्ष्य के सापेक्ष रास्ता दिखाती है। नारंगी घेरा सतह पर पहली टक्कर की जगह है।')}</div>
 <small></small><div class="line"><button class="run">${t('Launch collision','टक्कर शुरू करें')}</button></div>
 <div>${t('Drag one planet onto another or use the menus. Launch restarts the system and places the first planet four combined radii from its target. Close-up playback slows automatically.','एक ग्रह को दूसरे पर खींचें या सूची से चुनें। प्रयोग फिर शुरू होगा और पहला ग्रह लक्ष्य से संयुक्त त्रिज्या की चार गुना दूरी पर रखा जाएगा। पास का दृश्य धीमा चलेगा।')}</div>
 </div>
 <small id="sb-log"></small>
 <details><summary>${t('Physics, scale and limits','भौतिकी, पैमाने और सीमाएँ')}</summary>
 <p>${t('Start at today’s UTC midnight using Astronomy Engine. The Sun and all active bodies accelerate one another in 3D. The orthographic view uses linear distances and enlarged symbols. Earth represents the Earth–Moon barycentre. Shift compares Sun-relative 3D positions at the same time.','आज की UTC मध्यरात्रि पर Astronomy Engine के आँकड़ों से शुरुआत होती है। सूर्य और सभी सक्रिय पिंड एक-दूसरे को तीन आयामों में खींचते हैं। ऑर्थोग्राफिक दृश्य में दूरी रैखिक है और चिह्न बड़े हैं। पृथ्वी का बिंदु पृथ्वी–चंद्रमा का साझा द्रव्यमान केंद्र है। अंतर सूर्य के सापेक्ष मापा जाता है।')}</p>
 <p>${t('Newtonian velocity Verlet with steps up to 3 hours, shortened on close approaches. The companion starts with circular two-body relative velocity. Mass edits keep radii fixed. Impact outcomes use approximate energy and angle thresholds. The inset is illustrative. Up to 24 massive debris bodies gravitate and can rejoin. Secondary fragment impacts, stellar impacts and impacts at the fragment limit use simple merging. Energy drift restarts at contact. No relativity, tides or individual moons. Long-term results are illustrative.','न्यूटन के नियमों से अधिकतम तीन घंटे के कदम में गणना होती है। पास आने पर कदम घटता है। दूसरा तारा दो-पिंड वृत्तीय गति से शुरू होता है। द्रव्यमान बदलने पर त्रिज्या स्थिर रहती है। ऊर्जा और कोण से परिणाम का अनुमान है। छोटा दृश्य सांकेतिक है। 24 तक टुकड़े गुरुत्व से चलते और फिर जुड़ सकते हैं। टुकड़ों व तारों की टक्कर या सीमा भरने पर विलय माना है। संपर्क पर ऊर्जा त्रुटि फिर से गिनी जाती है। सापेक्षता, ज्वार और अलग चंद्रमा शामिल नहीं हैं।')}</p>
 <a class="source-link" href="https://github.com/cosinekitty/astronomy">Astronomy Engine ↗</a></details></section>`);
 const box=root.querySelector('#sandbox-lab'),canvas=box.querySelector('canvas'),c=canvas.getContext('2d');
 const [original,half,noJupiter,binary,play,step,restart,remove,star]=box.querySelectorAll('button');
 const [rate,zoom,focus,body,mass,dist]=box.querySelectorAll('input,select');
 const [status,summary]=box.querySelectorAll('p'),stats=box.querySelectorAll('strong'),out=box.querySelector('output');
 const epoch=new Date();epoch.setUTCHours(0,0,0,0);
 const dots=Array.from({length:360},()=>[Math.random()*960,Math.random()*680,Math.random()*1.6+.3]);
 const demoButton=box.querySelector('#sb-demo'),replay=box.querySelector('#sb-replay'),log=box.querySelector('#sb-log');
 let demo=false,effect=null,age=0;
 const label=b=>b.parts?b.parts.map(name).join(' + '):name(b.id);
 const weights=names.map(()=>1),off=new Set([9,10,11]);
 let sim,base,frame=0,last,history=[],hits=[],pending=0;
 for(const el of [rate,zoom,focus,dist])if(el.id in prev)el.value=prev[el.id];
 const extras=new Map();
 const slider=(key,label,min,max,step,value)=>`<label>${label}<output></output><input id="sb-${key}" type="range" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
 const ctrl=id=>box.querySelector('#sb-'+id);
 canvas.insertAdjacentHTML('afterend',`<div class="line presets"><button id="sb-top">${t('Top view','ऊपर से')}</button><button id="sb-cine" aria-pressed="false">${t('Cinema follow','घूमता कैमरा')}</button>
 <select id="sb-field" aria-label="Gravity field"><option value="off">${t('Field off','क्षेत्र बंद')}</option><option value="all">${t('Net gravity','कुल गुरुत्व')}</option><option value="single">${t('Selected gravity','चुने पिंड का गुरुत्व')}</option></select></div>
 <small>${t('Drag empty space to orbit. Scroll to zoom. Arrows show projected gravity in the camera plane.','खाली जगह खींचकर घुमाएँ। स्क्रॉल से ज़ूम करें। तीर कैमरे के तल में गुरुत्व की दिशा दिखाते हैं।')}</small>
 <div class="line">${slider('yaw',t('Azimuth','दिशा'),0,360,1,0)}${slider('pitch',t('Tilt','झुकाव'),-90,90,1,0)}</div>
 <div id="sb-tides"></div>
 <div class="line"><button id="sb-strip" aria-pressed="false">${t('Tidal stripping','ज्वारीय टूटन')}</button><button id="sb-roche">${t('Roche demo','रोश डेमो')}</button></div>`);
 box.querySelector('.layout').insertAdjacentHTML('afterend',`<details id="sb-maker"><summary>${t('Add a custom planet or black hole','अपना ग्रह या ब्लैक होल जोड़ें')}</summary>
 <div class="line presets"><button id="sb-newplanet">${t('Custom planet','अपना ग्रह')}</button><button id="sb-newhole">${t('Black hole','ब्लैक होल')}</button></div>
 <div class="layout"><div>
 ${slider('earthmass',t('Mass · Earths','द्रव्यमान · पृथ्वी'),.1,320,.1,1)}
 ${slider('solarmass',t('Mass · Suns','द्रव्यमान · सूर्य'),3,50,.5,5)}
 <label>${t('Composition preset','संरचना')}<select id="sb-type"><option value="5514">Rock · Earth</option><option value="7900">Iron</option><option value="2000">Ice + rock</option><option value="1300">Gas giant</option></select></label>
 ${slider('rho',t('Density · kg/m³','घनत्व · kg/m³'),500,10000,1,5514)}
 </div><div>${slider('orbit',t('Distance · AU','दूरी · AU'),.1,60,.1,2.5)}
 ${slider('phase',t('Longitude °','देशांतर °'),0,359,1,45)}
 ${slider('inc',t('Inclination °','झुकाव °'),0,180,1,20)}</div></div>
 <div id="sb-spec"></div><button class="run" id="sb-create"></button>
 <p>${t('One custom planet and one black hole can coexist. Applying replaces the same type and restarts the experiment. Density sets radius. The starting velocity is circular relative to the Sun in isolation.','एक कस्टम ग्रह और एक ब्लैक होल साथ रख सकते हैं। दोबारा जोड़ने पर उसी प्रकार का पिंड बदलेगा और प्रयोग फिर शुरू होगा। घनत्व से त्रिज्या मिलती है। शुरुआती गति सूर्य के साथ दो-पिंड वृत्तीय कक्षा की है।')}</p></details>
 <small>${t('Black holes use Newtonian gravity outside a Schwarzschild capture radius. No relativistic or gas dynamics. Fluid Roche estimates assume a small, strengthless satellite. Optional stripping releases two 15% parcels after sustained exposure, an illustrative rule.','ब्लैक होल के लिए श्वार्ज़शिल्ड सीमा के बाहर न्यूटन का गुरुत्व है। सापेक्षता और गैस प्रवाह शामिल नहीं हैं। रोश सीमा छोटे द्रव पिंड का अनुमान है। वैकल्पिक टूटन में लगातार प्रभाव के बाद 15% के दो टुकड़े निकलते हैं। यह सांकेतिक नियम है।')}</small>`);
 let spin=0,hole=false,cinema=false,tidal=false,rocheDemo=false,pan=null;
 const yaw=ctrl('yaw'),pitch=ctrl('pitch'),field=ctrl('field'),readout=ctrl('tides');
 function config(){
  return {hole,mass:+ctrl(hole?'solarmass':'earthmass').value,density:+ctrl('rho').value,distance:+ctrl('orbit').value,phase:+ctrl('phase').value,inclination:+ctrl('inc').value};
 }
 const seed=initial(epoch)[0];
 function maker(){
  for(const key of ['earthmass','rho','type','solarmass'])ctrl(key).parentElement.style.display=(key==='solarmass')===hole?'block':'none';
  for(const el of ctrl('maker').querySelectorAll('input'))el.previousElementSibling.textContent=el.value;
  const b=extraBody(seed,config());
  ctrl('spec').textContent=(hole?t('Horizon radius','क्षितिज त्रिज्या'):t('Radius','त्रिज्या'))+' · '+fmt(b.r*AU)+' km';
  ctrl('create').textContent=t('Apply · ','जोड़ें · ')+name(b.id);
  ctrl('newhole').setAttribute('aria-pressed',String(hole));ctrl('newplanet').setAttribute('aria-pressed',String(!hole));
 }
 ctrl('newplanet').onclick=()=>{hole=false;maker()};
 ctrl('newhole').onclick=()=>{hole=true;maker()};
 ctrl('type').onchange=()=>{ctrl('rho').value=ctrl('type').value;maker()};
 ctrl('maker').oninput=maker;maker();
 ctrl('create').onclick=()=>{
  const spec=config(),id=hole?11:10;
  if(rocheDemo)off.add(10);demo=false;shot=null;rocheDemo=false;extras.set(id,spec);off.delete(id);weights[id]=1;
  focus.value='sun';zoom.value=[1.3,2.2,7,15,36,75].find(r=>r>spec.distance);
  build(id);canvas.scrollIntoView?.({block:'nearest'});
 };
 function setTides(on){tidal=on;ctrl('strip').setAttribute('aria-pressed',String(on))}
 ctrl('strip').onclick=()=>{setTides(!tidal);build()};
 ctrl('roche').onclick=()=>{
  preset(0);rocheDemo=true;off.delete(10);setTides(true);focus.value='body';zoom.value=.002;rate.value=1;build(10);play.click();
 };
 function setCinema(on){spin=+yaw.value;cinema=on;ctrl('cine').setAttribute('aria-pressed',String(on))}
 ctrl('cine').onclick=()=>{setCinema(!cinema);if(cinema){focus.value='body';pitch.value=48;if(!frame)play.click()}draw()};
 ctrl('top').onclick=()=>{setCinema(false);yaw.value=pitch.value=0;draw()};
 yaw.oninput=pitch.oninput=field.onchange=()=>draw();
 canvas.onwheel=e=>{
  e.preventDefault();
  zoom.selectedIndex=Math.max(0,Math.min(zoom.options.length-1,zoom.selectedIndex+Math.sign(e.deltaY)));draw();
 };
 const selected=()=>sim.list.find(b=>b.id===+body.value);
 const analysis=mountAnalysis(box,()=>sim,selected,draw);
 let recenter=false;
 function returnCamera(){
  recenter=false;
  if(!analysis.auto())return;
  focus.value='sun';setCinema(false);pitch.value=yaw.value=0;
  const b=selected(),radius=b?distance(b.p,sim.list[0].p):0;
  zoom.value=[2.2,7,15,36,75,150].find(z=>z>radius*1.1)||150;
 }
 function draw(){
  const sun=sim.list[0],target=selected(),centre=focus.value==='bary'?{p:barycentre(sim.list),id:-2}:focus.value==='body'&&target?target:sun;
  const scale=290/+zoom.value;
  const az=yaw.value*Math.PI/180,tilt=pitch.value*Math.PI/180;
  yaw.previousElementSibling.textContent=yaw.value+'°';pitch.previousElementSibling.textContent=pitch.value+'°';
  const right=[Math.cos(az),Math.sin(az),0],up=[-Math.sin(az)*Math.cos(tilt),Math.cos(az)*Math.cos(tilt),Math.sin(tilt)];
  const depth=[Math.sin(az)*Math.sin(tilt),-Math.cos(az)*Math.sin(tilt),Math.cos(tilt)];
  const dot=(v,n)=>v[0]*n[0]+v[1]*n[1]+v[2]*n[2];
  const X=p=>480+dot(rel(p,centre.p),right)*scale,Y=p=>340-dot(rel(p,centre.p),up)*scale;
  c.fillStyle='#040b1a';c.fillRect(0,0,960,680);c.fillStyle='#bfd6ff77';
  for(const [x,y,r] of dots)c.fillRect(x,y,r,r);
  c.strokeStyle='#709bc12b';c.lineWidth=1;
  for(let i=1;i<=4;i++){c.beginPath();c.ellipse(480,340,72.5*i,72.5*i*Math.abs(Math.cos(tilt)),0,0,7);c.stroke()}
  if(field.value!=='off'){
   const sources=field.value==='all'?sim.list:target?[target]:[];
   c.save();c.strokeStyle='#66ecedaa';c.lineWidth=1.6;c.beginPath();
   for(let x=32;x<960;x+=56)for(let y=65;y<640;y+=56){
    const p=centre.p.map((v,k)=>v+((x-480)*right[k]+(340-y)*up[k])/scale);
    const g=fieldAt(sources,p),gx=dot(g,right),gy=-dot(g,up),mag=Math.hypot(gx,gy);
    if(!mag)continue;
    const dx=gx/mag,dy=gy/mag,len=6+Math.min(20,3*Math.log1p(mag*1e7));
    const a=x+dx*len,b=y+dy*len;
    c.moveTo(x,y);c.lineTo(a,b);c.lineTo(a-5*dx-3*dy,b-5*dy+3*dx);
    c.moveTo(a,b);c.lineTo(a-5*dx+3*dy,b-5*dy-3*dx);
   }
   c.stroke();c.restore();
  }
  const tide=tides(sim.list,target);
  readout.textContent=tide?t('Fluid Roche limit · ','द्रव रोश सीमा · ')+label(tide.host)+' · '+fmt(tide.limit*AU)+' km · '+fmt(tide.ratio)+'× · Δg '+fmt(tide.differential)+' m/s²'+(target.stripped?t(' · Stripped',' · टूटन हुई'):tide.ratio<1?t(' · Inside',' · सीमा के भीतर'):''):target?.hole?'Rₛ '+fmt(target.r*AU)+' km':'';
  if(tide&&tide.limit*scale>3){
   c.save();c.strokeStyle='#ff9570';c.setLineDash([6,5]);c.beginPath();
   c.arc(X(tide.host.p),Y(tide.host.p),tide.limit*scale,0,7);c.stroke();c.restore();
  }
  for(const id of [...sim.list.map(b=>b.id),-1]){
   c.beginPath();c.strokeStyle=id===-1?'#ffffff90':(colors[id]||'#ffac68')+'af';c.lineWidth=id>11?1:2;
   c.setLineDash(id===-1?[5,8]:[]);
   for(const row of history){
    const p=row[id],origin=row[centre.id];if(!p||!origin)continue;
    c.lineTo(480+dot(rel(p,origin),right)*scale,340-dot(rel(p,origin),up)*scale);
   }
   c.stroke();
  }
  c.setLineDash([]);hits=[];c.font='20px sans-serif';
  const occupied=[];
  for(const b of [...sim.list].sort((a,b)=>dot(a.p,depth)-dot(b.p,depth))){
   const x=X(b.p),y=Y(b.p),id=b.id,r=[13,4,6,6,5,10,9,7,7,12,8,14][id];
   if(x<0||x>960||y<0||y>680)continue;
   if(b.debris){
    c.fillStyle='#ffbd74';c.beginPath();c.arc(x,y,3.5,0,7);c.fill();
    if(b===analysis.tracked()){c.strokeStyle='#7dfaff';c.beginPath();c.arc(x,y,11,0,7);c.stroke()}
    continue;
   }
   hits.push({x,y,id});
   const glow=c.createRadialGradient(x,y,0,x,y,r*4);
   glow.addColorStop(0,colors[id]+'af');glow.addColorStop(1,colors[id]+'00');
   c.fillStyle=glow;c.fillRect(x-r*4,y-r*4,r*8,r*8);
   c.fillStyle=colors[id];c.beginPath();c.arc(x,y,r,0,7);c.fill();
   if(b.hole){c.fillStyle='#000';c.beginPath();c.arc(x,y,r-2,0,7);c.fill();c.fillStyle=colors[id]}
   if(b===target){c.strokeStyle='white';c.beginPath();c.arc(x,y,r+6,0,7);c.stroke()}
   if(!occupied.some(p=>Math.abs(x-p.x)<100&&Math.abs(y-p.y)<26)){
    c.fillText(label(b),Math.min(x+14,845),y-13);occupied.push({x,y});
   }
  }
  c.fillStyle='#ccefff';c.font='23px monospace';
  c.fillText(new Date(+epoch+sim.days*86400000).toISOString().slice(0,10)+' UTC',24,38);
  c.fillText('+'+sim.days.toFixed(1)+' d',686,38);c.fillText(zoom.value+' AU',24,654);
  const earth=sim.list.find(b=>b.id===3);
  stats[0].textContent=earth&&!earth.parts?fmt(AU*distance(rel(earth.p,sun.p),rel(base.list[3].p,base.list[0].p)))+' km':'—';
  stats[1].textContent=target&&target!==sun?fmt(distance(target.p,sun.p))+' AU':'—';
  stats[2].textContent=target&&target!==sun?fmt(distance(target.v,sun.v)*AU/86400)+' km/s':'—';
  stats[3].textContent=(sim.drift()*100).toExponential(2)+'%';
  stats[4].textContent=target?fmt(Math.hypot(...target.a)*AU*1000/86400**2)+' m/s²':'—';
  const count=sim.list.filter(b=>b.debris).length;
  stats[5].textContent=sim.list.length+(count?t(' · debris ',' · टुकड़े ')+count:'');
  if(centre.id===-2){
   c.fillStyle='#ffca77';c.fillRect(469,339,22,2);c.fillRect(479,329,2,22);
  }
  analysis.update();
  if(effect)impactFilm(c,effect,age/3000);
  status.textContent=!target?t('Removed from simulation','प्रयोग से हटाया गया'):!hits.some(p=>p.id===target.id)?t('Outside view · select Follow or zoom out','दृश्य से बाहर · कैमरा बदलें या ज़ूम घटाएँ'):label(target)+' · '+fmt(target.gm/target.base)+'× '+name(target.id);
 }
 function sample(){
  const row=[];
  for(const b of sim.list)row[b.id]=b.p.slice();
  row[-2]=barycentre(sim.list);
  row[-1]=rel(base.list[3].p,base.list[0].p).map((v,k)=>v+row[0][k]);
  history.push(row);if(history.length>700)history.shift();
 }
 function stop(){
  cancelAnimationFrame(frame);frame=0;play.textContent=t('Play','चलाएँ');
 }
 function advance(dt){
  const goal=sim.days+dt;
  const count=sim.impacts.length;let lossCount=sim.losses.length;
  for(let n=0;n<32&&sim.days<goal;n++){
   sim.advance(Math.min(3,goal-sim.days));
   base.advance(sim.days-base.days);sample();
   if(sim.losses.length>lossCount){
    const loss=sim.losses.at(-1);lossCount=sim.losses.length;
    log.textContent+=' · '+name(loss.id)+t(' tidal loss 30%',' ज्वारीय हानि 30%')+' · '+loss.day.toFixed(3)+' d';
   }
   if(sim.impacts.length>count){
    recenter=true;effect=sim.impacts.at(-1);age=0;pending=0;replay.disabled=false;
    log.textContent=sim.impacts.map(e=>'+'+e.day.toFixed(3)+' d · '+name(e.id)+' + '+name(e.lost)+' · '+e.speed.toFixed(2)+' km/s · '+e.angle.toFixed(1)+'° · '+outcome(e.mode)+(e.fraction?' · '+(100*e.fraction).toFixed(1)+t('% ejected','% मलबा'):'')).join(' | ');
    for(const b of sim.list)if(b.parts){
     for(const id of b.parts){
      body.options[id].textContent=name(id)+' → '+label(b);
      if(+body.value===id)body.value=b.id;
     }
    }
    choices();select();return;
   }
  }
  draw();

 }
 function tick(now){
  const elapsed=Math.max(0,Math.min(80,now-last));last=now;
  if(cinema){spin=(spin+elapsed*.012)%360;yaw.value=spin}
  if(effect){
   age+=elapsed;
   if(age>=3000){effect=null;if(recenter)returnCamera()}
  }
  if(closeTime){
   advance(closeTime*elapsed/1000*1.6);
   if((sim.impacts.length||sim.days>closeTime*40)&&!effect){
    closeTime=0;
    if(zoom.selectedOptions[0]?.dataset.auto)zoom.value=.1;
   }
   if(frame)frame=requestAnimationFrame(tick);
   return;
  }
  if(rocheDemo){
   advance(elapsed/1000*.025);
   if(frame)frame=requestAnimationFrame(tick);
   return;
  }
  pending+=elapsed/1000*(effect?Math.min(1,+rate.value):+rate.value);
  // Keep integration intervals independent of display refresh rate.
  const interval=Math.floor(pending*8)/8;
  if(interval){pending-=interval;advance(interval)}else draw()
  if(frame)frame=requestAnimationFrame(tick);
 }
 function select(){
  const id=+body.value;
  mass.value=weights[id];mass.disabled=off.has(id)||id===11;
  out.textContent=weights[id]+'×';
  remove.disabled=id===0||(!off.has(id)&&names.length-off.size===2);
  remove.textContent=id>=10&&off.has(id)&&!extras.has(id)?t('Configure','सेट करें'):off.has(id)?t('Restore','वापस लाएँ'):t('Remove','हटाएँ');
  star.textContent=off.has(9)?t('Add star','तारा जोड़ें'):t('Remove star','तारा हटाएँ');
  star.disabled=!off.has(9)&&names.length-off.size===2;
  analysis.update(true);
  draw();
 }
 function launchList(){
  const list=initial(epoch).filter(b=>!off.has(b.id));
  for(const b of list)b.gm*=weights[b.id];
  if(!off.has(9)){
   const other=companion(list[0],+dist.value);
   other.gm*=weights[9];
   other.v[1]=Math.sqrt((other.gm+list[0].gm)/+dist.value);
   list.push(other);
  }
  for(const [id,spec] of extras)if(!off.has(id)){
   const b=extraBody(list[0],{...spec,mass:spec.mass*weights[id]});
   b.base=b.gm/weights[id];list.push(b);
  }
  return list;
 }
 function build(id=+body.value){
  analysis.reset();recenter=false;stop();pending=0;history=[];age=0;effect=null;replay.disabled=true;log.textContent='';play.disabled=step.disabled=false;
  const list=launchList();
  closeTime=0;zoom.querySelector('[data-auto]')?.remove();
  if(!zoom.value)zoom.value=7;
  if(shot){
   const a=list.find(b=>b.id===shot.a),b=list.find(b=>b.id===shot.b);
   if(a&&b){
    const plan=aim(a,b,shot.speed,shot.angle);
    shot.speed=Math.max(shot.speed,plan.min);a.p=plan.p;a.v=plan.v;closeTime=plan.pace;
    const option=document.createElement('option');option.dataset.auto='1';
    option.value=plan.scale;option.textContent=t('Impact view','टक्कर दृश्य');
    zoom.append(option);zoom.value=option.value;
   }else shot=null;
  }
  if(demo){
   const earth=list.find(b=>b.id===3),mars=list.find(b=>b.id===4);
   if(earth&&mars){
    mars.p=earth.p.slice();mars.p[0]+=180000/AU;
    if(demo===25)mars.p[1]+=8500/AU;
    mars.v=earth.v.slice();mars.v[0]-=demo*86400/AU;
   }else demo=false;
  }
  if(rocheDemo){
   const host=list.find(b=>b.id===5);
   if(host&&!off.has(10)){
    const b=extraBody(host,{mass:.01*weights[10],density:2000,distance:.00077,phase:0,inclination:12});
    b.base=b.gm/weights[10];list.push(b);
   }else rocheDemo=false;
  }
  sim=simulation(list,tidal&&!shot&&!demo);base=simulation(initial(epoch));sample();
  body.innerHTML=names.map((_,i)=>`<option value="${i}">${name(i)} · ${off.has(i)?t('off','बंद'):weights[i]+'×'}</option>`).join('');
  body.value=id;
  summary.textContent=names.map((_,i)=>off.has(i)?i===9?'':name(i)+' −':weights[i]!==1||i===9?name(i)+' '+weights[i]+'×':'').filter(Boolean).join(' · ')||t('Original system','मूल सौर मंडल');
  cached=null;choices();
  if(rocheDemo)summary.textContent=t('Fluid satellite near Jupiter · 0.025 days/s','बृहस्पति के पास द्रव उपग्रह · 0.025 दिन/सेकंड');
  if(shot||demo){setTides(false);ctrl('strip').disabled=true}else ctrl('strip').disabled=false;
  if(shot)summary.textContent=name(shot.a)+' → '+name(shot.b)+' · '+shot.speed+' km/s · '+shot.angle+'°';
  if(demo)summary.textContent=t('Earth–Mars demo · approach speed ','पृथ्वी–मंगल प्रयोग · शुरुआती गति ')+demo+' km/s · '+t('offset ','विचलन ')+(demo===25?8500:0)+' km';
  select();
 }
 function preset(kind){
  shot=null;demo=false;rocheDemo=false;extras.clear();setTides(false);setCinema(false);weights.fill(1);off.clear();for(const id of [9,10,11])off.add(id);focus.value='sun';zoom.value=7;dist.value=8;
  if(kind===1){weights[0]=.5;zoom.value=2.2}
  if(kind===2)off.add(5);
  if(kind===3){off.delete(9);zoom.value=15}
  build([3,0,5,9][kind]);
 }
 function toggle(id){
  if(id>=10&&off.has(id)&&!extras.has(id)){ctrl('maker').open=true;hole=id===11;maker();ctrl('maker').scrollIntoView?.();return}
  if(off.has(id))off.delete(id);else off.add(id);
  if(id===9&&!off.has(id))zoom.value=+dist.value>20?75:+dist.value>8?36:15;
  build(id);
 }
 [original,half,noJupiter,binary].forEach((el,i)=>el.onclick=()=>preset(i));
 remove.onclick=()=>toggle(+body.value);star.onclick=()=>toggle(9);
 dist.onchange=()=>{off.add(9);toggle(9)};
 mass.oninput=()=>{stop();out.textContent=mass.value+'×'};
 mass.onchange=()=>{weights[+body.value]=+mass.value;build()};
 body.onchange=select;zoom.onchange=focus.onchange=()=>{recenter=false;draw()};
 const tools=box.querySelector('#sb-aim');
 const [from,to,speed,angle]=tools.querySelectorAll('select,input');
 const [speedText,angleText]=tools.querySelectorAll('output');
 const launch=tools.querySelector('button'),prediction=tools.querySelector('small');
 let shot=null,closeTime=0,drag=null;
 const chart=tools.querySelector('canvas'),chartCtx=chart.getContext('2d');
 let cached;
 function forecast(source,target){
  const key=[source,target,speed.value,angle.value].join('/');
  if(cached?.key!==key)cached={key,data:predictImpact(launchList(),source,target,+speed.value,+angle.value)};
  return cached.data;
 }
 function preview(){
  const a=sim.list.find(b=>b.id===+from.value),b=sim.list.find(b=>b.id===+to.value);
  launch.disabled=!a||!b||a===b;
  speed.min=1;
  chart.style.display=launch.disabled?'none':'block';
  if(!launch.disabled){
   const result=forecast(a.id,b.id);
   plotTrajectory(chartCtx,result);
   speed.min=Math.max(1,result.min);
   if(+speed.value<result.min)speed.value=result.min;
   prediction.textContent=t('Expected contact ≈ ','अनुमानित टक्कर ≈ ')+(result.event?.speed.toFixed(2)??'—')+' km/s · '+t('Minimum entry ','न्यूनतम शुरुआती गति ')+speed.min+' km/s';
  }else prediction.textContent=t('Choose two different planets.','दो अलग ग्रह चुनें।');
  speedText.textContent=speed.value+' km/s';angleText.textContent=angle.value+'°';
 }
 function choices(){
  const planets=sim.list.filter(b=>(b.id>0&&b.id<9)||(b.id===10&&!rocheDemo));
  for(const el of [from,to]){
   const old=el.value||String(el===from?4:3);
   el.innerHTML=planets.map(b=>`<option value="${b.id}">${label(b)}</option>`).join('');
   if(planets.some(b=>b.id===+old))el.value=old;
  }
  if(from.value===to.value&&planets.length>1)to.value=planets.find(b=>b.id!==+from.value).id;
  preview();
 }
 for(const el of [from,to,speed,angle])el.oninput=preview;
 launch.onclick=()=>{
  if(rocheDemo){rocheDemo=false;off.add(10)}
  setCinema(false);pitch.value=yaw.value=0;
  demo=false;
  shot={a:+from.value,b:+to.value,speed:+speed.value,angle:+angle.value};
  focus.value='body';build(shot.b);canvas.scrollIntoView?.({block:'nearest'});play.click();
 };
 function point(e){
  const rect=canvas.getBoundingClientRect();
  const x=(e.clientX-rect.left)*960/rect.width,y=(e.clientY-rect.top)*680/rect.height;
  const d=p=>Math.hypot(p.x-x,p.y-y);
  const hit=hits.slice().sort((a,b)=>d(a)-d(b))[0];
  return {x,y,hit:hit&&d(hit)<30?hit:null};
 }
 const planet=p=>p&&((p.id>0&&p.id<9)||(p.id===10&&!rocheDemo));
 canvas.style.touchAction='none';
 canvas.style.cursor='grab';
 canvas.onpointerdown=e=>{
  if(drag||e.button!==0)return;
  const {hit}=point(e);
  if(!hit){
   setCinema(false);pan={x:e.clientX,y:e.clientY,a:+yaw.value,b:+pitch.value,id:e.pointerId};
   canvas.setPointerCapture(e.pointerId);return;
  }
  drag={...hit,pointer:e.pointerId,running:!!frame};
  canvas.setPointerCapture(e.pointerId);stop();canvas.style.cursor='grabbing';
 };
 canvas.onpointermove=e=>{
  if(pan&&pan.id===e.pointerId){
   yaw.value=((pan.a+(e.clientX-pan.x)*.6)%360+360)%360;
   pitch.value=Math.min(90,Math.max(-90,pan.b+(e.clientY-pan.y)*.5));draw();return;
  }
  if(!drag||drag.pointer!==e.pointerId||!planet(drag))return;
  const {x,y,hit}=point(e);draw();
  const candidates=hits.filter(p=>planet(p)&&p.id!==drag.id);
  const distTo=p=>Math.hypot(x-p.x,y-p.y);
  const nearest=candidates.sort((a,b)=>distTo(a)-distTo(b))[0];
  c.save();c.fillStyle=colors[drag.id];c.beginPath();c.arc(x,y,11,0,7);c.fill();
  if(nearest){
   const valid=hit===nearest;
   c.strokeStyle=valid?'#ffb375':'#80ebff';c.lineWidth=3;
   c.beginPath();c.arc(nearest.x,nearest.y,24,0,7);c.stroke();
   const data=forecast(drag.id,nearest.id);
   c.translate(x>480?10:504,y>340?14:441);c.scale(.62,.62);
   plotTrajectory(c,data);
  }
  c.restore();
 };
 function finish(e){
  if(pan?.id===e.pointerId){pan=null;return}
  if(!drag||drag.pointer!==e.pointerId)return;
  const start=drag;drag=null;canvas.style.cursor='grab';
  const hit=e.type==='pointerup'?point(e).hit:null;
  if(planet(start)&&planet(hit)&&hit.id!==start.id){
   from.value=start.id;to.value=hit.id;preview();draw();
   status.textContent=name(start.id)+' → '+name(hit.id)+t(' · Set speed and angle, then launch.',' · गति और कोण सेट करके टक्कर शुरू करें।');
   tools.scrollIntoView?.({block:'nearest'});return;
  }
  if(hit?.id===start.id){body.value=start.id;select()}else draw();
  if(start.running)play.click();
 }
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=finish;
 play.onclick=()=>{
  if(frame)return stop();
  last=performance.now();play.textContent=t('Pause','रोकें');frame=requestAnimationFrame(tick);
 };
 function startImpact(speed){
  preset(0);demo=speed;zoom.value=speed===3?2.2:.1;focus.value='body';build(3);play.click();
 }
 demoButton.onclick=()=>startImpact(3);
 box.querySelector('#sb-fast').onclick=()=>startImpact(55);
 box.querySelector('#sb-skim').onclick=()=>startImpact(25);
 box.querySelector('#sb-chip').onclick=()=>startImpact(20);
 replay.onclick=()=>{effect=sim.impacts.at(-1);age=0;draw();if(!frame)play.click()};
 restart.onclick=()=>build();step.onclick=()=>{stop();advance(1)};
 const observer=new IntersectionObserver(([e])=>{if(!e.isIntersecting)stop()});
 observer.observe(box);document.addEventListener('visibilitychange',stop);
 build(3);
 return ()=>{analysis.clear();stop();observer.disconnect();document.removeEventListener('visibilitychange',stop)};
}
