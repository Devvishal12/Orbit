import {landmarks} from './landmarks.js';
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
  if(flight)advance(t);
  else if(spin&&!touches.size){
    const reverse=['venus','uranus'].includes(body.id);
    view.yaw+=(reverse?-1:1)*Math.min(60,t-last)*(previousView ? .000036:.00017);

  }
  if(flight||(spin&&!touches.size))frame=requestAnimationFrame(paint);
  if(hero.classList.contains('inspect'))projectFeature();
  last=t;
  renderer.draw(body,texture,view);
  fallback.hidden=true;
}
function refresh(){
  cancelAnimationFrame(frame);
  paint(performance.now());
}
function reset(){
  clearPlace();
  view={...surfaceViews[body.id],zoom:1.08,light:[-.32,.78,.65]};
  refresh();
}
function zoom(factor){
  flight=null;
  view.zoom=Math.min(3,Math.max(.65,view.zoom*factor));
  refresh();
}
function rotate(x,y){
  flight=null;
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
const hero=$('.picture'),model=$('.model');
const placeButton=node('button','');
placeButton.className='place-button';
const pin=node('button','');
pin.className='feature-pin';
pin.hidden=true;
const card=document.createElement('aside');
card.className='place-card';
card.hidden=true;
card.innerHTML='<button class="dismiss" aria-label="Close location">×</button><small></small><h2></h2><p></p><strong>Atmosphere</strong><p class="composition"></p><button class="recenter">Recenter</button> <a target="_blank" rel="noopener">NASA ↗</a>';
const nasaViews={
  mercury:['PIA10383','Caloris Basin'],
  venus:['PIA00149','Maxwell Montes · Radar'],
  earth:['sts066-158-181','Himalayas · STS-66'],
  mars:['PIA10822','Olympus Mons'],
  jupiter:['PIA00456','Great Red Spot'],
  saturn:['PIA21348','North polar hexagon'],
  uranus:['PIA25951','Polar cyclone · Added color'],
  neptune:['PIA00052','Great Dark Spot · 1989']
};
const photo=node('a','');
photo.className='location-photo';
photo.target='_blank';
photo.rel='noopener';
card.querySelector('h2').after(photo);
model.append(pin);
hero.append(placeButton,card);
const rad=Math.PI/180;
let flight,previousView,tap;
function clearPlace(){
  flight=null;previousView=null;
  hero.classList.remove('located');
  card.hidden=pin.hidden=true;
}
function animateView(target){
  const delta=target.yaw-view.yaw;
  flight={start:performance.now(),from:{...view},to:{...target,yaw:view.yaw+Math.atan2(Math.sin(delta),Math.cos(delta))}};
  refresh();
}
function advance(t){
  const {start,from,to}=flight;
  const f=motion.matches?1:Math.min(1,Math.max(0,(t-start)/1250));
  const k=f*f*(3-2*f);
  for(const key of ['yaw','pitch','zoom'])view[key]=from[key]+(to[key]-from[key])*k;
  if(f===1)flight=null;
}
function locate(){
  if(!texture)return;
  const [name,,lat,lon,description]=landmarks[body.id];
  previousView??={...view};
  hero.classList.add('located');
  card.querySelector('small').textContent=body.name+' / '+(body.id==='neptune'?'Historical storm':worlds.indexOf(body)>3?'Cloud features':'Surface');
  card.querySelector('h2').textContent=name;
  card.querySelector('p').textContent=description;
  card.querySelector('.composition').textContent=planetDetails[body.id].atmosphere;
  card.querySelector('.recenter + a').href=$('#source').href;
  const [id,caption]=nasaViews[body.id];
  if(photo.dataset.asset!==id){
    photo.dataset.asset=id;
    photo.href='https://images.nasa.gov/details/'+id;
    const image=new Image();
    image.alt=caption;
    image.onerror=()=>image.remove();
    image.src='https://images-assets.nasa.gov/image/'+id+'/'+id+'~small.jpg';
    photo.replaceChildren(image,node('span','NASA · '+caption+' ↗'));
  }
  card.scrollTop=0;
  card.hidden=false;
  pin.setAttribute('aria-label','Locate '+name);
  animateView({...view,yaw:-(lon+180)*rad,pitch:lat*rad,zoom:body.id==='saturn'?2.95:2.16});
}
function dismiss(){
  const target=previousView;
  clearPlace();
  if(target)animateView(target);
}
function projectFeature(){
  const [,,lat,lon]=landmarks[body.id],a=lat*rad,b=(lon+180)*rad+view.yaw;
  const x=Math.sin(b)*Math.cos(a),z=Math.cos(b)*Math.cos(a);
  const y=Math.cos(view.pitch)*Math.sin(a)-Math.sin(view.pitch)*z;
  const depth=Math.sin(view.pitch)*Math.sin(a)+Math.cos(view.pitch)*z;
  const scale=(body.id==='saturn' ? .45 : .77)*view.zoom/2;
  const u=.5+scale*(Math.cos(view.roll)*x-Math.sin(view.roll)*y);
  const v=.5-scale*(Math.sin(view.roll)*x+Math.cos(view.roll)*y);
  pin.hidden=depth<.06||Math.hypot(u-.5,v-.5)>.47;
  pin.style.transform='translate('+u*canvas.clientWidth+'px,'+v*canvas.clientHeight+'px) translate(-50%,-50%)';
}
card.querySelector('.dismiss').onclick=dismiss;
placeButton.onclick=pin.onclick=card.querySelector('.recenter').onclick=locate;
canvas.addEventListener('pointerdown',e=>{tap=e.isPrimary?e:null});
canvas.addEventListener('pointermove',e=>{
  if(tap&&Math.hypot(e.clientX-tap.clientX,e.clientY-tap.clientY)>5)tap=null;
});
canvas.addEventListener('pointerup',e=>{
  if(tap&&tap.pointerId===e.pointerId&&hero.classList.contains('inspect')){
    const r=canvas.getBoundingClientRect();
    const distance=Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2);
    if(distance<=r.width*view.zoom*(body.id==='saturn' ? .45 : .77)/2)locate();
  }
  tap=null;
});
for(let i=0;i<210;i++){
  const star=document.createElement('span');
  star.style.cssText='left:'+Math.random()*100+'%;top:'+Math.random()*100+'%;opacity:'+(Math.random()*.64+.13)+';scale:'+(Math.random()*.8+.25);
  $('.stardust').append(star);
}
function inspect(on){
  const old=model.getBoundingClientRect();
  hero.classList.toggle('inspect',on);
  $('.tools').hidden=!on;
  canvas.tabIndex=on?0:-1;
  reset();
  const target=model.getBoundingClientRect();
  if(!motion.matches){
    const x=old.x-target.x+(old.width-target.width)/2,y=old.y-target.y+(old.height-target.height)/2;
    model.animate([{transform:'translate('+x+'px,'+y+'px) scale('+old.width/target.width+')'},{transform:'none'}],{duration:650,easing:'cubic-bezier(.22,.7,.2,1)'});
  }
  (on?$('#exit'):$('#inspect')).focus({preventScroll:true});
}
$('#inspect').onclick=()=>inspect(true);
$('#exit').onclick=()=>inspect(false);
$('#down').onclick=()=>$('.worlds').scrollIntoView({behavior:motion.matches?'instant':'smooth'});
function adjacent(delta){
  return worlds[(worlds.indexOf(body)+delta+worlds.length)%worlds.length];
}
function change(delta){location.hash=adjacent(delta).id}
$('.back').onclick=()=>change(-1);
$('.forward').onclick=()=>change(1);
let swipe;
hero.addEventListener('touchstart',e=>{
  swipe=!hero.classList.contains('inspect')&&e.touches.length===1?e.touches[0]:null;
},{passive:true});
hero.addEventListener('touchend',e=>{
  if(!swipe)return;
  const dx=e.changedTouches[0].clientX-swipe.clientX,dy=e.changedTouches[0].clientY-swipe.clientY;
  swipe=null;
  if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.5)change(dx<0?1:-1);
},{passive:true});
document.addEventListener('keydown',e=>{
  if(hero.classList.contains('inspect')){
    if(e.key==='Escape'){if(previousView)dismiss();else inspect(false)}
  }else if(hero.getBoundingClientRect().bottom>0&&!e.altKey&&!e.metaKey&&['ArrowLeft','ArrowRight'].includes(e.key)){
    change(e.key==='ArrowRight'?1:-1);
  }
});
async function select(){
  const old=body;
  body=worlds.find(b=>b.id===location.hash.slice(1))||worlds[2];
  const {id,name,description,type,facts}=body,info=planetDetails[id];
  const inspecting=hero.classList.contains('inspect');
  canvas.tabIndex=inspecting?0:-1;
  hero.classList.toggle('rings',id==='saturn');
  pin.title=landmarks[id][0];
  pin.setAttribute('aria-label','Locate '+pin.title);
  placeButton.textContent='Locate · '+landmarks[id][0];
  placeButton.disabled=true;
  hero.style.setProperty('--sky-color',({mercury:'transparent',venus:'#ffd994',earth:'#50baff',mars:'#ed9564',jupiter:'#f9d4ad',saturn:'#eedbad',uranus:'#99faff',neptune:'#698cff'})[id]);
  hero.style.setProperty('--air-width',id==='saturn'?'48.6%':'83.16%');
  $('#line').textContent=body.line;
  $('#name').textContent=name;
  for(const [selector,delta] of [['.back',-1],['.forward',1]]){
    const preview=adjacent(delta),button=$(selector);
    button.querySelector('img').src='assets/'+preview.id+'.webp';
    button.querySelector('span').textContent=preview.name;
    button.setAttribute('aria-label',(delta<0?'Previous · ':'Next · ')+preview.name);
  }
  if(old&&old!==body&&!motion.matches){
    const direction=old===adjacent(1)?-1:1;
    for(const el of [model,$('.headline')]){
      el.animate([{opacity:0,transform:'translateX('+direction*80+'px)'},{opacity:1,transform:'none'}],{duration:580,easing:'cubic-bezier(.18,.72,.26,1)'});
    }
  }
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
  $('.tools').hidden=!inspecting;
  $('#hint').textContent='Loading 3D model…';
  try{
    const loaded=await renderer.load(id);
    if(body.id!==id)return;
    texture=loaded;placeButton.disabled=false;refresh();
    canvas.style.opacity=1;
    $('.tools').hidden=!hero.classList.contains('inspect');
    $('#hint').textContent='Drag to rotate · Pinch to zoom · Illustrative spin';
  }catch{
    if(body.id===id)$('#hint').textContent='3D unavailable · Still image';
  }
}
for(const planet of worlds){
  const button=node('button',planet.name),img=new Image();
  img.src='assets/'+planet.id+'.webp';img.alt='';
  button.prepend(img);button.value=planet.id;
  button.onclick=()=>{
    location.hash=planet.id;
    window.scrollTo({top:0,behavior:motion.matches?'instant':'smooth'});
  };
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
  canvas.width=canvas.height=Math.min(1600,Math.round(canvas.clientWidth*Math.max(1.5,devicePixelRatio)));
  refresh();
}).observe(canvas);
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;refresh()}).observe(canvas);
document.addEventListener('visibilitychange',refresh);
window.addEventListener('hashchange',select);
motion.addEventListener('change',()=>playback(!motion.matches));
playback(spin);select();
