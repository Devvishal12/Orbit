import { fullProfileUrl } from './profile-links.js';
import {bodies} from './data.js';
import {smallBodyDetails,smallBodyOrbitSource} from './small-bodies.js';

const ui=Object.fromEntries([...document.querySelectorAll('#trail [id],#trail')].map(el=>[el.id,el]));
const choices=bodies.filter(b=>['Asteroids','Comets'].includes(b.category)&&smallBodyDetails[b.id]);
for(const b of choices)ui.visitor.add(new Option(b.name,b.id));
ui.visitor.value='bennu';
let playing=false,visible=false,frame,last,progress,axis,minor,orbit;

function draw(){
  const [a,,,e,inclination]=orbit;
  // Mean anomaly is proportional to elapsed time. Solve Kepler's equation by bisection.
  const mean=progress*2*Math.PI;
  let low=0,high=2*Math.PI;
  for(let i=0;i<24;i++){
    const mid=(low+high)/2;
    if(mid-e*Math.sin(mid)<mean)low=mid;
    else high=mid;
  }
  const angle=(low+high)/2;
  const radius=a*(1-e*Math.cos(angle));
  const speed=29.7847*Math.sqrt(2/radius-1/a);
  const y=minor*Math.sin(angle)*(inclination>90?1:-1);
  ui.traveller.setAttribute('transform','translate('+axis*Math.cos(angle)+' '+y+')');
  ui.distance.textContent=radius.toFixed(3)+' AU';
  ui.velocity.textContent=speed.toFixed(1)+' km/s';
  ui.elapsed.textContent=(progress*100).toFixed(1)+'% elapsed';
  ui.phase.value=Math.round(progress*10000);
}
function tick(now){
  if(last && now-last<32){frame=requestAnimationFrame(tick);return}
  if(last)progress=(progress+(now-last)/30000)%1;
  last=now;
  draw();
  frame=requestAnimationFrame(tick);
}
function schedule(){
  cancelAnimationFrame(frame);
  last=0;
  ui.run.textContent=playing?'Pause orbit':'Play orbit';
  if(playing&&visible&&!document.hidden)frame=requestAnimationFrame(tick);
}
function select(){
  const {id,name}=choices.find(b=>b.id===ui.visitor.value);
  const details=smallBodyDetails[id];
  orbit=details.orbit;
  const [,near,far,e,,years]=orbit;
  axis=Math.min(240,166/Math.sqrt(1-e*e));
  minor=axis*Math.sqrt(1-e*e);
  ui.track.setAttribute('rx',axis);
  ui.track.setAttribute('ry',minor);
  ui['star-point'].setAttribute('transform','translate('+axis*e+' 0)');
  ui.period.textContent=years+' yr';
  ui['visitor-name'].textContent=name;
  ui.size.textContent=details.size.join(' · ');
  ui.route.textContent=details.orbitNote;
  ui.extremes.textContent='Closest approach to the Sun · '+near+' AU. Farthest point · '+far+' AU.';
  ui.material.textContent=details.composition;
  ui.discovery.textContent=details.discovery.join(' · ');
  ui.visits.replaceChildren();
  for(const [mission,date,note,url] of details.missions){
    const p=document.createElement('p'),link=document.createElement('a');
    link.href=url;link.textContent=mission+' ↗';
    p.append(link,' · '+date+' — '+note);
    ui.visits.append(p);
  }
  ui.profile.href=fullProfileUrl(id);
  ui.elements.href=smallBodyOrbitSource(details.designation);
  const image=document.getElementById('portrait');
  image.alt=name;image.src='assets/'+id+'.webp';
  progress=.09;
  draw();
  schedule();
}
ui.run.onclick=()=>{playing=!playing;schedule()};
ui.phase.oninput=()=>{playing=false;schedule();progress=Number(ui.phase.value)/10000;draw()};
ui.visitor.onchange=select;
select();
ui.trail.hidden=false;
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;schedule()}).observe(ui.track.closest('figure'));
document.addEventListener('visibilitychange',schedule);
