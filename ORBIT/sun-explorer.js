import {withButtonFeedback} from './action-feedback.js';
const $=id=>document.getElementById(id);
const layers=[
 ['Core','Center to ~25% of radius · ~15 million °C','Pressure and heat allow hydrogen nuclei to fuse into helium. A small fraction of their mass becomes energy, sustaining the Sun against its own gravity.'],
 ['Radiative zone','~25–70% of radius · ~7 to 2 million °C','Energy travels outward through repeated absorption and emission of photons. A random walk through dense plasma can take hundreds of thousands of years.'],
 ['Convection zone','Outer ~30% of radius · ~2 million °C at base','Hot plasma rises, cools near the surface and sinks. The tops of these circulating cells form a shifting pattern of bright granules.'],
 ['Photosphere','Visible surface · ~5,500 °C','Most visible sunlight escapes from this thin layer. Concentrated magnetic fields impede convection and create cooler, darker sunspots.'],
 ['Chromosphere','Above the photosphere · up to ~20,000 °C','Hydrogen produces a reddish rim during total eclipses. Thin jets called spicules rise into the atmosphere. The transition region above heats rapidly.'],
 ['Corona','Outer atmosphere · ~1–2 million °C','Hot, sparse plasma follows magnetic loops. Magnetic energy and waves likely help heat the corona. Some plasma escapes as the solar wind.']
];
const menu=$('solar-layer'),canvas=$('sun-view'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
layers.forEach(([name],i)=>menu.add(new Option(name,i)));
let yaw=0,pitch=0,zoom=1,clock=0,spin=!reduced.matches,cut=0,target=0,burst=0;
let last=0,frame,visible=false,render;
const effects=$('phenomena');
const notes=[
 'Illustrations · select an activity above. Play advances the model.',
 'Cool, dense plasma hangs in magnetic arches above the limb. Against the bright disk these structures appear as dark filaments.',
 'Tap either model spot. Strong magnetic fields suppress convection, leaving a cooler, darker surface.',
 'These schematic loops connect opposite magnetic polarities. Hot plasma outlines the otherwise invisible field in EUV images.',
 'Charged particles escape along open fields. Slow wind often travels near 400 km/s and fast streams can exceed 700 km/s.',
 'A magnetic structure erupts, carrying plasma into space. The repeated expanding front is accelerated. Try the arrival calculator below.'
];
effects.onchange=()=>{
 target=burst=0;zoom=effects.selectedIndex===5?.7:.88;
 if(effects.selectedIndex===2){yaw=pitch=0;spin=false}
 else if(effects.selectedIndex&&!reduced.matches)spin=true;
 refresh();
};
canvas.onclick=e=>{
 if(effects.selectedIndex!==2)return;
 const b=canvas.getBoundingClientRect(),k=.72*zoom;
 const x=(2*(e.clientX-b.left)/b.width-1)/k,y=(1-2*(e.clientY-b.top)/b.height)/k;
 const z=Math.sqrt(1-x*x-y*y);
 const lat=Math.asin(Math.cos(pitch)*y+Math.sin(pitch)*z);
 const lon=Math.atan2(x,Math.cos(pitch)*z-Math.sin(pitch)*y)+yaw;
 const near=(a,b)=>Math.hypot(Math.atan2(Math.sin(lon-a),Math.cos(lon-a)),lat-b)<.16;
 $('effect-note').textContent=near(-.42,.24)?'A · Umbra. The dark center is typically around 4,000 K, compared with roughly 5,800 K nearby.':near(.35,-.18)?'B · Penumbra. Inclined fields channel hot gas into bright and dark filaments around the central umbra.':notes[2];
};
function info(){
 if(target||burst)effects.selectedIndex=0;
 $('effect-note').textContent=notes[effects.selectedIndex];
 const i=menu.selectedIndex;
 $('heat').textContent=layers[i][1];$('mechanism').textContent=layers[i][2];
 $('slice').textContent=target?'Close layers':'Open layers';
 $('slice').setAttribute('aria-pressed',!!target);
 $('rotation').textContent=spin?'Pause':'Play';
 $('flare').setAttribute('aria-pressed',burst>0);
 $('model-note').textContent=!render?'Static image · layer guide available':burst?'Simulated flare · magnetic loop and flash':target?layers[i][0]+' · schematic, thickness exaggerated':layers[i][0]+' · illustrative surface, accelerated rotation';
}
function refresh(){
 cancelAnimationFrame(frame);last=0;info();
 if(visible&&render&&!document.hidden)frame=requestAnimationFrame(paint);
}
function paint(now){
 const dt=last?Math.min(.06,(now-last)/1000):0;last=now;
 if(spin){yaw+=dt*.095;clock+=dt}
 if(burst&&!reduced.matches){burst=Math.max(0,burst-dt);if(!burst)info()}
 cut=reduced.matches?target:cut+(target-cut)*(1-Math.exp(-dt*6));
 if(Math.abs(cut-target)<.001)cut=target;
 render();
 if(spin||cut!==target||(burst&&!reduced.matches))frame=requestAnimationFrame(paint);
}
menu.onchange=()=>{target=1;burst=0;zoom=1;refresh()};
$('slice').onclick=()=>{target=1-target;burst=0;zoom=1;if(target&&menu.selectedIndex===3)menu.selectedIndex=0;refresh()};
$('rotation').onclick=()=>{spin=!spin;refresh()};
$('flare').onclick=()=>{burst=burst?0:reduced.matches?2:4;target=0;zoom=.94;menu.selectedIndex=5;refresh()};
$('home-view').onclick=()=>{effects.selectedIndex=0;yaw=pitch=clock=target=burst=0;zoom=1;menu.selectedIndex=3;refresh()};
function move(x,y,k=1){
 yaw+=x;pitch=Math.max(-1.56,Math.min(1.56,pitch+y));zoom=Math.max(.7,Math.min(3,zoom*k));
}
$('zoom-in').onclick=()=>{move(0,0,1.2);refresh()};
$('zoom-out').onclick=()=>{move(0,0,1/1.2);refresh()};
const fingers=new Map();
function span(){const [a,b]=fingers.values();return b?Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY):0}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,e)};
canvas.onlostpointercapture=e=>fingers.delete(e.pointerId);
canvas.onpointermove=e=>{
 const old=fingers.get(e.pointerId);if(!old)return;
 const before=span();fingers.set(e.pointerId,e);
 if(before)move(0,0,span()/before);
 else move((old.clientX-e.clientX)*.009/zoom,(e.clientY-old.clientY)*.009/zoom);
 if(!spin)refresh();
};
canvas.onkeydown=e=>{
 const args={ArrowRight:[.14,0],ArrowLeft:[-.14,0],ArrowUp:[0,.14],ArrowDown:[0,-.14],'+':[0,0,1.2],'-':[0,0,.8]}[e.key];
 if(args){e.preventDefault();move(...args);refresh()}
};
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;refresh()}).observe(canvas);
reduced.onchange=()=>{spin=!reduced.matches;burst=0;refresh()};
document.addEventListener('visibilitychange',refresh);
menu.selectedIndex=3;

const fragment=`
precision highp float;
uniform sampler2D surface;
uniform vec3 camera;
uniform vec4 state;
uniform float mode;
varying vec2 xy;
void main(){
 vec2 p=xy/(.72*camera.z);
 float r=length(p),t=state.x,open=state.y,layer=state.z;
 float a=atan(p.y,p.x+.00001);
 float rays=.78+.12*sin(a*41.+t)+.1*sin(a*77.-t*.6);
 float d=max(0.,r-1.);
 vec3 col=vec3(1.,.33,.035)*rays*(.7*exp(-26.*d)+.26*exp(-7.*d));
 if(r<=1.){
   float z=sqrt(max(0.,1.-r*r));
   float c=cos(camera.y),s=sin(camera.y);
   float lat=asin(clamp(c*p.y+s*z,-1.,1.));
   float lon=atan(p.x,c*z-s*p.y)+camera.x;
   vec2 uv=vec2(.5+lon/6.283185,.5-lat/3.141593);
   uv.x+=.002*sin(lat*32.+t*.6);
   vec3 base=texture2D(surface,uv).rgb;
   col=(base*vec3(1.22,1.04,.82)+vec3(.2,.048,0.))*(.65+.48*sqrt(z));
   if(mode==2.){
     vec2 offset=vec2(sin(lon+.42),lat-.24);
     float spot=min(length(offset)+step(cos(lon+.42),0.),length(vec2(sin(lon-.35),lat+.18))+step(cos(lon-.35),0.));
     col*=.15+.42*smoothstep(.04,.06,spot)+.43*smoothstep(.08,.11,spot);
   }
   // The cut face intersects concentric shells in model coordinates.
   float plane=(1.-open-.48*p.x)/.877268;
   if(open>0.&&z>plane){
     if(plane < -z)col=vec3(0.);
     else{
       float h=length(vec3(p,plane));
       float band=h<.25?0.:h<.70?1.:h<.93?2.:h<.98?3.:4.;
       vec3 hot=band<.5?vec3(1.,.96,.65):band<1.5?vec3(1.,.58,.12):band<2.5?vec3(.98,.22,.03):band<3.5?vec3(1.,.8,.21):vec3(.86,.13,.05);
       float cells=sin(58.*p.y+t)*sin(62.*p.x+t);
       float structure=band==2.?cells:sin(145.*h-t);
       col=hot*(band==layer?1.18:.68)*(.94+.06*structure);
     }
   }
 }
 if(layer==5.)col+=vec3(1.,.48,.12)*.42*exp(-7.*abs(r-1.12))*rays;
 // Two footpoints and an expanding loop at the visible limb.
 if(state.w>0.){
   float f=1.-state.w*.25;
   vec2 q=mat2(.8,-.6,.6,.8)*p;
   float loop=length(vec2(q.x-.98,q.y*1.5));
   float arc=abs(loop-.11-.19*sin(3.14159*f));
   float flash=exp(-16.*length(q-vec2(.95,.08)));
   float strength=sin(3.14159*f);
   col+=vec3(1.,.69,.34)*strength*(flash*5.+smoothstep(.93,1.,q.x)*(exp(-90.*arc)*2.+exp(-15.*arc)));
 }
 if(r>1.){
   if(mode==1.||mode==3.){
     for(int i=0;i<6;i++){
       float n=float(i),angle=mode==1.?.65+.045*n:n*1.0472;
       vec2 axis=vec2(cos(angle),sin(angle));
       vec2 q=p-axis*.91;
       float radius=(mode==1.?.18+.052*n:.50)+.024*sin(t*1.6+n);
       float dist=abs(length(q)-radius);
       float flow=.68+.32*sin(9.*atan(q.y,q.x)-t*3.+n);
       col+=(mode==1.?vec3(1.,.24,.05):vec3(.35,.75,1.))*flow*(exp(-190.*dist)+.17*exp(-32.*dist));
     }
   }
   if(mode==4.){
     float lane=floor(a*64.);
     float seed=fract(sin(lane*73.)*43.);
     float phase=fract(d*.86-t*(.18+.2*seed)+seed);
     col+=vec3(1.,.7,.34)*smoothstep(.93,1.,phase)*exp(-d)*smoothstep(.31,.5,.5-abs(fract(a*64.)-.5));
   }
   if(mode==5.){
     float f=fract(t*.19+.48);
     float front=abs(length(p-vec2(.84,.32)*(1.+.65*f))-.48*f-.12);
     col+=vec3(1.,.46,.16)*(1.-smoothstep(.72,1.,f))*(1.5*exp(-55.*front)+.34*exp(-10.*front));
   }
 }
 gl_FragColor=vec4(col,1.);
}`;
function init(){
 const gl=canvas.getContext('webgl',{alpha:false,antialias:false});
 if(!gl)return;
 const program=gl.createProgram();
 for(const [type,src] of [[gl.VERTEX_SHADER,'attribute vec2 pos; varying vec2 xy; void main(){xy=pos;gl_Position=vec4(pos,0.,1.);}'],[gl.FRAGMENT_SHADER,fragment]]){
   const shader=gl.createShader(type);gl.shaderSource(shader,src);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
   gl.attachShader(program,shader);gl.deleteShader(shader);
 }
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
 const pos=gl.getAttribLocation(program,'pos'),camera=gl.getUniformLocation(program,'camera'),state=gl.getUniformLocation(program,'state');
 gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
 const mode=gl.getUniformLocation(program,'mode');
 const map=new Image();
 map.onload=()=>{
   gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,map);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.generateMipmap(gl.TEXTURE_2D);
   render=()=>{
     gl.uniform1f(mode,effects.selectedIndex);
     gl.uniform3f(camera,yaw,pitch,zoom);
     gl.uniform4f(state,clock,cut,menu.selectedIndex,burst);
     gl.drawArrays(gl.TRIANGLES,0,3);
   };
   canvas.style.background='none';refresh();
 };
 map.src='assets/planet-textures/sun.webp';
}
try{init()}catch(error){console.warn(error)}
refresh();

const stamp=value=>new Date(value).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})+' IST';
let loading=false;
async function observe(){
 if(loading||document.hidden)return false;
 loading=true;$('reload').disabled=true;
 try{
   const response=await fetch('/api/solar',{signal:AbortSignal.timeout(12000)});
   if(!response.ok)throw Error();
   const {image,observed,flux}=await response.json();
   if(!manual)showLatest(image,observed);
   $('level').textContent=flux?.current_class||'—';
   $('sample').textContent=flux?'GOES '+flux.satellite+' · '+stamp(flux.time_tag):'Feed unavailable';
   $('peak').textContent=flux?.max_class||'—';
   $('peak-time').textContent=flux?.max_time?stamp(flux.max_time):'No peak reported';
   return true;
 }catch{
   $('stamp').textContent='Refresh failed. '+($('sdo').hidden?'Try the source links.':$('stamp').textContent.replace(/^Refresh failed. /,''));
   $('sample').textContent='Update unavailable';
   $('level').textContent=$('peak').textContent=$('peak-time').textContent='—';
   return false;
 }finally{loading=false;$('reload').disabled=false}
}

// Archive playback advances only after each frame has loaded or failed.
const band=$('band'),period=$('window'),film=$('film'),play=$('play-film'),disk=$('sdo');
const channels={
 171:'Iron IX · about 600,000 K. Trace quiet coronal loops and the arches over active regions.',
 193:'Iron XII and XXIV · about 1.5 million K and 20 million K. Look for dark coronal holes and hot flare sites.',
 211:'Iron XIV · about 2 million K. Bright regions show hot, magnetically active corona.',
 304:'Helium II · about 50,000 K. Follow cooler material in prominences and filaments above the chromosphere.'
};
let manual=false,playing=false,anchor=Date.now(),peakDate=0,revision=0,timer;
function showLatest(image,observed){
 const id=++revision;
 disk.hidden=true;
 if(!image){$('stamp').textContent='Image unavailable · try Helioviewer';return}
 const img=new Image();
 img.onload=()=>{
   if(id!==revision)return;
   disk.src=image;disk.hidden=false;$('full-disk').href=image;
   $('stamp').textContent=band.value+' Å · observed '+stamp(observed);
 };
 img.onerror=()=>{if(id===revision)$('stamp').textContent='Frame unavailable'};
 img.src=image;
}
function togglePlay(value){
 playing=value;clearTimeout(timer);
 play.textContent=value?'Pause':+period.value?'Play':'Play 24h';
}
async function seek(){
 const id=++revision;
 clearTimeout(timer);
 manual=!!(+period.value||peakDate||band.value!=='171');
 const at=peakDate||(+period.value?anchor-(12-film.value)*period.value*300000:0);
 $('frame-label').textContent=peakDate?'Flare peak · '+stamp(at):at?'Frame '+(+film.value+1)+'/13 · '+stamp(at):'Latest available';
 $('band-info').textContent=band.value+' Å · '+channels[band.value]+' Colors are assigned to invisible ultraviolet light.';
 $('stamp').textContent='Requesting observation…';if(!playing)disk.hidden=true;
 try{
   const resp=await fetch('/api/solar?band='+band.value+(at?'&at='+at:''),{signal:AbortSignal.timeout(10000)});
   const {image,observed}=await resp.json();
   if(id!==revision)return;
   if(!image)throw Error();
   const img=new Image();img.src=image;
   await Promise.race([img.decode(),new Promise((_,reject)=>setTimeout(reject,12000))]);
   if(id!==revision)return;
   disk.src=image;disk.hidden=false;$('full-disk').href=image;
   $('stamp').textContent=band.value+' Å · observed '+stamp(observed);
 }catch{if(id===revision){disk.hidden=true;$('stamp').textContent='Frame unavailable · try another time or wavelength.'}}
 if(id!==revision||!playing)return;
 if(+film.value===12)togglePlay(false);
 else timer=setTimeout(()=>{film.stepUp();seek()},1000);
}
band.onchange=seek;
period.onchange=()=>{togglePlay(false);peakDate=0;film.value=12;anchor=Date.now();seek()};
play.onclick=()=>{
 if(playing)return togglePlay(false);
 if(!+period.value){period.value=24;anchor=Date.now()}
 peakDate=0;if(+film.value===12)film.value=0;
 togglePlay(true);seek();
};
film.oninput=()=>{
 if(!+period.value)period.value=24;
 peakDate=0;togglePlay(false);revision++;timer=setTimeout(seek,200);
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)togglePlay(false)});
const svg=(content,w=480,h=200)=>'<svg aria-hidden="true" viewBox="0 0 '+w+' '+h+'">'+content+'</svg>';
const dot=(x,y,r,color='#ffb457')=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+color+'"/>';
async function historyData(){
 let data={};
 try{data=await (await fetch('/api/solar?history=1')).json()}catch{}
 const {events,cycle,forecast}=data;
 $('events').textContent=events?events.length?'':'No peaks reported':'Archive unavailable';
 events?.forEach(([time,level])=>{
   const btn=document.createElement('button');
   btn.textContent=level+' · '+stamp(time);
   btn.onclick=()=>{
     togglePlay(false);peakDate=Date.parse(time);period.value=0;film.value=12;band.value=193;seek();
     $('observatory').scrollIntoView({behavior:reduced.matches?'instant':'smooth'});
   };
   $('events').append(btn);
 });
 const future=forecast?.filter(([date])=>Date.parse(date)+10800000>Date.now());
 const highest=future?.reduce((best,item)=>!best||item[1]>best[1]?item:best,null);
 $('storm').textContent=highest?'Highest forecast Kp '+highest[1]+' · 3 h from '+stamp(highest[0])+' · outlook through '+stamp(Date.parse(future.at(-1)[0])+10800000):'No current forecast available';
 const slider=$('month');
 slider.hidden=!cycle?.length;
 if(!cycle?.length){$('count').textContent='Cycle data unavailable';return}
 const max=Math.max(...cycle.map(row=>row[1]),1);
 const points=cycle.map(([,n],i)=>[8+784*i/Math.max(1,cycle.length-1),164-150*n/max]);
 $('chart').innerHTML=svg('<path d="M8 164H792 M8 89H792 M8 14H792" stroke="#ffffff33"/><polyline fill="none" stroke="#ffb779" stroke-width="2" points="'+points.join(' ')+'"/><circle id="cursor" fill="white" r="6"/>',800,180);
 slider.max=cycle.length-1;slider.value=slider.max;
 slider.oninput=()=>{
   const [x,y]=points[slider.value];
   $('cursor').setAttribute('cx',x);$('cursor').setAttribute('cy',y);
   $('count').textContent=cycle[0][0]+' → '+cycle.at(-1)[0]+' · '+cycle[slider.value][0]+' / index '+cycle[slider.value][1]+' · chart range 0–'+max;
 };
 slider.oninput();
}
$('reload').onclick=()=>withButtonFeedback($('reload'),async()=>{
 const [updated]=await Promise.all([observe(),historyData(),manual&&seek()]);
 return updated;
});
observe();historyData();
setInterval(()=>{if(!document.hidden){observe();historyData()}},300000);

// Mean diameters in km. Keep the same pixel-to-km conversion on both disks.
const planets={Mercury:4879,Venus:12104,Earth:12742,Mars:6779,Jupiter:139820,Saturn:116460,Uranus:50724,Neptune:49244};
const world=$('world');
for(const name of Object.keys(planets))world.add(new Option(name,name));
world.value='Earth';
world.onchange=()=>{
 const ratio=1391400/planets[world.value];
 $('scale').innerHTML=svg(dot(155,100,95)+dot(339,100,95/ratio,'#a7dbff')+'<path stroke="#a7dbff" d="M339 35v47m0 36v47"/>');
 $('ratio').textContent=world.value+' · '+planets[world.value].toLocaleString()+' km across. About '+ratio.toFixed(1)+' diameters fit across the Sun.';
};
world.onchange();

const stages=[
 ['p   +   p','Two protons must get close enough to fuse. Quantum tunneling makes this possible even though their electric charges repel.'],
 ['p + p → D + e⁺ + ν','One proton converts into a neutron. A deuterium nucleus, a positron and a neutrino emerge. This slow step sets the pace.'],
 ['D + p → ³He + γ','Deuterium captures a proton and emits a gamma ray. Repeat both reactions to form two helium-3 nuclei.'],
 ['³He + ³He → ⁴He + 2p','Two protons return to the plasma. Four net protons yield helium-4 and about 26.7 MeV including energy carried away by neutrinos.']
];
let step=0;
function fusion(){
 const [equation,detail]=stages[step];
 $('reaction').innerHTML=svg('<text x="240" y="110" fill="#ffc681" text-anchor="middle" font-size="32">'+equation+'</text>');
 $('physics').textContent=detail;
 $('fuse').textContent=step===3?'Start again':'Reaction '+(step+1)+' →';
}
$('fuse').onclick=()=>{step=(step+1)%4;fusion()};
fusion();

const milestones=[
 'August 2018 · Launch from Cape Canaveral. The probe headed inward toward Venus.',
 'October 2018 · First Venus flyby bent the trajectory toward a closer solar encounter.',
 'April 2021 · First measured crossing of the Alfvén critical surface into the magnetically dominated corona.',
 'November 2024 · The seventh Venus flyby set the final orbital geometry.',
 'December 2024 · A record pass about 6.1 million km above the surface at roughly 192 km/s. A carbon-composite shield faces the Sun.'
];
$('flight').oninput=()=>{
 const i=+$('flight').value,x=124-i*16;
 const major=(430-i*28-x)/2;
 const minor=Math.sqrt(major**2-(x+major-145)**2);
 $('path').innerHTML=svg('<ellipse cx="'+(x+major)+'" cy="110" rx="'+major+'" ry="'+minor+'" stroke="#efa674" stroke-dasharray="5 5"/>'+dot(145,110,12)+dot(x,110,7,'#9de7ff'),480,220);
 $('encounter').textContent=milestones[i];
};
$('flight').oninput();
const ages=[
 [58,'#ce937c','Birth · 4.6 billion years ago, gravity collapsed a molecular cloud. The center grew hot enough for hydrogen fusion.'],
 [36,'#ffe6ac','Today · Core hydrogen fusion supplies pressure that balances gravity. The Sun is roughly halfway through its main sequence.'],
 [94,'#fa6334','Red giant · In about five billion years core hydrogen will run low. A burning shell will inflate the envelope. Later helium fusion will produce carbon and oxygen.'],
 [14,'#b3eaff','Planetary nebula · The exposed hot core lights up expanding shells of gas shed near the end of giant evolution.'],
 [6,'#edfaff','White dwarf · An Earth-sized carbon–oxygen remnant slowly cools. Electron degeneracy pressure supports it against gravity.']
];
$('age').oninput=()=>{
 const i=+$('age').value,[r,color,text]=ages[i];
 const shells=[1,2,3,4,5,6].map(n=>'<circle cx="240" cy="100" r="'+(r+n*(i===3?13:6))+'" stroke="'+color+'" opacity="'+(.46/n)+'" stroke-width="7"/>').join('');
 $('life').innerHTML=svg((i===2?'':shells)+dot(240,100,r,color));
 $('era').textContent=text;
};
$('age').oninput();
$('speed').oninput=()=>{
 const speed=+$('speed').value,seconds=149600000/speed;
 $('arrival').textContent=speed+' km/s · '+(seconds/3600).toFixed(1)+' hours · '+stamp(Date.now()+seconds*1000);
};
$('speed').oninput();
