import {mountLab} from './time-lab.js';
let lab;
import {EclipticLongitude,HelioDistance,MoonPhase} from './vendor/astronomy.js';

const $=id=>document.getElementById(id);
const first=$('first'),last=$('last'),seek=$('seek'),play=$('play'),reverse=$('reverse');
const day=86400000,offset=330*60000;
const dateString=t=>new Date(t+offset).toISOString().slice(0,10);
const format=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});
const phases=['New Moon','Waxing crescent','First quarter','Waxing gibbous','Full Moon','Waning gibbous','Last quarter','Waning crescent'];
const colors=['#c3bab3','#fbd499','#50b8ff','#ff825f','#eca880','#f4d788','#85e5db','#718ffa'];
let start,end,time,direction=1,focus=2,frame=0,previous=0;
const worlds=['Mercury','Venus','Earth','Mars','Jupiter','Saturn','Uranus','Neptune'].map((name,i)=>{
 const ring=document.createElement('div'),dot=document.createElement('div'),button=document.createElement('button');
 ring.className='tm-ring';
 ring.style.width=(15+i*11)+'%';
 dot.className='tm-planet';
 button.style.setProperty('--dot',colors[i]);
 dot.style.setProperty('--dot',colors[i]);
 button.textContent=name;
 button.onclick=()=>select(i);
 ring.append(dot);
 $('dial').append(ring);
 $('legend').append(button);
 return {name,dot,button};
});
function select(i){
 focus=i;
 worlds.forEach(({button,dot},j)=>{
  button.setAttribute('aria-pressed',i===j);
  dot.classList.toggle('focused',i===j);
 });
 const name=worlds[i].name;
 $('worldLink').textContent=name+' profile ↗';
 $('worldLink').href='planets.html#'+name.toLowerCase();
 draw();
}
function draw(){
 const date=new Date(time);
 lab?.update(time);
 const label=format.format(date);
 $('moment').textContent=label;
 seek.value=Math.round(10000*(time-start)/(end-start));
 seek.setAttribute('aria-valuetext',label+' IST');
 worlds.forEach(({name,dot},i)=>{
  const degrees=EclipticLongitude(name,date);
  const angle=degrees*Math.PI/180;
  dot.style.left=(50+50*Math.cos(angle))+'%';
  dot.style.top=(50-50*Math.sin(angle))+'%';
  if(i===focus){
   $('longitude').textContent=degrees.toFixed(2)+'°';
   $('sunDistance').textContent=HelioDistance(name,date).toFixed(4)+' AU';
  }
 });
 $('phase').textContent=phases[Math.round(MoonPhase(date)/45)%8];
}
function pause(){
 cancelAnimationFrame(frame);
 frame=0;play.textContent='Play';
}
function range(){
 pause();
 const from=first.valueAsNumber-offset;
 const until=last.valueAsNumber-offset+day-1;
 const invalid=!first.value||!last.value||!first.validity.valid||!last.validity.valid||until<from;
 $('dateWarning').textContent=invalid?'Choose dates in order between 1900 and 2100.':'';
 play.disabled=seek.disabled=invalid;
 if(invalid)return;
 start=from;end=until;
 time=start;
 draw();
}
function jump(t,note=''){
 $('eventInfo').textContent=note;
 first.value=dateString(Math.max(Date.UTC(1900,0,1),t-182*day));
 last.value=dateString(Math.min(Date.UTC(2100,11,31),t+182*day));
 range();
 time=t;
 draw();
}
for(const input of [first,last]){
 input.min='1900-01-01';input.max='2100-12-31';
 input.onchange=()=>{range();$('eventInfo').textContent=''};
}
seek.oninput=()=>{pause();time=start+(end-start)*seek.valueAsNumber/10000;draw()};
reverse.onclick=()=>{
 direction*=-1;
 reverse.setAttribute('aria-pressed',direction<0);
};
const duration=$('duration');
function tick(now){
 if(now-previous>=40){
  time+=direction*(end-start)*(now-previous)/(1000*Number(duration.value));
  previous=now;
  time=Math.min(end,Math.max(start,time));
  draw();
  if(time===start||time===end){pause();return}
 }
 frame=requestAnimationFrame(tick);
}
play.onclick=()=>{
 if(frame){pause();return}
 if(direction===1&&time>=end)time=start;
 if(direction===-1&&time<=start)time=end;
 previous=performance.now();
 play.textContent='Pause';
 frame=requestAnimationFrame(tick);
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)pause()}).observe($('replay'));
$('now').onclick=()=>jump(Date.now());
for(const [label,instant,index,note] of [
 ['Apollo 11 · 1969','1969-07-20T20:17Z',2,'Eagle touched down in the Sea of Tranquility.'],
 ['Voyager 2 · 1989','1989-08-25T03:56Z',7,'Voyager 2 made its closest approach to Neptune.'],
 ['Perseverance · 2021','2021-02-18T20:55Z',3,'Earth received confirmation of the rover’s landing in Jezero Crater.'],
 ['Chandrayaan-3 · 2023','2023-08-23T12:33Z',2,'Vikram landed near the Moon’s south polar region.']
]){
 const button=document.createElement('button');
 button.textContent=label;
 button.onclick=()=>{
  const t=Date.parse(instant);
  jump(t,format.format(t)+' IST · '+note);
  select(index);
  $('replay').scrollIntoView({block:'start'});
 };
 $('epochs').append(button);
}
jump(Date.now());
select(2);

lab=mountLab({worlds,jump,pause,format,dateString,day,offset,getTime:()=>time});
lab.update(time);

// Transfer UTC instants, independent of the browser's local time zone.
const transfer=document.createElement('div');
transfer.className='tm-row';
transfer.innerHTML='<button type="button" id="sendMoment">View moment in 3D</button><button type="button" id="sendRange">Replay range in 3D</button>';
$('dateWarning').after(transfer);
const transferNote=document.createElement('p');
transferNote.className='tm-note';
const transferHelp='The 3D Solar System shows the same instants in UTC, 5 h 30 min behind IST.';
transferNote.textContent=transferHelp;
transfer.after(transferNote);
function openMap(range){
 pause();
 if(play.disabled)return;
 if((range?start:time)<Date.UTC(1900,0,1)){
  transferNote.textContent="3D begins at 05:30 IST on 1 January 1900. Choose a later moment or start date.";return;
 }
 const params=new URLSearchParams({mode:range?'timeline':'date'});
 const seconds=t=>Math.floor(t/1000)*1000;
 if(range){
  params.set('from',seconds(start));
  params.set('to',seconds(end));
 }else params.set('moment',seconds(time));
 location.assign('solar-system.html?'+params+'#system');
}
$('sendMoment').onclick=()=>openMap(false);
$('sendRange').onclick=()=>openMap(true);
for(const input of [first,last])input.addEventListener('change',()=>{
 transferNote.textContent=transferHelp;
 $('sendMoment').disabled=$('sendRange').disabled=play.disabled;
});
