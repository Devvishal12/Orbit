import {openLab} from './planet-lab.js';
import {sites} from './surface-atlas.js';
import {landmarks} from './landmarks.js';
import {bodies} from './data.js';
import {planetDetails,planetFactSource} from './planets.js';
import {createPlanetRenderer,surfaceViews} from './planet-renderer.js';

const worlds=bodies.filter(b=>b.category==='Planets');
const $=selector=>document.querySelector(selector);
const canvas=$('.model canvas'),fallback=$('.model img'),motion=matchMedia('(prefers-reduced-motion: reduce)');
let renderer,body,texture,view,frame,last=0,visible=false,spin=!motion.matches;
const touches=new Map();
let dragX=0,dragY=0,pinch=1,canvasSize=0,inspectMode=false;
function stopFrame(){
  if(frame!=null)cancelAnimationFrame(frame);
  frame=null;
}
try{renderer=createPlanetRenderer(canvas)}catch{}
function paint(t){
  frame=null;
  if(!texture||!visible||document.hidden)return;
  if(dragX||dragY){
    view.yaw+=dragX;
    view.pitch=Math.max(-1.5,Math.min(1.5,view.pitch+dragY));
    dragX=dragY=0;
  }
  if(pinch!==1){
    applyZoom(pinch);
    pinch=1;
  }
  const goal=cutting?1:0;
  const step=motion.matches?1:Math.max(1,Math.min(50,t-last))/720;
  view.cut=Math.max(0,Math.min(1,(view.cut||0)+(cutting?step:-step)));
  if(flight)advance(t);
  else if(spin&&!touches.size){
    const reverse=['venus','uranus'].includes(body.id);
    view.yaw+=(reverse?-1:1)*Math.min(60,t-last)*(previousView ? .000036:.00017);

  }
  const sliding=slide?.playState==='running'&&!inspectMode;
  if(view.field&&spin&&!motion.matches)view.flow=((view.flow||0)+Math.min(60,t-last)/5400)%1;
  if(view.cut!==goal||flight||(spin&&!touches.size&&!sliding))refresh();
  if(inspectMode&&!view.field&&!cutting&&!moons.length)projectFeature();
  if(moons.length)orbitMoons(Math.min(60,t-last));
  last=t;
  renderer.draw(body,texture,view);
  if(!fallback.hidden)fallback.hidden=true;
}
function refresh(){
  if(!texture||!visible||document.hidden){
    stopFrame();
    return;
  }
  if(frame==null)frame=requestAnimationFrame(paint);
}
function reset(){
  stopFrame();
  dragX=dragY=0;
  pinch=1;
  clearPlace();
  view={...surfaceViews[body.id],zoom:1.08,light:[-.32,.78,.65]};
  refresh();
}
function zoom(factor){
  applyZoom(factor);
  refresh();
}
function applyZoom(factor){
  if(focusMoon){
    focusMoon.scale=Math.max(3,Math.min(9,focusMoon.scale*factor));
    return;
  }
  flight=null;
  view.zoom=Math.min(3,Math.max(.65,view.zoom*factor));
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
let site;
const selector=node('select','');
selector.style.cssText='display:block;width:100%;padding:.65rem;margin:.6rem 0;background:#121b2c;color:#fff;border:1px solid #8792ab;border-radius:10px;font:inherit';
selector.setAttribute('aria-label','Explore another location');
const coordinates=node('div','');
coordinates.style.cssText='font:12px monospace;line-height:1.6';
card.querySelector('h2').after(selector,coordinates,photo);
selector.onchange=()=>{
  const entry=sites[body.id][selector.selectedIndex-1];
  site=entry?[entry[0],null,...entry.slice(1)]:landmarks[body.id];
  pin.title=site[0];
  placeButton.textContent='Locate · '+site[0];
  locate();
};
model.append(pin);
hero.append(placeButton,card);
const rad=Math.PI/180;
let flight,previousView,tap;
const rocky=(surface,crust,base,center,heat)=>[
  ['Crust',crust,surface+' at surface','Solid silicate rock. Thickness varies by region.'],
  ['Mantle','Below crust to '+base,'Unknown','Hot, dense silicate minerals.'],
  ['Outer core','From '+base,heat,'Iron-rich metal with lighter elements. The boundary depth is model-dependent.'],
  ['Central region','Center at '+center,heat,'The central region is shown separately for orientation. Its physical boundary is uncertain.']
];
const giant=(mean,envelope,deep,center,heat,ice)=>[
  ['Atmosphere','0 km reference · no solid surface',mean+' atmospheric mean','Hydrogen and helium with '+(ice?'methane.':'ammonia clouds.')],
  ['Envelope',...envelope,'Increasing pressure compresses molecular hydrogen into a dense fluid.'],
  [ice?'Deep mantle':'Metallic region',...deep,ice?'Models suggest hot, compressed mixtures of water, ammonia and methane.':'Conducting metallic hydrogen helps generate the magnetic field.'],
  ['Core region','Center at ~'+center+' km',heat,'Rock and heavier elements may blend gradually into surrounding fluid.']
];
const interiors={
  mercury:rocky('−180 to 430 °C','~26–35 km thick in different models','~400 km','2,440 km','Unknown'),
  venus:rocky('~467 °C','Top tens of km · uncertain','~2,550–3,150 km','6,052 km','Unknown'),
  earth:[
    ['Crust','Surface to 5–70 km','Up to ~1,000 °C','Basaltic ocean floor and thicker continental rocks.'],
    ['Mantle','Base of crust–2,890 km','~1,000–3,700 °C','Solid magnesium-rich silicates flow slowly over geological time.'],
    ['Outer core','2,890–5,150 km','~4,000–5,500 °C','Moving liquid iron alloy generates Earth’s magnetic field.'],
    ['Inner core','5,150–6,371 km','~5,000–6,000 °C','Pressure keeps iron and nickel solid despite extreme heat.']
  ],
  mars:rocky('−153 to 20 °C','~10–50 km thick','~1,715–1,740 km','3,390 km','~1,730–2,130 °C · core estimate'),
  jupiter:giant('−110 °C',['Transition near 3,000 km','Unknown'],['~14,000 km down in one model','Unknown'],'69,911','Unknown',false),
  saturn:giant('−140 °C',['Outermost gas ~1,000 km thick','Unknown'],['Below the molecular envelope · uncertain','Unknown'],'58,232','~11,700 °C · model',false),
  uranus:giant('−195 °C',['~300 km below 1 bar','~47 °C at 100 bar'],['Below the envelope · uncertain','Unknown'],'25,362','~4,980 °C near core',true),
  neptune:giant('−200 °C',['Below cloud level · uncertain','Unknown'],['Possible methane breakdown at ~7,000 km','Unknown'],'24,622','~5,100 °C · model',true)
};
const layers=node('button','Layers'),panel=node('aside','');
layers.className='layer-toggle';
panel.className='place-card layer-panel';
panel.hidden=true;
panel.innerHTML='<button class="dismiss" aria-label="Close layers">×</button><small></small><h2></h2><nav aria-label="Planet layers"></nav><p></p><strong></strong><p></p><small>Illustrative model · Not to scale · Estimated values</small>';
const references=node('div','');
panel.append(references);
hero.append(layers,panel);
let cutting=false,savedZoom;
function chooseLayer(i){
  view.layer=i;
  const [name,depth,temp,material]=interiors[body.id][i];
  panel.querySelector('h2').textContent=name;
  panel.querySelector('p').textContent='Depth · '+depth;
  panel.querySelector('strong').textContent='Temperature · '+temp;
  panel.querySelectorAll('p')[1].textContent=material;
  [...panel.querySelector('nav').children].forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
  refresh();
}
function closeLayers(){
  cutting=false;
  panel.hidden=true;
  hero.classList.remove('located');
  view.zoom=savedZoom;
  layers.focus({preventScroll:true});
  refresh();
}
layers.onclick=()=>{
  if(!texture||cutting)return;
  flight=null;
  cutting=true;
  savedZoom=view.zoom;
  view.zoom=body.id==='saturn'?1.86:1.08;
  view.family=['uranus','neptune'].includes(body.id)?2:['saturn','jupiter'].includes(body.id)?1:0;
  panel.hidden=false;
  pin.hidden=true;
  hero.classList.add('located');
  panel.querySelector('small').textContent=body.name+' / Interior';
  panel.querySelector('nav').replaceChildren(...interiors[body.id].map(([name],i)=>{
    const button=node('button',name);
    button.onclick=()=>chooseLayer(i);
    return button;
  }));
  const wiki=body.id==='mercury'?'Mercury_(planet)':body.name;
  references.replaceChildren(...[
    ['NASA facts','https://science.nasa.gov/'+body.id+'/facts/'],
    ['Temperatures','https://science.nasa.gov/solar-system/temperatures-across-our-solar-system/'],
    ['Interior models','https://en.wikipedia.org/wiki/'+wiki+'#Internal_structure']
  ].map(([label,url])=>{
    const link=node('a',label+' ↗');
    link.href=url;
    link.target='_blank';
    link.rel='noopener';
    return link;
  }));
  panel.scrollTop=0;
  panel.querySelector('.dismiss').focus({preventScroll:true});
  chooseLayer(0);
};
panel.querySelector('.dismiss').onclick=closeLayers;
function pickLayer(x,y){
  const r=Math.hypot(1.25*x,y);
  if(r<=1)chooseLayer(r>.88?0:r>.56?1:r>.26?2:3);
}
const satellites={
  earth:[['Moon','PIA00302',3475,1.62,'−173 to 127','Known since antiquity',27.32]],
  mars:[
    ['Phobos','PIA10368',22.2,.0057,'−112 to −4','Asaph Hall · 1877',.319],
    ['Deimos','PIA11826',12.4,.003,'~−40','Asaph Hall · 1877',1.263]
  ],
  jupiter:[
    ['Io','PIA02308',3643,1.796,'~−143','Galileo Galilei · 1610',1.769],
    ['Europa','PIA19048',3122,1.315,'~−160','Galileo Galilei · 1610',3.551]
  ],
  saturn:[
    ['Enceladus','PIA17182',504,.113,'~−201','William Herschel · 1789',1.37],
    ['Titan','PIA06230',5150,1.352,'~−179','Christiaan Huygens · 1655',15.945]
  ],
  uranus:[['Titania','PIA00036',1578,.379,'~−203','William Herschel · 1787',8.706]],
  neptune:[['Triton','PIA00317',2707,.779,'~−235','William Lassell · 1846',-5.877]]
};
const moonToggle=node('button','Moons'),moonMenu=node('div',''),moonCard=node('aside','');
moonToggle.className='moon-toggle';
moonMenu.className='moon-menu';
moonCard.className='place-card moon-card';
moonMenu.hidden=moonCard.hidden=true;
moonCard.innerHTML='<button class="dismiss" aria-label="Close moon details">×</button><small></small><h2></h2><p></p><p></p><a target="_blank" rel="noopener">NASA photo ↗</a>';
hero.append(moonToggle,moonMenu,moonCard);
let moons=[],focusMoon=null;
function exitMoons(){
  for(const m of moons){m.pin.remove();m.track.remove()}
  moons=[];
  focusMoon=null;
  moonCard.hidden=moonMenu.hidden=true;
  hero.classList.remove('moons','located');
  moonToggle.setAttribute('aria-pressed','false');
}
function focusSatellite(m){
  focusMoon=m;
  if(m)m.scale=6.5;
  hero.classList.toggle('located',!!m);
  moonCard.hidden=!m;
  for(const item of moons){
    item.button.setAttribute('aria-pressed',String(item===m));
    item.pin.disabled=!!m&&item!==m;
  }
  if(m){
    const [name,id,size,g,temp,discovery,days]=m.data;
    moonCard.querySelector('small').textContent=body.name+' / '+(days<0?'Retrograde':'Prograde')+' orbit';
    moonCard.querySelector('h2').textContent=name;
    moonCard.querySelector('p').textContent='Mean diameter · '+size+' km\nGravity · '+g+' m/s²\nSurface · '+temp+' °C\nOrbit · '+Math.abs(days)+' Earth days';
    moonCard.querySelectorAll('p')[1].textContent=discovery;
    moonCard.querySelector('a').href='https://images.nasa.gov/details/'+id;
    moonCard.scrollTop=0;
    moonCard.querySelector('button').focus({preventScroll:true});
  }else moonToggle.focus({preventScroll:true});
  refresh();
}
moonCard.querySelector('button').onclick=()=>focusSatellite(null);
moonToggle.onclick=()=>{
  if(moons.length){exitMoons();refresh();return}
  if(!texture)return;
  flight=null;
  pin.hidden=true;
  hero.classList.add('moons');
  moonToggle.setAttribute('aria-pressed','true');
  moonMenu.hidden=false;
  moonMenu.replaceChildren(node('small','Illustrative orbits'));
  moons=satellites[body.id].map((data,i)=>{
    const track=node('span',''),button=node('button',data[0]),dot=node('button','');
    const radius=.35+i*.095;
    track.className='moon-track';
    track.style.width=radius*200+'%';
    dot.className='moon-dot';
    dot.setAttribute('aria-label',data[0]);
    dot.style.backgroundImage='url(https://images-assets.nasa.gov/image/'+data[1]+'/'+data[1]+'~small.jpg)';
    const item={data,track,button,pin:dot,radius,angle:.32+i*Math.PI};
    button.onclick=dot.onclick=()=>focusSatellite(item===focusMoon?null:item);
    model.append(track,dot);
    moonMenu.append(button);
    return item;
  });
  refresh();
};
function orbitMoons(dt){
  for(const m of moons){
    const period=m.data[6];
    if(spin&&!motion.matches&&!focusMoon&&!touches.size)
      m.angle+=Math.sign(period)*dt*.00042/Math.pow(Math.abs(period),.25);
    const z=-Math.sin(m.angle);
    const x=Math.cos(m.angle)*m.radius,y=z*m.radius*.38;
    const active=focusMoon===m;
    m.pin.style.zIndex=active||z>0?2:-1;
    m.pin.style.transform=active?'translate(-50%,-50%) scale('+m.scale+')':
      'translate(-50%,-50%) translate('+x*1000+'%,'+y*1000+'%) scale('+(1+z*.15)+')';
    m.pin.style.opacity=focusMoon&&!active?'0':'1';
  }
}
const fields={
  mercury:[0,479/2440,'Northward offset · 479 km','MESSENGER found Mercury’s magnetic equator about 479 km north of its geographic equator. Solar wind from the left compresses the sunward field and stretches the tail to the right. Violet light illustrates plasma. Scale and timing are illustrative.'],
  venus:[0,0,'Induced field','Venus has no known global internal dipole. Solar wind from the left carries magnetic field lines around the ionosphere, forming an induced magnetic tail on the right. Colors and timing are illustrative.'],
  earth:[10,0,'Tilted dipole · ~10°','Moving liquid iron in Earth’s outer core sustains a magnetic field. The magnetic poles drift over time.'],
  mars:[0,0,'Magnetosphere of Mars','The Sun is on the left. Solar wind slows at the bow shock and its magnetic field wraps around the ionosphere. Twisted field lines and escaping ions stream into the magnetotail on the right. Small loops mark localized crustal magnetism, not a global dipole.'],
  jupiter:[10,0,'Jovian magnetosphere','Jupiter has the largest planetary magnetosphere in the solar system. It reaches 1–3 million km toward the Sun. Yellow arrows show solar wind bending around the violet boundary. The tail stretches over a billion km to the left, potentially reaching Saturn’s orbit. Distances are compressed.'],
  saturn:[0,0,'Saturn’s magnetosphere','Solar wind from the left bends around the silver bow shock. The inner boundary is the magnetopause. Red shows the hot plasma sheet stretching into the tail. The blue dot traces Titan’s orbit and its wake. Saturn’s magnetic axis nearly aligns with its spin axis.'],
  uranus:[59,.3,'Offset dipole · ~59°','The magnetic axis tilts about 59° from the spin axis and the field is offset from the center. Solar wind from the right stretches the rotating field into a twisting tail. The silver grid illustrates the outer boundary. Scale and timing are illustrative.'],
  neptune:[47,.5,'Offset dipole · ~47°','The cyan and yellow arrows mark opposite ends of the magnetic axis, tilted about 47° from the spin axis. The orange loops rotate around an off-center dipole. Voyager 2 measured a more complex field. This simplified view uses illustrative scales and timing.']
};
const fieldButton=node('button','Magnetic Field'),fieldCard=node('aside','');
fieldButton.className='field-toggle';
fieldCard.className='place-card';
fieldCard.hidden=true;
fieldCard.innerHTML='<button class="dismiss" aria-label="Close magnetic field">×</button><small></small><h2></h2><p></p><small>Illustrative particles · Size and strength not to scale</small><a target="_blank" rel="noopener">NASA ↗</a>';
hero.append(fieldButton,fieldCard);
let fieldZoom;
function closeField(){
  hero.classList.remove('magnetic');
  view.field=null;
  view.zoom=fieldZoom;
  fieldCard.hidden=true;
  hero.classList.remove('located');
  fieldButton.focus({preventScroll:true});
  refresh();
}
fieldCard.querySelector('button').onclick=closeField;
fieldButton.onclick=()=>{
  if(!texture)return;
  flight=null;
  fieldZoom=view.zoom;
  view.zoom=Math.max(.94,Math.min(1.12,fieldZoom));
  view.field=fields[body.id];
  hero.classList.add('magnetic');
  const [,,title,detail]=view.field;
  fieldCard.querySelector('small').textContent=body.name+' / Magnetic field';
  fieldCard.querySelector('h2').textContent=title;
  fieldCard.querySelector('p').textContent=['mercury','venus','mars','jupiter','saturn','uranus','neptune'].includes(body.id)?detail:detail+' Solar wind arrives from the right. The red arc marks the bow shock. The blue wake extends away from the Sun.';
  fieldCard.querySelector('a').href='https://science.nasa.gov/'+body.id+'/facts/#magnetosphere';
  hero.classList.add('located');
  pin.hidden=true;
  fieldCard.hidden=false;
  fieldCard.scrollTop=0;
  fieldCard.querySelector('button').focus({preventScroll:true});
  refresh();
};
function clearPlace(){
  hero.classList.remove('magnetic');
  fieldCard.hidden=true;
  exitMoons();
  cutting=false;
  panel.hidden=true;
  if(view)view.cut=0;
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
  const [name,,lat,lon,description]=site;
  previousView??={...view};
  hero.classList.add('located');
  card.querySelector('small').textContent=body.name+' / '+(body.id==='neptune'?'Historical storm':worlds.indexOf(body)>3?'Cloud features':'Surface');
  card.querySelector('h2').textContent=name;
  card.querySelector('p').textContent=description;
  card.querySelector('.composition').textContent=planetDetails[body.id].atmosphere;
  card.querySelector('.recenter + a').href=$('#source').href;
  const extra=selector.selectedIndex>0;
  const gas=worlds.indexOf(body)>3;
  coordinates.textContent=Math.abs(lat)+'° '+(lat<0?'S':'N')+' · '+Math.abs(lon)+'° '+(lon<0?'W':'E')+(gas?' · Illustrative longitude. Clouds drift.':' · Approximate center');
  if(extra){
    card.querySelector('small').textContent=body.name+(gas?' / Atmosphere':' / Surface');
    photo.href='https://images.nasa.gov/search?q='+encodeURIComponent(body.name+' '+name);
    photo.textContent='Search NASA imagery ↗';
    delete photo.dataset.asset;
  }
  const [id,caption]=nasaViews[body.id];
  if(!extra&&photo.dataset.asset!==id){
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
  const [,,lat,lon]=site,a=lat*rad,b=(lon+180)*rad+view.yaw;
  const x=Math.sin(b)*Math.cos(a),z=Math.cos(b)*Math.cos(a);
  const y=Math.cos(view.pitch)*Math.sin(a)-Math.sin(view.pitch)*z;
  const depth=Math.sin(view.pitch)*Math.sin(a)+Math.cos(view.pitch)*z;
  const scale=(body.id==='saturn' ? .45 : .77)*view.zoom/2;
  const u=.5+scale*(Math.cos(view.roll)*x-Math.sin(view.roll)*y);
  const v=.5-scale*(Math.sin(view.roll)*x+Math.cos(view.roll)*y);
  const hidden=depth<.06||Math.hypot(u-.5,v-.5)>.47;
  if(pin.hidden!==hidden)pin.hidden=hidden;
  if(hidden)return;
  pin.style.transform='translate('+u*canvasSize+'px,'+v*canvasSize+'px) translate(-50%,-50%)';
}
card.querySelector('.dismiss').onclick=dismiss;
placeButton.onclick=pin.onclick=card.querySelector('.recenter').onclick=locate;
canvas.addEventListener('pointerup',e=>{
  if(tap&&tap.pointerId===e.pointerId&&hero.classList.contains('inspect')){
    const r=canvas.getBoundingClientRect();
    if(view.field||moons.length){tap=null;return}
    if(cutting){
      const radius=r.width*view.zoom*(body.id==='saturn' ? .45 : .77)/2;
      tap=null;
      return pickLayer((e.clientX-r.left-r.width/2)/radius,(e.clientY-r.top-r.height/2)/radius);
    }
    const distance=Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2);
    if(distance<=r.width*view.zoom*(body.id==='saturn' ? .45 : .77)/2)locate();
  }
  tap=null;
});
const stars=document.createDocumentFragment();
for(let i=0;i<210;i++){
  const star=document.createElement('span');
  star.style.cssText='left:'+Math.random()*100+'%;top:'+Math.random()*100+'%;opacity:'+(Math.random()*.64+.13)+';scale:'+(Math.random()*.8+.25);
  stars.append(star);
}
$('.stardust').append(stars);
function inspect(on){
  const old=model.getBoundingClientRect();
  inspectMode=on;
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
for(const delta of [-1,1]){
  const arrow=node('button',delta<0?'‹':'›');
  arrow.className='planet-arrow '+(delta<0?'prev-planet':'next-planet');
  arrow.setAttribute('aria-label',delta<0?'Previous planet':'Next planet');
  arrow.onclick=()=>change(delta);
  hero.append(arrow);
}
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
  if(e.target.closest?.('#planet-lab'))return;
  if(hero.classList.contains('inspect')){
    if(e.key==='Escape'){if(view.field)closeField();else if(focusMoon)focusSatellite(null);else if(moons.length)moonToggle.click();else if(cutting)closeLayers();else if(previousView)dismiss();else inspect(false)}
  }else if(hero.getBoundingClientRect().bottom>0&&!e.altKey&&!e.metaKey&&['ArrowLeft','ArrowRight'].includes(e.key)){
    change(e.key==='ArrowRight'?1:-1);
  }
});
let selection=0,slide;
function animateSlide(keyframes,options){
  model.style.willChange='transform';
  const animation=model.animate(keyframes,options);
  animation.onfinish=animation.oncancel=()=>{
    if(slide!==animation)return;
    model.style.willChange='';
    refresh();
  };
  return animation;
}
async function select(){
  const ticket=++selection;
  const fragment = location.hash.slice(1);
  const idFromUrl = fragment === 'planet-profile'
    ? new URLSearchParams(location.search).get('planet') : fragment;
  const next=worlds.find(b=>b.id===idFromUrl)||worlds[2];
  if(next===body){
    slide?.cancel();
    hero.querySelectorAll('.neighbor').forEach(b=>b.getAnimations().forEach(a=>a.cancel()));
    return;
  }
  const ready=renderer?.load(next.id).catch(()=>null);
  if(body&&ready)await ready;
  if(ticket!==selection)return;
  const old=body;
  const stage=hero.getBoundingClientRect();
  const distance=(worlds.indexOf(next)-worlds.indexOf(old)+worlds.length)%worlds.length;
  const direction=distance<=worlds.length/2?1:-1;
  const side=direction*stage.width*.44;
  if(old&&!motion.matches&&visible){
    const from=model.getBoundingClientRect();
    const offset=stage.height*.46-(from.top-stage.top+from.height/2);
    const style=getComputedStyle(model);
    const start={transform:style.transform,opacity:style.opacity};
    slide?.cancel();
    for(const button of hero.querySelectorAll('.neighbor')){
      button.getAnimations().forEach(a=>a.cancel());
      button.animate([{opacity:1},{opacity:.24}],{delay:10,duration:480,fill:'forwards'});
    }
    slide=animateSlide([start,
      {transform:'translate3d('+(-side)+'px,'+offset+'px,0) scale(.16)',opacity:.92}
    ],{duration:880,easing:'cubic-bezier(.38,0,.4,1)',fill:'forwards'});
    await slide.finished.catch(()=>{});
    if(ticket!==selection)return;
  }
  slide?.cancel();
  body=next;
  openLab(body.id);
  const {id,name,description,type,facts}=body,info=planetDetails[id];
  const inspecting=hero.classList.contains('inspect');
  const arrival={duration:1120,fill:'backwards',easing:'cubic-bezier(.36,0,.32,1)'};
  canvas.tabIndex=inspecting?0:-1;
  hero.classList.toggle('rings',id==='saturn');
  site=landmarks[id];
  selector.replaceChildren(...[site,...sites[id]].map(([label])=>new Option(label,label)));
  pin.title=landmarks[id][0];
  pin.setAttribute('aria-label','Locate '+pin.title);
  placeButton.textContent='Locate · '+landmarks[id][0];
  moonToggle.hidden=!satellites[id];
  fieldButton.disabled=moonToggle.disabled=layers.disabled=placeButton.disabled=true;
  hero.style.setProperty('--sky-color',({mercury:'transparent',venus:'#ffd994',earth:'#50baff',mars:'#ed9564',jupiter:'#f9d4ad',saturn:'#eedbad',uranus:'#99faff',neptune:'#698cff'})[id]);
  hero.style.setProperty('--air-width',id==='saturn'?'48.6%':'83.16%');
  $('#line').textContent=body.line;
  $('#name').textContent=name;
  for(const [selector,delta] of [['.back',-1],['.forward',1]]){
    const preview=adjacent(delta),button=$(selector);
    button.getAnimations().forEach(a=>a.cancel());
    if(old&&!motion.matches&&!inspecting){
      button.animate([{opacity:0,transform:'translateX('+delta*18+'px)'},{opacity:1,transform:'none'}],{...arrival,delay:10,duration:560});
    }
    button.onpointerenter=()=>renderer?.load(preview.id).catch(()=>{});
    button.querySelector('img').src='assets/'+preview.id+'.webp';
    button.querySelector('span').textContent=preview.name;
    button.setAttribute('aria-label',(delta<0?'Previous · ':'Next · ')+preview.name);
  }
  document.title=name+' · Planets — ORBIT';
  for(const item of $('#choices').children)item.setAttribute('aria-pressed',item.value===id);
  $('#type').textContent='0'+(worlds.indexOf(body)+1)+' / '+type;
  $('h1').textContent=name;
  $('#intro').textContent=description;
  $('#air').textContent=info.atmosphere;
  $('#climate').textContent=info.climate;
  $('#profile').href=id==='earth'?'earth-profile.html':'solar-system.html?body='+id+'#explore';
  $('#profile').textContent=id==='earth'?'Full Earth profile ↗':'Atlas profile ↗';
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
  if(!old)canvas.style.opacity=0;
  $('.tools').hidden=!inspecting;
  $('#hint').textContent='Loading 3D model…';
  if(old&&old!==body&&!motion.matches){
    const to=model.getBoundingClientRect();
    const rise=stage.height*.46-(to.top-stage.top+to.height/2);
    slide=animateSlide([
      {transform:'translate3d('+side+'px,'+rise+'px,0) scale(.16)',opacity:.92},
      {transform:'translate3d(0,0,0) scale(1)',opacity:1}
    ],arrival);
    $('.headline').getAnimations().forEach(a=>a.cancel());
    $('.headline').animate([{opacity:.6,transform:'translateX('+direction*16+'px)'},{opacity:1,transform:'none'}],{...arrival,duration:700});
  }
  try{
    const loaded=await ready;
    if(!loaded)throw new Error('Texture unavailable');
    if(body.id!==id)return;
    texture=loaded;fieldButton.disabled=moonToggle.disabled=layers.disabled=placeButton.disabled=false;refresh();
    canvas.style.opacity=1;
    $('.tools').hidden=!hero.classList.contains('inspect');
    $('#hint').textContent='Drag to rotate · Pinch to zoom · Illustrative spin';
  }catch{
    if(body.id===id){canvas.style.opacity=0;$('#hint').textContent='3D unavailable · Still image'}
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
  tap=e.isPrimary?e:null;
  canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,e);
};
function distance(){
  const [a,b]=touches.values();
  return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
}
canvas.onpointermove=e=>{
  const last=touches.get(e.pointerId);
  if(!last)return;
  if(tap&&Math.hypot(e.clientX-tap.clientX,e.clientY-tap.clientY)>5)tap=null;
  const before=touches.size===2?distance():0;
  touches.set(e.pointerId,e);
  if(before>1)pinch*=distance()/before;
  else if(touches.size===1){
    dragX+=(e.clientX-last.clientX)*.012;
    dragY+=(e.clientY-last.clientY)*.012;
  }
  if(!focusMoon)flight=null;
  refresh();
};
canvas.onlostpointercapture=e=>{touches.delete(e.pointerId);refresh()};
new ResizeObserver(([entry])=>{
  canvasSize=entry.contentRect.width;
  const detailed=hero.classList.contains('inspect');
  const pixels=Math.min(detailed?2048:1440,Math.round(canvasSize*Math.min(window.devicePixelRatio||1,1.5)));
  if(canvas.width===pixels)return;
  canvas.width=canvas.height=pixels;
  refresh();
}).observe(canvas);
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;refresh()}).observe(model);
document.addEventListener('visibilitychange',refresh);
window.addEventListener('hashchange',select);
motion.addEventListener('change',()=>playback(!motion.matches));
playback(spin);select();
