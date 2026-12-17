import {bodies} from './data.js';
import {planetDetails,planetFactSource} from './planets.js';
import {createPlanetRenderer,surfaceViews} from './planet-renderer.js';

const worlds=bodies.filter(b=>b.category==='Planets');
const $=selector=>document.querySelector(selector);
const canvas=$('canvas'),fallback=$('.model img'),motion=matchMedia('(prefers-reduced-motion: reduce)');
let renderer,body,texture,view,frame,last=0,visible=false,spin=!motion.matches;
const touches=new Map();
try{renderer=createPlanetRenderer(canvas)}catch{}
function paint(t){
  if(!texture||!visible||document.hidden)return;
  if(spin&&!touches.size){
    const reverse=['venus','uranus'].includes(body.id);
    view.yaw+=(reverse?-1:1)*Math.min(60,t-last)*.00017;
    frame=requestAnimationFrame(paint);
  }
  last=t;
  renderer.draw(body,texture,view);
  fallback.hidden=true;
}
function refresh(){
  cancelAnimationFrame(frame);
  paint(performance.now());
}
function reset(){
  view={...surfaceViews[body.id],zoom:1.08};
  refresh();
}
function zoom(factor){
  view.zoom=Math.min(3,Math.max(.65,view.zoom*factor));
  refresh();
}
function rotate(x,y){
  view.yaw+=x;
  view.pitch=Math.max(-1.5,Math.min(1.5,view.pitch+y));
  refresh();
}
function playback(value){
  spin=value;
  $('#spin').textContent=spin?'Pause spin':'Start spin';
  refresh();
}
function node(tag,text){
  const el=document.createElement(tag);el.textContent=text;return el;
}
async function select(){
  body=worlds.find(b=>b.id===location.hash.slice(1))||worlds[2];
  const {id,name,description,type,facts}=body,info=planetDetails[id];
  document.title=name+' · Planets — ORBIT';
  for(const item of $('#choices').children)item.setAttribute('aria-pressed',item.value===id);
  $('#type').textContent='0'+(worlds.indexOf(body)+1)+' / '+type;
  $('h1').textContent=name;
  $('#intro').textContent=description;
  $('#air').textContent=info.atmosphere;
  $('#climate').textContent=info.climate;
  $('#profile').href='solar-system.html?body='+id+'#explore';
  $('#source').href='https://science.nasa.gov/'+id+'/facts/';
  $('#data').href=planetFactSource;
  $('dl').replaceChildren(...Object.entries({...facts,Temperature:info.temperature}).flatMap(([k,v])=>[node('dt',k),node('dd',v)]));
  $('#journeys').replaceChildren(...info.missions.map(([title,agency,story,url])=>{
    const item=document.createElement('details'),summary=node('summary',title),link=node('a','Mission source ↗');
    summary.append(node('small',agency));link.href=url;
    item.append(summary,node('p',story),link);return item;
  }));
  texture=null;reset();
  $('.picture').style.setProperty('--glow',body.color+'35');
  fallback.src='assets/'+id+'.webp';fallback.alt=name;fallback.hidden=false;
  canvas.style.opacity=0;
  $('.tools').hidden=true;
  $('#hint').textContent='Loading 3D model…';
  try{
    const loaded=await renderer.load(id);
    if(body.id!==id)return;
    texture=loaded;refresh();
    canvas.style.opacity=1;
    $('.tools').hidden=false;
    $('#hint').textContent='Drag to rotate · Pinch to zoom · Illustrative spin';
  }catch{
    if(body.id===id)$('#hint').textContent='3D unavailable · Still image';
  }
}
for(const planet of worlds){
  const button=node('button',planet.name),img=new Image();
  img.src='assets/'+planet.id+'.webp';img.alt='';
  button.prepend(img);button.value=planet.id;
  button.onclick=()=>{location.hash=planet.id};
  $('#choices').append(button);
}
$('#spin').onclick=()=>playback(!spin);
$('#home').onclick=reset;
$('#in').onclick=()=>zoom(1.2);
$('#out').onclick=()=>zoom(1/1.2);
canvas.onkeydown=e=>{
  const keys={ArrowUp:()=>rotate(0,-.12),ArrowDown:()=>rotate(0,.12),ArrowLeft:()=>rotate(-.16,0),ArrowRight:()=>rotate(.16,0),'+':()=>zoom(1.2),'-':()=>zoom(.83),Home:reset};
  if(Object.hasOwn(keys,e.key)){e.preventDefault();keys[e.key]()}
};
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,e);
};
function distance(){
  const [a,b]=touches.values();
  return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
}
canvas.onpointermove=e=>{
  const last=touches.get(e.pointerId);
  if(!last)return;
  const before=touches.size===2?distance():0;
  touches.set(e.pointerId,e);
  if(before>1)zoom(distance()/before);
  else if(touches.size===1)rotate((e.clientX-last.clientX)*.012,(e.clientY-last.clientY)*.012);
};
canvas.onlostpointercapture=e=>{touches.delete(e.pointerId);refresh()};
new ResizeObserver(()=>{
  canvas.width=canvas.height=Math.min(1400,Math.round(canvas.clientWidth*devicePixelRatio));
  refresh();
}).observe(canvas);
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;refresh()}).observe(canvas);
document.addEventListener('visibilitychange',refresh);
window.addEventListener('hashchange',select);
motion.addEventListener('change',()=>playback(!motion.matches));
playback(spin);select();
