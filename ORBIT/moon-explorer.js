import {moonsByPlanet,moonCatalogSource} from './moons.js';
import {sunlight,switcher,phaseAngle} from './lunar-views.js';
import {bodies} from './data.js';
const el=id=>document.getElementById(id);
const sites=[
 ['Near side',0,0,1,'Dark basalt plains fill ancient impact basins. Drag the globe to see the heavily cratered far side.'],
 ['Tranquility Base',.674,23.473,6,'Apollo 11 landed on this basalt plain in July 1969. Armstrong and Aldrin collected rock and soil samples. The lander is smaller than a pixel on this map.'],
 ['Tycho crater',-43.31,-11.36,7,'Bright streaks radiate from this roughly 85 km impact crater. The impact scattered fresh rock across the older southern highlands.'],
 ['Copernicus crater',9.62,-20.08,8,'Terraced walls surround a group of central peaks. The rock rebounded after impact, and unstable slopes collapsed inward.'],
 ['Montes Apenninus',18.9,-3.7,5,'This mountain arc borders the Imbrium impact basin. Apollo 15 explored the foot of these mountains near Hadley Rille.'],
 ['Chandrayaan-3 landing region',-69.37,32.32,5,'Vikram landed in the southern highlands in August 2023. Pragyan measured the chemistry of the soil, including the presence of sulfur.'],
 ['Shackleton crater',-89.9,0,4,'Near the south pole, sunlight grazes the rim while parts of the floor stay permanently shaded. The map cannot show ice deposits directly.'],
 ['Orientale basin',-19.4,-92.8,3,'Several mountain rings trace an ancient impact basin straddling the western limb. Its dark center contains volcanic deposits.'],
 ['South Pole–Aitken basin',-53,-169,1.8,'An enormous depression on the far side records one of the earliest major impacts. Chang’e 6 returned samples from within this basin in 2024.'],
 ['Far side',0,180,1,'Highlands dominate this hemisphere. Tidal locking keeps it turned away from Earth, but it receives sunlight too.']
];
const missionNotes={
  1:['Apollo 11','https://www.nasa.gov/mission/apollo-11/'],
  4:['Apollo 15','https://www.nasa.gov/mission/apollo-15/'],
  5:['Chandrayaan-3 · ISRO','https://www.isro.gov.in/Chandrayaan3_Details.html']
};
const surface=el('site'),canvas=el('lunar-globe'),motion=matchMedia('(prefers-reduced-motion: reduce)');
sites.forEach(([name],i)=>surface.add(new Option(name,i)));
const cut=el('cutaway'),cutContext=cut.getContext('2d'),depth=el('depth');
let live=false,solar,drawCut,cutFlight,cutDirty=true,cutDepth=1;
let lat=0,lon=0,zoom=1,spin=!motion.matches,flight,playing=false,frame,last=0,draw,ready=false;
const dual=el('dual'),clock=el('clock');
let racing=false,elapsed=0;
const visible=new Set(),orbit=el('sat').ownerSVGElement;
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b)),wrap=x=>((x+180)%360+360)%360-180;
function updateNote(){
 const note=sites[surface.selectedIndex][4];
 el('site-title').textContent=sites[surface.selectedIndex][0];
 el('site-note').textContent=note;
 const mission=missionNotes[surface.selectedIndex],link=el('mission-note');
 link.hidden=!mission;
 if(mission){link.textContent=mission[0]+' ↗';link.href=mission[1]}
}
function locate(){
 updateNote();
 const [,y,x,z]=sites[surface.selectedIndex];
 spin=false;
 flight={lat,lon,zoom,y,x:lon+wrap(x-lon),z,start:performance.now()};
 refresh();
}
surface.onchange=locate;
const query=el('query'),matches=el('matches'),finder=el('finder');
function chooseSite(i){
 surface.selectedIndex=i;
 query.value=sites[i][0];
 matches.hidden=true;
 locate();
 if(matchMedia('(max-width:850px)').matches){
   query.blur();
   canvas.scrollIntoView({block:'center',behavior:motion.matches?'instant':'smooth'});
 }
}
function searchSites(){
 const term=query.value.trim().toLowerCase();
 matches.replaceChildren();
 sites.forEach(([name,,,,description],i)=>{
   const mission=missionNotes[i]?.[0]||'';
   if(!(name+' '+mission+' '+description).toLowerCase().includes(term))return;
   const result=document.createElement('button');
   result.type='button';result.textContent=name+(mission?' · '+mission:'');
   result.onclick=()=>chooseSite(i);
   matches.append(result);
 });
 if(!matches.childElementCount){
   const empty=document.createElement('p');empty.textContent='No matches. Try Tycho or Apollo 11.';matches.append(empty);
 }
 matches.hidden=false;
}
query.oninput=searchSites;
query.onfocus=()=>{query.select();searchSites()};
finder.onsubmit=e=>{e.preventDefault();searchSites();matches.querySelector('button')?.click()};
document.addEventListener('pointerdown',e=>{if(!finder.contains(e.target))matches.hidden=true});
finder.onfocusout=e=>{if(e.relatedTarget&&!finder.contains(e.relatedTarget))matches.hidden=true};
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){matches.hidden=true;query.blur()}
 if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target.matches('input,select,textarea')){
   e.preventDefault();query.focus();
 }
});
el('shortcuts').onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 chooseSite(b.id==='random'?(surface.selectedIndex+1+Math.floor(Math.random()*(sites.length-1)))%sites.length:+b.dataset.place);
};
el('site-note').textContent=sites[0][4];
el('reset').onclick=()=>{query.value='';matches.hidden=true;surface.selectedIndex=0;locate()};
el('spin').onclick=()=>{flight=null;spin=!spin;refresh()};
function change(dx,dy,factor=1){
 flight=null;spin=false;lon=wrap(lon+dx);lat=clamp(lat+dy,-90,90);zoom=clamp(zoom*factor,1,10);refresh();
}
el('plus').onclick=()=>change(0,0,1.35);
el('minus').onclick=()=>change(0,0,1/1.35);
const touches=new Map();
const span=()=>{const [a,b]=touches.values();return b?Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY):0};
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,e);change(0,0)};
canvas.onlostpointercapture=e=>touches.delete(e.pointerId);
canvas.onpointermove=e=>{
 const old=touches.get(e.pointerId);if(!old)return;
 const before=span();touches.set(e.pointerId,e);
 const scale=145/(canvas.clientWidth*zoom);
 if(before)change(0,0,span()/before);
 else change((old.clientX-e.clientX)*scale,(e.clientY-old.clientY)*scale);
};
canvas.onkeydown=e=>{
 const args={ArrowUp:[0,5],ArrowDown:[0,-5],ArrowLeft:[-5,0],ArrowRight:[5,0],'+':[0,0,1.25],'-':[0,0,.8]}[e.key];
 if(args){e.preventDefault();change(...args)}
};
function init(){
 const gl=canvas.getContext('webgl',{alpha:true});
 if(!gl||gl.getParameter(gl.MAX_TEXTURE_SIZE)<4096)throw Error('Texture unsupported');
 const program=gl.createProgram();
 function shader(type,code){
   const s=gl.createShader(type);gl.shaderSource(s,code);gl.compileShader(s);
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
   gl.attachShader(program,s);gl.deleteShader(s);
 }
 shader(gl.VERTEX_SHADER,'attribute vec2 pos;varying vec2 uv;void main(){gl_Position=vec4(pos,0.,1.);uv=pos;}');
 shader(gl.FRAGMENT_SHADER,`precision highp float;
 varying vec2 uv;
 uniform sampler2D atlas;
 uniform vec3 view;
 uniform vec3 sun;
 uniform float section;
 uniform float selected;
 void main(){
   vec2 p=uv/(.83*view.z);
   float r=dot(p,p);
   if(r>1.) discard;
   float z=sqrt(max(0.,1.-r));
   if(section>=0.){
     // Slice a sphere with an oblique plane. Each ring is a spherical shell intersection.
     float plane=(1.-section-.55*p.x)/.83516465;
     if(z>plane){
       if(plane < -z)discard;
       float radius=length(vec3(p,plane));
       float band=radius>.92?0.:radius>.43333?1.:radius>.33333?2.:radius>.23333?3.:4.;
       vec3 rock=band<.5?vec3(.79,.75,.68):band<1.5?vec3(.68,.31,.16):band<2.5?vec3(.94,.45,.13):band<3.5?vec3(1.,.69,.21):vec3(1.,.89,.58);
       float grain=.95+.035*sin(radius*115.+sin(p.y*33.))+.015*sin(p.x*300.);
       float glow=band==selected?1.16:.78;
       gl_FragColor=vec4(rock*grain*glow*(.93+.12*p.y),1.);
       return;
     }
   }
   float c=cos(view.x),s=sin(view.x);
   float latitude=asin(clamp(c*p.y+s*z,-1.,1.));
   float longitude=atan(p.x,c*z-s*p.y)+view.y;
   vec2 coord=vec2(.5+longitude/6.2831853,.5-latitude/3.14159265);
   vec3 color=texture2D(atlas,coord).rgb;
   float light=.42+.75*max(0.,dot(vec3(p,z),normalize(vec3(-.58,.37,.8))));
   if(section<0.&&length(sun)>.01){
     vec3 n=vec3(cos(latitude)*cos(longitude),cos(latitude)*sin(longitude),sin(latitude));
     float altitude=dot(n,normalize(sun));
     light=.055+1.16*sqrt(max(altitude,0.))*smoothstep(-.005,.005,altitude);
   }
   gl_FragColor=vec4(color*light,1.);
 }`);
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Link failed');
 gl.useProgram(program);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
 const pos=gl.getAttribLocation(program,'pos'),view=gl.getUniformLocation(program,'view');
 gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
 const sun=gl.getUniformLocation(program,'sun'),section=gl.getUniformLocation(program,'section'),selected=gl.getUniformLocation(program,'selected');
 const map=new Image();
 map.onload=()=>{
   gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,map);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.generateMipmap(gl.TEXTURE_2D);
   drawCut=()=>{
     gl.clear(gl.COLOR_BUFFER_BIT);
     gl.uniform3f(view,0,-.5+cutDepth*.5,1.1);
     gl.uniform1f(section,cutDepth);gl.uniform1f(selected,layer.selectedIndex);
     gl.drawArrays(gl.TRIANGLES,0,3);
     cutContext.clearRect(0,0,cut.width,cut.height);
     cutContext.drawImage(canvas,0,0,cut.width,cut.height);
   };
   el('flat-cut').hidden=true;el('flat-cut').style.display='none';cut.hidden=false;el('cut-controls').hidden=false;
   draw=()=>{gl.clear(gl.COLOR_BUFFER_BIT);gl.uniform1f(section,-1);gl.uniform3fv(sun,live?solar.direction:[0,0,0]);gl.uniform3f(view,lat*Math.PI/180,lon*Math.PI/180,zoom);gl.drawArrays(gl.TRIANGLES,0,3)};
   ready=true;canvas.style.background='none';refresh();
 };
 map.onerror=fallback;map.src='lunar-map.webp';
}
function fallback(){
 ready=false;canvas.style.background='';
 el('center').textContent='Static Moon • 3D unavailable';
 for(const id of ['minus','plus','spin','reset','realtime'])el(id).disabled=true;
}
const slider=el('day');
const phaseNames=['New moon','Waxing crescent','First quarter','Waxing gibbous','Full moon','Waning gibbous','Last quarter','Waning crescent'];
function showNow(){
 const now=new Date();
 solar=sunlight(now);slider.max=solar.duration.toFixed(4);
 const phaseName=phaseNames[Math.round(solar.angle/45)%8];
 el('current-phase').textContent=phaseName;
 el('current-light').textContent=(100*solar.fraction).toFixed(1)+'%';
 el('current-age').textContent=solar.age.toFixed(1)+' days';
 el('live-readout').textContent=now.toISOString().slice(11,16)+' UTC · '+phaseName+' · '+el('current-light').textContent+' lit from Earth';
}
function syncNow(){if(!document.hidden){showNow();refresh()}}
el('realtime').onclick=()=>{
 live=!live;el('realtime').setAttribute('aria-pressed',live);
 el('realtime').textContent=live?'Live sunlight · On':'Live sunlight';
 el('live-readout').hidden=!live;
 if(live){spin=false;flight=null;lat=lon=0;zoom=1;surface.selectedIndex=0;query.value='';updateNote()}
 syncNow();
};
showNow();
setInterval(syncNow,60000);
window.addEventListener('pageshow',syncNow);
document.addEventListener('visibilitychange',syncNow);
el('today').onclick=()=>{
 showNow();playing=false;day=solar.age;refresh();
 el('timeline').scrollIntoView({behavior:motion.matches?'instant':'smooth'});
};
let day=0;
function phase(){
 const angle=phaseAngle(day,solar.duration)*Math.PI/180;
 el('sat').setAttribute('transform','translate('+(280+134*Math.cos(angle))+' '+(175-134*Math.sin(angle))+')');
 el('face').setAttribute('cx',-15*Math.cos(angle));el('face').setAttribute('cy',15*Math.sin(angle));
 el('phase').textContent='Day '+day.toFixed(2)+' · '+Math.round(50*(1-Math.cos(angle)))+'% illuminated from Earth';
 el('phase-name').textContent=phaseNames[Math.round(angle*4/Math.PI)%8];
 slider.value=day;
}
slider.oninput=()=>{day=+slider.value;playing=false;refresh()};
el('run').onclick=()=>{playing=!playing;refresh()};
el('restart').onclick=()=>{day=0;playing=false;refresh()};
function paint(now){
 const dt=last?clamp(now-last,0,60):0;last=now;
 const globeActive=visible.has(canvas)&&ready,orbitActive=visible.has(orbit)&&playing;
 const cutActive=ready&&visible.has(cut);
 if(cutActive&&cutFlight){
   const f=cutFlight,u=motion.matches?1:clamp((now-f.start)/1000,0,1);
   cutDepth=f.from+(f.to-f.from)*u*u*(3-2*u);
   depth.value=100*cutDepth;cutDirty=true;
   if(u===1)cutFlight=null;
 }
 if(cutActive&&cutDirty){drawCut();cutDirty=false}
 if(globeActive){
   if(flight){
     const f=flight,u=motion.matches?1:clamp((now-f.start)/850,0,1),t=u*u*(3-2*u);
     lat=f.lat+(f.y-f.lat)*t;lon=wrap(f.lon+(f.x-f.lon)*t);zoom=f.zoom+(f.z-f.zoom)*t;
     if(u===1)flight=null;
   }else if(spin)lon=wrap(lon+dt*.003);
   draw();
   el('center').textContent=Math.abs(lat).toFixed(2)+'° '+(lat<0?'S':'N')+' · '+Math.abs(lon).toFixed(2)+'° '+(lon<0?'W':'E')+' · '+zoom.toFixed(1)+'×';
 }
 if(orbitActive){day=(day+dt*.0015)%solar.duration;phase()}
 const raceActive=racing&&visible.has(dual);
 if(raceActive){
   elapsed=Math.min(30,elapsed+dt*.00055);
   if(elapsed===30){racing=false;el('race').textContent='Play comparison'}
   positionMoons();
 }
 if((cutActive&&cutFlight)||raceActive||orbitActive||(globeActive&&(spin||flight)))frame=requestAnimationFrame(paint);
}
function refresh(){
 cancelAnimationFrame(frame);last=0;
 el('spin').textContent=spin?'Auto-rotate · On':'Auto-rotate · Off';el('spin').setAttribute('aria-pressed',spin);el('run').textContent=playing?'Pause orbit':'Play orbit';
 phase();if(!document.hidden)frame=requestAnimationFrame(paint);
}
const observer=new IntersectionObserver(entries=>{
 for(const e of entries)if(e.isIntersecting)visible.add(e.target);else visible.delete(e.target);
 refresh();
});
observer.observe(cut);observer.observe(dual);observer.observe(canvas);observer.observe(orbit);
document.addEventListener('visibilitychange',refresh);
motion.onchange=()=>{spin=playing=racing=false;el('race').textContent='Play comparison';refresh()};
try{init()}catch{fallback()}
refresh();

const layers=[
 ['Crust','40–60 km thick','A magma ocean cooled after the Moon formed. Less dense minerals floated upward to form the pale highlands. The far-side crust is generally thicker.',150,'#cfc5b7'],
 ['Mantle','Mostly silicate rock','Olivine and pyroxene dominate this rocky layer. Partial melting supplied basalt that flooded large impact basins.',138,'#ad6b48'],
 ['Transition zone','Partially molten material','Seismic measurements suggest a zone of partially melted material near the core. Its exact boundaries remain uncertain.',65,'#d68846'],
 ['Outer core','About 90 km thick','A liquid iron-rich shell surrounds the solid center. Seismic waves travel differently through liquid and solid material.',50,'#f1b254'],
 ['Inner core','About 240 km radius','The dense iron-rich center occupies a smaller fraction of the Moon than Earth’s core occupies of Earth.',35,'#ffdf96']
];
const layer=el('layer');
layers.forEach(([name],i)=>layer.add(new Option(name,i)));
layer.onchange=()=>{
 const i=layer.selectedIndex;
 cutDirty=true;
 if(cutDepth<1||cutFlight)openCut(1);
 refresh();
 el('flat-cut').innerHTML=layers.map(([name,,,r,color],j)=>'<circle cx="250" cy="170" r="'+r+'" fill="'+color+'" stroke="'+(i===j?'white':'none')+'" stroke-width="4"><title>'+name+'</title></circle>').join('');
 Array.from(el('flat-cut').children).forEach((circle,j)=>circle.onclick=()=>{layer.selectedIndex=j;layer.onchange()});
 el('layer-name').textContent=layers[i][1];el('layer-note').textContent=layers[i][2]+' Layer widths are exaggerated.';
};
function openCut(to){
 cutFlight={from:cutDepth,to,start:performance.now()};
 el('open-cut').textContent=to?'Close layers':'Open layers';refresh();
}
el('open-cut').onclick=()=>openCut((cutFlight?.to??cutDepth)>.5?0:1);
depth.oninput=()=>{
 cutFlight=null;cutDepth=depth.value/100;cutDirty=true;
 el('open-cut').textContent=cutDepth>.5?'Close layers':'Open layers';refresh();
};
cut.onclick=e=>{
 const rect=cut.getBoundingClientRect();
 const x=(2*(e.clientX-rect.left)/rect.width-1)/.913,y=(1-2*(e.clientY-rect.top)/rect.height)/.913;
 const z=(1-cutDepth-.55*x)/.83516465,r=Math.hypot(x,y,z);
 if(r>1){if(x*x+y*y<=1)openCut(1);return}
 layer.selectedIndex=layers.findLastIndex(row=>row[3]>=r*150);
 layer.onchange();
};
layer.onchange();
const facts={
 moon:[1.62,'−173 to 127 °C','Apollo 11 · 1969','https://www.nasa.gov/mission/apollo-11/'],
 io:[1.796,'~−143 °C outside hot spots','Juno','https://science.nasa.gov/mission/juno/'],
 europa:[1.315,'~−160 °C','Europa Clipper','https://science.nasa.gov/mission/europa-clipper/'],
 ganymede:[1.428,'−183 to −113 °C','Galileo','https://science.nasa.gov/mission/galileo/'],
 callisto:[1.236,'~−139 °C','Galileo','https://science.nasa.gov/mission/galileo/'],
 titan:[1.352,'~−179 °C','Cassini–Huygens','https://science.nasa.gov/mission/cassini/'],
 enceladus:[.113,'~−201 °C','Cassini','https://science.nasa.gov/mission/cassini/'],
 triton:[.779,'~−235 °C','Voyager 2','https://science.nasa.gov/mission/voyager/'],
 phobos:[.0057,'−112 to −4 °C','Mars Express','https://www.esa.int/Science_Exploration/Space_Science/Mars_Express'],
 deimos:[.003,'Unknown','Mars Express','https://www.esa.int/Science_Exploration/Space_Science/Mars_Express'],
 titania:[.379,'~−203 °C','Voyager 2','https://science.nasa.gov/mission/voyager/'],
 charon:[.288,'~−220 °C','New Horizons','https://science.nasa.gov/mission/new-horizons/']
};
const moons=bodies.filter(b=>b.category==='Moons'&&facts[b.id]);
switcher(moons,()=>{updateNote();refresh()});
const selectors=['first','second'].map((key,i)=>{
 const menu=document.createElement('select');
 menu.setAttribute('aria-label',key+' moon');
 for(const m of moons)menu.add(new Option(m.name,m.id));
 menu.value=i?'europa':'moon';el(key).append(menu);return menu;
});
// Semimajor axes in km, signed sidereal periods in Earth days.
const orbits={moon:[384400,27.322],io:[421800,1.769],europa:[671100,3.551],ganymede:[1070400,7.1556],callisto:[1882700,16.69],titan:[1221900,15.945],enceladus:[238400,1.37],triton:[354800,-5.877],phobos:[9375,.3187],deimos:[23457,1.2625],titania:[436298,8.706],charon:[19596,6.387]};
function positionMoons(){
 clock.value=elapsed;
 el('elapsed').textContent=elapsed.toFixed(2)+' Earth days';
 selectors.forEach((menu,i)=>{
   const a=elapsed*2*Math.PI/orbits[menu.value][1];
   el('orbiter'+i).setAttribute('transform','translate('+102*Math.cos(a)+' '+(-102*Math.sin(a))+')');
 });
}
function setRace(on){
 racing=on;el('race').textContent=on?'Pause comparison':'Play comparison';positionMoons();refresh();
}
el('race').onclick=()=>{if(elapsed===30)elapsed=0;setRace(!racing)};
el('zero').onclick=()=>{elapsed=0;setRace(false)};
clock.oninput=()=>{elapsed=+clock.value;setRace(false)};
function compare(){
 dual.replaceChildren();
 selectors.forEach((menu,i)=>{
   for(const opt of menu.options)opt.disabled=opt.value===selectors[1-i].value;
   const m=moons.find(b=>b.id===menu.value),[g,temp,mission,url]=facts[m.id];
   const [distance,period]=orbits[m.id];
   const host=m.facts.Orbits;
   const group=document.createElementNS('http://www.w3.org/2000/svg','g');
   group.setAttribute('transform','translate('+(150+300*i)+' 146)');
   group.innerHTML='<circle r="102" fill="none" stroke="#617187" stroke-dasharray="4 4"/><image href="assets/'+host.toLowerCase()+'.webp" x="-44" y="-44" width="88" height="88"/><g id="orbiter'+i+'"><image href="assets/'+m.id+'.webp" x="-17" y="-17" width="34" height="34"/></g><text y="136" text-anchor="middle" fill="#fdd4ad" font-size="19">'+m.name+' · '+host+'</text>';
   dual.append(group);
   const rows={...m.facts,'Semimajor axis':distance.toLocaleString('en-US')+' km','Direction':period<0?'Retrograde':'Prograde','Surface gravity':g+' m/s²','Surface temperature':temp};
   delete rows['Mean orbital distance'];
   const panel=menu.parentElement;
   panel.querySelector('div')?.remove();
   const box=document.createElement('div');
   box.innerHTML='<img loading="lazy" src="assets/'+m.id+'.webp" alt="'+m.name+'"><h3>'+m.name+'</h3><p>'+m.line+'</p><dl>'+Object.entries(rows).map(([k,v])=>'<dt>'+k+'</dt><dd>'+v+'</dd>').join('')+'</dl><details><summary>Field notes</summary><p>'+m.description+'</p><p>'+m.highlight+'</p></details><p><a href="'+url+'">'+mission+' ↗</a></p><a href="https://science.nasa.gov/'+m.source+'">NASA profile ↗</a>';
   panel.append(box);
 });
 elapsed=0;setRace(false);
}
selectors.forEach(menu=>menu.onchange=compare);compare();

const featuredNames=new Set(moons.map(m=>m.name));
const catalog={...moonsByPlanet,pluto:[['Styx'],['Nix'],['Kerberos'],['Hydra']]};
for(const [host,rows] of Object.entries(catalog)){
 const names=rows.map(([name,code])=>name||code).filter(name=>name&&!featuredNames.has(name));
 if(!names.length)continue;
 const group=document.createElement('details'),label=document.createElement('summary'),list=document.createElement('ul');
 label.textContent=host[0].toUpperCase()+host.slice(1)+' · '+names.length;
 for(const name of names.sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))){
   const item=document.createElement('li');
   item.textContent=name;list.append(item);
 }
 group.append(label,list);el('moon-groups').append(group);
}
el('catalog-source').href=moonCatalogSource;
