import * as A from './vendor/astronomy.js';
import {smallBodyDetails} from './small-bodies.js';

const $=id=>document.getElementById(id);
export function events({getTime,worlds,stamp,valid,jump,day,pause}){
 $('replay').insertAdjacentHTML('beforeend',`
 <div class="instrument" id="eclipses"><small>04 / SHADOW LAB</small><h3>Eclipses & full moons</h3>
 <div class="tools"><select id="shadowMode" aria-label="Eclipse type"><option>Solar eclipse</option><option>Lunar eclipse</option></select><button id="shadowPlay">Play crossing</button><label>Viewing angle<input type="range" id="viewAngle" min="0" max="75" value="18"></label></div>
 <canvas id="shadowModel" width="900" height="330"></canvas>
 <label>Approach → alignment → departure<input type="range" id="cross" min="-100" max="100" value="0"></label>
 <p id="shadowText"></p><p class="note">Illustrative 3D geometry, with sizes and motion exaggerated. The event calendar gives global peaks. Local visibility varies. Never look directly at the Sun without certified solar protection.</p>
 <div class="tools"><button id="pastEvents">Previous 12 months</button><button id="futureEvents">Next 12 months</button></div>
 <div class="instruments"><div><b id="anchor"></b><p>Choose a peak to load it in the orbital replay.</p><div id="eclipseList" class="log"></div></div>
 <div><b>Full moons · Earth–Moon distance</b><p>Here, a supermoon means a full moon within 360,000 km of Earth's centre. A blood moon is a total lunar eclipse.</p><div id="fullList" class="log"></div></div></div></div>
 <div class="instruments">
 <div class="instrument" id="align"><small>05 / APPARENT ALIGNMENTS</small><h3>Close encounters</h3>
 <p>Find close approaches in Earth's sky over 365 days from the replay time. Choose two planets to see their closest approach, even beyond 5°.</p>
 <div class="tools"><select id="p1" aria-label="First planet"></select><select id="p2" aria-label="Second planet"></select><button id="scan">Search</button></div>
 <p id="scanText"></p><div class="log" id="pairs"></div><p class="note">Geocentric angular separation. Daily samples refined near minima. Use the city sky to check the horizon and daylight.</p></div>
 <div class="instrument" id="comets"><small>06 / ICE & DUST</small><h3>Comet tracker</h3>
 <div class="tools"><select id="visitorId" aria-label="Comet"><option value="halley">1P / Halley</option><option value="67p">67P / Churyumov–Gerasimenko</option></select><button id="syncComet">Use replay date</button></div>
 <canvas width="600" height="340" id="cometPath"></canvas>
 <label>Perihelion → aphelion → perihelion<input type="range" min="0" max="10000" id="cometTime"></label>
 <output class="readout" id="cometValue"></output><p id="orbitNotes"></p>
 <p class="note">Approximate position in the comet’s own orbital plane from fixed elements. Planetary perturbations shift return dates. Do not use this model to aim a telescope.</p><a href="asteroids-comets.html#trail">Explore small bodies ↗</a></div></div>`);
 const c=$('shadowModel').getContext('2d');
 function shadow(){
  const solar=!$('shadowMode').selectedIndex;
  const angle=$('viewAngle').valueAsNumber*Math.PI/180;
  const shift=$('cross').valueAsNumber*1.05;
  const project=(x,y)=>[450+x*Math.cos(angle),165+y,1+x*Math.sin(angle)/1700];
  const earth=solar?300:0,moon=solar?0:300;
  const bodies=[[-320,0,72,'#ffbd54','Sun'],[earth,0,40,'#459cff','Earth'],[moon,shift,19,'#d5d5df','Moon']];
  c.clearRect(0,0,900,330);
  const [x,y]=project(0,solar?shift:0),[end]=project(410,0);
  const w=solar?19:40;
  c.fillStyle='#718cb75c';c.beginPath();c.moveTo(x,y-w);c.lineTo(end,y-78+shift*(solar?1:0));c.lineTo(end,y+78+shift*(solar?1:0));c.lineTo(x,y+w);c.fill();
  c.fillStyle='#03040d';c.beginPath();c.moveTo(x,y-w);c.lineTo(end,y+shift*(solar?1:0));c.lineTo(x,y+w);c.fill();
  for(const [a,b,size,color,name] of bodies.sort((p,q)=>p[0]-q[0])){
   const [u,v,k]=project(a,b),r=size*k;
   const grad=c.createRadialGradient(u-r*.46,v-r*.2,0,u,v,r);
   grad.addColorStop(0,'#fff9e4');grad.addColorStop(.44,color);grad.addColorStop(1,name==='Sun'?'#ff8020':'#0b1227');
   c.beginPath();c.arc(u,v,r,0,7);c.fillStyle=grad;c.fill();
   if(!solar&&name==='Moon'&&Math.abs(shift)<27){c.fillStyle='rgba(143,45,18,'+(.94*(1-Math.abs(shift)/27))+')';c.fill()}
   if(solar&&name==='Earth'&&Math.abs(shift)<20){c.beginPath();c.arc(u-r*.55,v+shift*1.4,8,0,7);c.fillStyle='#070b16';c.fill()}
   c.font='20px sans-serif';c.textAlign='center';c.fillStyle='white';c.fillText(name,u,23);
  }
  $('shadowText').textContent=solar?'Sun → Moon → Earth. Only observers inside the Moon’s narrow central shadow can see totality during a total solar eclipse.':'Sun → Earth → Moon. Earth blocks direct sunlight. Red light refracted through the atmosphere can illuminate the Moon during totality.';
 }
 let frame,resume=false;
 function stop(){cancelAnimationFrame(frame);frame=0;$('shadowPlay').textContent='Play crossing'}
 $('shadowPlay').onclick=()=>{
  if(frame){stop();resume=true;return}
  const initial=$('cross').valueAsNumber;
  const start=performance.now()-(resume?(initial+100)*40:0);$('shadowPlay').textContent='Pause';
  function move(now){
   const p=Math.min(1,(now-start)/8000);
   $('cross').value=p*200-100;shadow();
   if(p<1)frame=requestAnimationFrame(move);else{resume=false;stop()}
  }
  frame=requestAnimationFrame(move);
 };
 $('cross').oninput=()=>{stop();resume=true;shadow()};
 new IntersectionObserver(([entry])=>{if(!entry.isIntersecting&&frame){stop();resume=true}}).observe($('shadowModel'));
 $('viewAngle').oninput=shadow;$('shadowMode').onchange=shadow;shadow();
 function row(id,t,title,type){
  const button=document.createElement('button'),label=document.createElement('b');
  label.textContent=title;button.append(label,stamp(t));
  button.onclick=()=>{
   if(type!==undefined){stop();resume=false;$('shadowMode').selectedIndex=type;$('cross').value=0;shadow()}
   jump(t,title+' · '+stamp(t));$('replay').scrollIntoView();
  };
  $(id).append(button);
 }
 function calendar(past){
  const t=getTime(),from=t-(past?365:0)*day,to=from+365*day;
  $('anchor').textContent=stamp(from)+' → '+stamp(to);
  $('eclipseList').replaceChildren();$('fullList').replaceChildren();
  const list=[];
  [A.SearchGlobalSolarEclipse,A.SearchLunarEclipse].forEach((search,type)=>{
   let cursor=from;
   for(let i=0;i<6;i++){
    const e=search(new Date(cursor)),peak=+e.peak.date;
    if(peak>to)break;
    if(valid(peak))list.push([peak,e.kind+(type?' lunar':' solar')+' eclipse'+(type&&e.kind==='total'?' · Blood moon':''),type]);
    cursor=peak+10*day;
   }
  });
  list.sort((a,b)=>a[0]-b[0]).forEach(args=>row('eclipseList',...args));
  let cursor=from;
  for(let i=0;i<14;i++){
   const date=A.SearchMoonPhase(180,new Date(cursor),32).date;
   if(+date>to)break;
   const km=Math.round(A.GeoMoon(date).Length()*A.KM_PER_AU);
   if(valid(+date))row('fullList',+date,(km<=360000?'Supermoon':'Full moon')+' · '+km.toLocaleString('en-US')+' km');
   cursor=+date+day;
  }
  for(const id of ['fullList','eclipseList'])if(!$(id).children.length)$(id).textContent='No events within the supported date range.';
 }
 $('pastEvents').onclick=()=>{pause();calendar(true)};
 $('futureEvents').onclick=()=>{pause();calendar(false)};
 const names=worlds.map(w=>w.name).filter(n=>n!=='Earth');
 for(const id of ['p1','p2'])for(const name of ['All planets',...names])$(id).add(new Option(name));
 function search(){
  const t=getTime(),x=$('p1').value,y=$('p2').value;
  $('pairs').replaceChildren();
  if(x===y&&names.includes(x)){$('scanText').textContent='Choose two different planets.';return}
  const positions=[];
  for(let d=0;d<=365&&valid(t+d*day);d++)positions.push(names.map(n=>A.GeoVector(n,new Date(t+d*day),true)));
  const results=[];
  names.forEach((a,i)=>names.slice(i+1).forEach((b,k)=>{
   if([x,y].some(n=>names.includes(n)&&n!==a&&n!==b))return;
   const sep=positions.map(p=>A.AngleBetween(p[i],p[i+1+k]));
   const angle=ms=>A.AngleBetween(A.GeoVector(a,new Date(ms),true),A.GeoVector(b,new Date(ms),true));
   for(let d=0;d<sep.length;d++){
    if(sep[d]>sep[d-1]||sep[d]>sep[d+1])continue;
    let start=t+Math.max(0,d-1)*day,end=t+Math.min(d+1,sep.length-1)*day;
    for(let j=0;j<20;j++){
     const third=(end-start)/3;
     if(angle(start+third)<angle(end-third))end-=third;else start+=third;
    }
    const when=(start+end)/2,delta=angle(when);
    if(delta<=5||names.includes(x)&&names.includes(y))results.push({when,delta,a,b});
   }
  }));
  $('scanText').textContent=stamp(t)+' · '+results.length+' approaches · closest first';
  results.sort((a,b)=>a.delta-b.delta).forEach(r=>row('pairs',r.when,r.a+' / '+r.b+' · '+r.delta.toFixed(2)+'°'));
 }
 $('scan').onclick=()=>{pause();search()};
 let epoch;
 function comet(sync){
  const id=$('visitorId').value,details=smallBodyDetails[id];
  const [a,,,e,,years]=details.orbit;
  const period=years*365.25*day,ref=Date.parse(id==='halley'?'1986-02-09':'2021-11-02');
  if(sync){
   const t=getTime();epoch=ref+Math.floor((t-ref)/period)*period;
   $('cometTime').value=(t-epoch)/period*10000;
  }
  const p=$('cometTime').valueAsNumber/10000;
  let low=0,high=2*Math.PI;
  for(let i=0;i<32;i++){
   const mid=(low+high)/2;
   if(mid-e*Math.sin(mid)<2*Math.PI*p)low=mid;else high=mid;
  }
  const r=a*(1-e*Math.cos(low)),b=124*Math.sqrt(1-e*e);
  const ctx=$('cometPath').getContext('2d');ctx.clearRect(0,0,600,340);
  ctx.beginPath();ctx.ellipse(300,170,260,b,0,0,7);ctx.strokeStyle='#759acb';ctx.lineWidth=2;ctx.stroke();
  for(const [x,y,color] of [[300+260*e,170,'#ffc65a'],[300+260*Math.cos(low),170-b*Math.sin(low),'#78f3ff']]){
   ctx.beginPath();ctx.arc(x,y,8,0,7);ctx.fillStyle=color;ctx.fill();
  }
  ctx.font='18px sans-serif';ctx.fillStyle='white';ctx.fillText('Gold · Sun      Cyan · comet      Diagram compressed vertically',16,320);
  $('cometValue').textContent=stamp(epoch+p*period)+' · '+r.toFixed(2)+' AU · '+(29.7847*Math.sqrt(2/r-1/a)).toFixed(1)+' km/s';
  $('orbitNotes').textContent=details.orbitNote;
 }
 $('cometTime').oninput=()=>comet(false);$('visitorId').onchange=$('syncComet').onclick=()=>comet(true);comet(true);
 const lazy=new IntersectionObserver(entries=>entries.forEach(entry=>{
  if(!entry.isIntersecting)return;
  lazy.unobserve(entry.target);
  if(entry.target.id==='align')search();else calendar(false);
 }));
 lazy.observe($('align'));lazy.observe($('eclipses'));
}
