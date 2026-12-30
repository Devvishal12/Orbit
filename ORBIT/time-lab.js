import {withButtonFeedback} from './action-feedback.js';
import * as A from './vendor/astronomy.js';
import {stage} from './time-stage.js';
import {events} from './time-events.js';
import {archive} from './time-archive.js';

const $=id=>document.getElementById(id);
const periods=[[87.969,1407.6],[224.701,5832.5],[365.256,23.934],[686.98,24.623],[4332.59,9.925],[10759.22,10.66],[30688.5,17.24],[60182,16.11]];
export function mountLab(api){
 const {worlds,jump,pause,format,dateString,day,offset,getTime}=api;
 const render=stage(api);
 $('replay').insertAdjacentHTML('beforeend',`
 <div class="tools"><button id="bookmark">Save moment</button><button id="copyMoment">Copy link</button><select aria-label="Saved moments" id="saved"></select><button id="forget">Remove saved moment</button></div>
 <p id="saveStatus" role="status"></p><input id="manualCopy" aria-label="Copy link manually" readonly hidden>
 <div class="tools"><a href="#personal">Birthday & comparison</a><a href="#skyLab">Your sky</a><a href="#eclipses">Eclipses</a><a href="#align">Conjunctions</a><a href="#comets">Comets</a><a href="#missionsLab">Mission replay</a></div>
 <div class="instrument" id="personal"><small>02 / PERSONAL OBSERVATORY</small><h3>Two moments, eight worlds</h3>
 <p>Enter your birthday to see the planets at birth and your age today in local years. Your birthday stays in this browser unless you share that moment.</p>
 <div class="tools"><label>Birthday · IST<input type="date" id="birth" min="1900-01-01" max="${dateString(Date.now())}"></label><label>Time · IST<input type="time" id="birthTime" value="12:00"></label><button id="born">View birth sky</button></div>
 <div class="tools"><label>Moment A · IST<input id="dateA" type="datetime-local"></label><label>Moment B · IST<input id="dateB" type="datetime-local"></label><button id="compare">Compare</button></div>
 <p id="pairStatus" role="status"></p>
 <div class="instruments"><canvas id="chartA" width="550" height="510"></canvas><canvas id="chartB" width="550" height="510"></canvas></div>
 <div class="table-wrap"><table><thead><tr><th>Planet</th><th>A</th><th>B</th><th>Shortest shift</th><th>Rotation · h</th><th>Year · Earth days</th><th>Age today</th></tr></thead><tbody id="periods"></tbody></table></div>
 <p class="note">Angles are measured from the Sun. The shortest shift ignores full revolutions. Rotation is relative to the stars, not sunrise to sunrise. Venus and Uranus rotate retrograde. Giant planet rotation periods are approximate. <a href="https://nssdc.gsfc.nasa.gov/planetary/factsheet/">NASA fact sheet ↗</a></p></div>
 <div class="instrument" id="skyLab"><small>03 / LOCAL HORIZON</small><h3>What’s above your city?</h3>
 <form class="tools" id="findCity"><label>City<input id="cityName" value="Muzaffarpur" required minlength="2" maxlength="90"></label><button>Search</button><select id="skyCity" aria-label="Matching cities"></select></form>
 <div class="tools"><label>Sky time · IST<input type="datetime-local" id="skyDate"></label><button id="useMoment">Use replay time</button><button id="showSky">Draw sky</button></div>
 <p role="status" id="skyStatus"></p><div class="instruments"><canvas id="skyMap" width="600" height="600"></canvas><div id="altitudes"></div></div>
 <p class="note">Look up with north at the top. The centre is directly overhead. Negative altitude means below the horizon. This calculation excludes clouds, terrain and local light pollution. City search by Open-Meteo.</p></div>`);
 const local=t=>new Date(t+offset).toISOString().slice(0,16);
 const parse=id=>$(id).valueAsNumber-offset;
 const valid=t=>Number.isFinite(t)&&t>=Date.UTC(1900,0,1)-offset&&t<Date.UTC(2101,0,1)-offset;
 const stamp=t=>format.format(t)+' IST';
 const share=new URL(location.href).searchParams.get('moment');
 const init=valid(Number(share))&&share?Number(share):getTime();
 if(share&&valid(Number(share)))jump(init);
 let saved=[];
 try{saved=JSON.parse(localStorage.getItem('orbit-moments')||'[]').filter(valid)}catch{}
 function menu(){
  $('saved').replaceChildren(new Option('Saved moments · '+saved.length,''),...saved.map(t=>new Option(stamp(t),t)));
 }
 function store(){
  menu();
  try{localStorage.setItem('orbit-moments',JSON.stringify(saved));$('saveStatus').textContent='Saved list updated on this device.'}
  catch{$('saveStatus').textContent='Storage unavailable. Changes last only until reload.'}
 }
 menu();
 $('bookmark').onclick=()=>{pause();saved=[...new Set([Math.round(getTime()),...saved])];store()};
 $('saved').onchange=()=>{if($('saved').value)jump(Number($('saved').value))};
 $('forget').onclick=()=>{if($('saved').value){saved=saved.filter(t=>t!==Number($('saved').value));store()}};
 $('copyMoment').onclick=()=>withButtonFeedback($('copyMoment'),async()=>{
  pause();const url=new URL(location.pathname,location.origin);
  url.searchParams.set('moment',Math.round(getTime()));url.hash='replay';
  try{await navigator.clipboard.writeText(url.href);$('saveStatus').textContent='Copied link to '+stamp(getTime());$('manualCopy').hidden=true}
  catch{const field=$('manualCopy');field.hidden=false;field.value=url.href;field.select();return false}
 },{success:'Copied',error:'Copy manually'});
 for(const id of ['dateA','dateB','skyDate']){
  $(id).min='1900-01-01T00:00';$(id).max='2100-12-31T23:59';$(id).value=local(init);
 }
 $('dateB').value=local(valid(init+day*365)?init+day*365:init-day*365);
 function disc(c,x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();
 }
 function chart(id,t){
  const c=$(id).getContext('2d');
  c.clearRect(0,0,550,510);c.font='19px sans-serif';c.fillStyle='white';c.fillText(stamp(t),18,30);
  disc(c,275,270,14,'#ffbc58');
  return worlds.map(({name,dot},i)=>{
   const deg=A.EclipticLongitude(name,new Date(t)),a=deg*Math.PI/180,r=35+i*27;
   c.strokeStyle='#ffffff36';c.beginPath();c.arc(275,270,r,0,7);c.stroke();
   disc(c,275+r*Math.cos(a),270-r*Math.sin(a),8,dot.style.getPropertyValue('--dot'));
   return deg;
  });
 }
 let birth;
 function compare(){
  const a=parse('dateA'),b=parse('dateB');
  if(!valid(a)||!valid(b)){$('pairStatus').textContent='Select two dates between 1900 and 2100.';return}
  const x=chart('chartA',a),y=chart('chartB',b);
  $('pairStatus').textContent='A → B · '+((b-a)/day).toFixed(1)+' Earth days';
  $('periods').innerHTML=worlds.map(({name,dot},i)=>{
   const [year,hours]=periods[i];
   return `<tr><td><span style="color:${dot.style.getPropertyValue('--dot')}">●</span> ${name}</td><td>${x[i].toFixed(1)}°</td><td>${y[i].toFixed(1)}°</td><td>${((y[i]-x[i]+540)%360-180).toFixed(1)}°</td><td>${hours}</td><td>${year}</td><td>${birth===undefined?'—':((Date.now()-birth)/day/year).toFixed(2)+' yr'}</td></tr>`;
  }).join('');
 }
 $('compare').onclick=compare;compare();
 $('born').onclick=()=>{
  const t=parse('birth')+$('birthTime').valueAsNumber;
  if(!valid(t)||t>Date.now()){$('pairStatus').textContent='Choose a past birthday and time from 1900 onwards.';return}
  birth=t;$('dateA').value=$('skyDate').value=local(t);$('dateB').value=local(Date.now());
  jump(t,'Your birth sky · '+stamp(t));compare();sky();
 };
 let cities=[{name:'Muzaffarpur',admin1:'Bihar',country:'India',latitude:26.1226,longitude:85.3906}];
 const menuCity=$('skyCity');
 function fill(){
  menuCity.replaceChildren(...cities.map(c=>new Option([c.name,c.admin1,c.country].filter(Boolean).join(', '))));
  sky();
 }
 let query=0;
 $('findCity').onsubmit=e=>{
  e.preventDefault();
  void withButtonFeedback(e.submitter||e.currentTarget.querySelector('button'),async()=>{
  const id=++query;
  $('skyStatus').textContent='Searching…';
  try{
   const res=await fetch('https://geocoding-api.open-meteo.com/v1/search?count=10&name='+encodeURIComponent($('cityName').value.trim()),{signal:AbortSignal.timeout(12000)});
   const list=(await res.json()).results;if(id!==query)return false;
   if(!list?.length){$('skyStatus').textContent='No matches. Previous location retained.';return false}
   cities=list;fill();
  }catch{if(id===query)$('skyStatus').textContent='Search unavailable. Previous location retained.';return false}
  });
 };
 function sky(){
  const t=parse('skyDate');
  if(!valid(t)){$('skyStatus').textContent='Choose a time between 1900 and 2100.';return}
  const date=new Date(t),city=cities[menuCity.selectedIndex],obs=new A.Observer(city.latitude,city.longitude,0);
  const c=$('skyMap').getContext('2d');c.clearRect(0,0,600,600);
  c.strokeStyle='#87caf764';c.font='19px sans-serif';c.textAlign='center';c.fillStyle='white';
  for(const r of [85,170,255]){c.beginPath();c.arc(300,300,r,0,7);c.stroke()}
  c.fillText('N',300,30);c.fillText('S',300,585);c.fillText('E',22,305);c.fillText('W',578,305);
  const names=['Sun','Moon',...worlds.map(w=>w.name).filter(n=>n!=='Earth')];
  let sun;
  $('altitudes').innerHTML='<table><tr><th>Body</th><th>Altitude</th><th>Azimuth</th></tr>'+names.map((name,i)=>{
   const eq=A.Equator(name,date,obs,true,true);
   const {altitude:h,azimuth:a}=A.Horizon(date,obs,eq.ra,eq.dec,'normal');
   if(!i)sun=h;
   if(h>=0){
    const rad=a*Math.PI/180,r=(90-h)*255/90,x=300-r*Math.sin(rad),y=300-r*Math.cos(rad);
    disc(c,x,y,7,i===0?'#ffbd53':'#8ee5ff');
    c.fillStyle='white';c.fillText(name,Math.max(50,Math.min(550,x)),y+(i%2?25:-14));
   }
   return '<tr><td>'+name+'</td><td>'+h.toFixed(1)+'°</td><td>'+a.toFixed(1)+'°</td></tr>';
  }).join('')+'</table>';
  $('skyStatus').textContent=city.name+' · '+stamp(t)+' · '+(sun>=0?'Daylight may hide planets':sun>-18?'Twilight':'Astronomical night');
 }
 menuCity.onchange=$('showSky').onclick=sky;
 $('useMoment').onclick=()=>{pause();$('skyDate').value=local(getTime());sky()};fill();
 events({...api,stamp,valid});
 archive({...api,stamp,valid});

 return {update:render};
}
