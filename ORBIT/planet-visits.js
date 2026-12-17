import {bodies} from './data.js';
import {positionsAt,kmPerAu} from './ephemeris.js';
import {createPlanetRenderer} from './planet-renderer.js';

const planets=bodies.filter(b=>b.category==='Planets');
const moons={earth:['moon'],mars:['phobos','deimos'],jupiter:['io','europa','ganymede','callisto'],saturn:['titan','enceladus'],uranus:['titania'],neptune:['triton']};
export function mountVisits(frame,map,legend,api){
  const controls=frame.querySelector('#flight-controls'),roster=frame.querySelector('.object-list');
  const tools=document.createElement('div');
  tools.className='visit-tools';
  tools.innerHTML=`<form><input type="search" placeholder="Find a planet" aria-label="Find a planet" autocomplete="off" list="planet-options"><datalist id="planet-options"></datalist><button>Go</button><button type="button" class="guide">Guided tour</button></form>
    <label><input type="checkbox" id="planet-labels"> Planet labels</label>
    <label><input type="checkbox" id="orbit-lines" checked> Orbit lines</label>
    <details><summary>Measure distance</summary>
      <select aria-label="From planet"></select> → <select aria-label="To planet"></select>
      <output></output>
    </details>`;
  controls.querySelector('.flight-panel').prepend(tools);
  const search=tools.querySelector('input'),[from,to]=tools.querySelectorAll('select');
  for(const p of planets){
    tools.querySelector('datalist').append(new Option(p.name,p.name));
    for(const select of [from,to])select.add(new Option(p.name,p.id));
  }
  from.value='earth';to.value='mars';
  const find=id=>map.querySelector('.map-world[data-track="'+id+'"]');
  const measure=tools.querySelector('details'),result=tools.querySelector('output');
  const line=document.createElement('div');line.className='distance-line';map.append(line);
  let signature='';
  function update(){
    line.hidden=true;
    if(!controls.open||!measure.open)return;
    const date=api.epoch(),key=[from.value,to.value,Math.floor(+date/1000),api.demo()].join();
    if(signature!==key){
      signature=key;
      const model=positionsAt(date);
      const [a,b]=[from,to].map(s=>model.state({id:s.value}).position);
      const km=Math.hypot(...a.map((v,i)=>v-b[i]));
      result.textContent=from.value===to.value?'Choose two different planets':Math.round(km).toLocaleString('en-IN')+' km · '+(km/kmPerAu).toFixed(4)+' AU · '+(api.demo()?'Current distance, independent of demo motion':date.toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})+' IST');
    }
    const a=find(from.value),b=find(to.value);
    if(!a||!b||a===b||a.hidden||b.hidden||api.demo()||!controls.open)return;
    const dx=b.offsetLeft-a.offsetLeft,dy=b.offsetTop-a.offsetTop;
    line.hidden=false;
    line.style.transform='translate('+a.offsetLeft+'px,'+a.offsetTop+'px) rotate('+Math.atan2(dy,dx)+'rad) scaleX('+Math.hypot(dx,dy)+')';
  }
  from.onchange=to.onchange=measure.ontoggle=update;
  controls.addEventListener('toggle',update);
  tools.querySelector('#planet-labels').onchange=e=>map.classList.toggle('with-labels',e.target.checked);
  tools.querySelector('#orbit-lines').onchange=e=>api.paths(e.target.checked);
  const overlay=document.createElement('div');
  overlay.className='visit';overlay.hidden=true;
  overlay.innerHTML=`<button class="leave" aria-label="Return to orbit map">×</button>
    <div class="destination"><img alt=""><canvas width="900" height="900" aria-hidden="true"></canvas><div class="satellites"></div></div>
    <aside aria-label="Planet profile"><small></small><h2></h2><p></p><dl></dl>
      <div class="companions"></div><button class="profile-link">Full profile ↗</button>
      <div class="tour-row"><button aria-label="Previous planet">←</button><button>Guided tour</button><button aria-label="Next planet">→</button></div>
    </aside>`;
  frame.append(overlay);
  const get=s=>overlay.querySelector(s),panel=get('aside'),globe=get('.destination'),canvas=get('canvas'),image=get('img');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const [prev,play,next]=overlay.querySelectorAll('.tour-row button');
  let renderer,texture,current,raf,timer,arrival,flight,playing=false,origin,restore=[],serial=0;
  function stop(){
    clearTimeout(timer);playing=false;play.textContent='Play tour';
  }
  function schedule(){
    clearTimeout(timer);
    if(playing)timer=setTimeout(()=>step(1),7500);
  }
  function step(by){
    const i=planets.indexOf(current);
    visit(planets[(i+by+planets.length)%planets.length]);
  }
  let onScreen=true,selectedMarker,spinStart,light;
  function releaseMarker(){
    if(selectedMarker)selectedMarker.style.visibility='';
    selectedMarker=null;
  }
  new IntersectionObserver(([entry])=>{
    onScreen=entry.isIntersecting;
    if(!onScreen && current)stop();
    resume();
  }).observe(frame);
  function draw(t){
    if(!current||!texture||document.hidden||!onScreen)return;
    renderer.draw(current,texture,{light,yaw:Math.PI+(reduced.matches?0:(t-spinStart)*.000075),pitch:current.id==='saturn'?-.4:.07,zoom:1.12});
    canvas.style.opacity='1';image.style.opacity='0';
    if(!reduced.matches)raf=requestAnimationFrame(draw);
  }
  function resume(){
    cancelAnimationFrame(raf);
    if(document.hidden){stop();return}
    draw(performance.now());
  }
  reduced.addEventListener('change',resume);
  document.addEventListener('visibilitychange',resume);
  function preview(body){
    cancelAnimationFrame(raf);texture=null;
    spinStart=performance.now();
    const [x,y,z]=selectedMarker?.firstElementChild.direction||[-.7,-.5,.65];
    const norm=Math.hypot(x,y,z)||1;
    light=[x/norm,-y/norm,z/norm];
    const transition=reduced.matches?'none':'opacity 180ms ease';
    canvas.style.transition=image.style.transition='none';
    canvas.style.opacity='0';image.style.opacity='1';
    image.alt=body.name;
    const sprite=selectedMarker?.querySelector('canvas');
    if(sprite){
      const still=document.createElement('canvas');
      still.width=still.height=192;
      const size=192*(body.id==='saturn' ? .45 : .77)*1.12*2;
      still.getContext('2d').drawImage(sprite,(192-size)/2,(192-size)/2,size,size);
      image.src=still.toDataURL();
    }else image.src='assets/'+body.id+'.webp';
    requestAnimationFrame(()=>{canvas.style.transition=image.style.transition=transition});
    try{
      renderer??=createPlanetRenderer(canvas);
      renderer?.load(body.id).then(tex=>{
        if(current!==body)return;
        texture=tex;cancelAnimationFrame(raf);draw(performance.now());
      }).catch(()=>{});
    }catch{}
    const group=get('.satellites'),names=moons[body.id]||[];
    group.replaceChildren();
    names.forEach((id,i)=>{
      const moon=new Image();
      moon.alt='';moon.src='assets/'+id+'.webp';
      moon.style.setProperty('--period',(14+7*i)+'s');
      moon.style.animationDelay=(-i*4-2)+'s';
      moon.style.setProperty('--radius',(680+55*i)+'%');
      group.append(moon);
    });
    get('.companions').textContent=names.length?'Illustrative orbits · '+names.map(id=>bodies.find(b=>b.id===id)?.name||id).join(', '):'No known moons';
  }
  function transform(marker){
    const a=frame.getBoundingClientRect(),b=globe.getBoundingClientRect();
    const x=marker?.offsetLeft||a.width/2,y=marker?.offsetTop||a.height/2;
    const diameter=(marker?.firstElementChild.offsetWidth||20)*Number(marker?.style.getPropertyValue('--map-marker-scale')||1);
    const fit=marker?.dataset.track==='saturn' ? .504 : .8624;
    return 'translate('+(x+a.left-b.left-b.width/2)+'px,'+(y+a.top-b.top-b.height/2)+'px) scale('+Math.min(.8,diameter/(fit*b.width))+')';
  }
  function visit(body){
    if(!overlay.hidden&&!current)return;
    const first=overlay.hidden;
    if(first)origin=document.activeElement;
    const token=++serial;
    clearTimeout(timer);clearTimeout(arrival);flight?.cancel();
    controls.open=roster.open=false;
    if(!find(body.id))restore.push(api.reveal(body.id));
    current=body;
    const marker=find(body.id);
    overlay.hidden=false;frame.classList.add('visiting');
    panel.hidden=true;
    get('.leave').focus({preventScroll:true});
    releaseMarker();
    selectedMarker=marker;
    if(marker)marker.style.visibility='hidden';
    preview(body);
    const duration=reduced.matches?0:1050;
    const start=transform(marker);
    map.style.transformOrigin=(marker?.offsetLeft||map.clientWidth/2)+'px '+(marker?.offsetTop||map.clientHeight/2)+'px';
    map.style.transform='scale(2.6)';
    flight=globe.animate([{transform:start,opacity:1},{transform:'none',opacity:1}],{duration,easing:'cubic-bezier(.28,.7,.18,1)'});
    get('small').textContent=(planets.indexOf(body)+1)+' / 8 · '+body.type;
    get('h2').textContent=body.name;get('p').textContent=body.description;
    get('dl').replaceChildren();
    for(const [label,value] of Object.entries(body.facts)){
      const dt=document.createElement('dt'),dd=document.createElement('dd');
      dt.textContent=label;dd.textContent=value;get('dl').append(dt,dd);
    }
    get('.profile-link').dataset.planet=body.id;
    arrival=setTimeout(()=>{
      if(token!==serial)return;
      panel.hidden=false;
      panel.scrollTop=0;
      play.textContent=playing?'Pause tour':'Play tour';schedule();
    },duration);
  }
  function leave(){
    if(!current)return;
    const token=++serial,end=transform(find(current.id));
    stop();clearTimeout(arrival);cancelAnimationFrame(raf);flight?.cancel();
    panel.hidden=true;current=null;map.style.transform='';
    const duration=reduced.matches?0:850;
    flight=globe.animate([{transform:'none'},{transform:end,opacity:1}],{duration,easing:'ease-in-out',fill:'forwards'});
    overlay.classList.add('returning');
    setTimeout(()=>{
      if(serial!==token)return;
      releaseMarker();overlay.hidden=true;overlay.classList.remove('returning');frame.classList.remove('visiting');
      map.style.transformOrigin='';
      restore.reverse().forEach(fn=>fn());restore=[];
      (origin?.getClientRects().length?origin:controls.querySelector('summary')).focus({preventScroll:true});
    },duration);
  }
  get('.leave').onclick=leave;
  prev.onclick=()=>step(-1);next.onclick=()=>step(1);
  play.onclick=()=>{if(playing)stop();else{playing=true;play.textContent='Pause tour';schedule()}};
  get('.profile-link').addEventListener('click',event=>{
    stop();
    location.assign('planets.html#'+event.currentTarget.dataset.planet);
  });
  tools.querySelector('.guide').onclick=()=>{playing=true;visit(planets[0])};
  search.oninput=()=>search.setCustomValidity('');
  tools.querySelector('form').onsubmit=e=>{
    e.preventDefault();
    const name=search.value.toLowerCase().trim();
    const body=name&&planets.find(p=>p.id.startsWith(name));
    if(body)visit(body);
    else{search.setCustomValidity('Choose a planet from Mercury to Neptune.');search.reportValidity()}
  };
  for(const container of [map,legend])container.addEventListener('click',e=>{
    const id=e.target.closest('[data-track]')?.dataset.track;
    const body=planets.find(p=>p.id===id);
    if(body){e.stopPropagation();visit(body)}
  });
  document.addEventListener('keydown',e=>{
    if(!current||document.querySelector('dialog[open]'))return;
    if(e.key==='Escape'){e.stopImmediatePropagation();leave()}
    if(e.key==='Tab'){
      const buttons=[...overlay.querySelectorAll('button')].filter(b=>b.getClientRects().length);
      const index=buttons.indexOf(document.activeElement);
      e.preventDefault();buttons[(index+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus();
    }
  },true);
  return {update};
}
