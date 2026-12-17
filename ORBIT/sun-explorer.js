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
function info(){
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
$('home-view').onclick=()=>{yaw=pitch=clock=target=burst=0;zoom=1;menu.selectedIndex=3;refresh()};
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
 const map=new Image();
 map.onload=()=>{
   gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,map);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.generateMipmap(gl.TEXTURE_2D);
   render=()=>{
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
 if(loading||document.hidden)return;
 loading=true;$('reload').disabled=true;
 try{
   const response=await fetch('/api/solar',{signal:AbortSignal.timeout(12000)});
   if(!response.ok)throw Error();
   const {image,observed,flux}=await response.json();
   const disk=$('sdo');
   if(image){
     disk.onload=()=>{disk.hidden=false;$('stamp').textContent='SDO / AIA · '+stamp(observed);$('full-disk').href=image};
     disk.onerror=()=>{disk.hidden=true;$('stamp').textContent='Image unavailable. Visit Helioviewer below.'};
     if(disk.src!==image||!disk.naturalWidth)disk.src=image;
     else disk.onload();
   }else $('stamp').textContent=disk.hidden?'Image unavailable':'Last available image · '+$('stamp').textContent.replace(/^Last available image · /,'');
   $('level').textContent=flux?.current_class||'—';
   $('sample').textContent=flux?'GOES '+flux.satellite+' · '+stamp(flux.time_tag):'Feed unavailable';
   $('peak').textContent=flux?.max_class||'—';
   $('peak-time').textContent=flux?.max_time?stamp(flux.max_time):'No peak reported';
 }catch{
   $('stamp').textContent='Refresh failed. '+($('sdo').hidden?'Try the source links.':$('stamp').textContent.replace(/^Refresh failed. /,''));
   $('sample').textContent='Update unavailable';
   $('level').textContent=$('peak').textContent=$('peak-time').textContent='—';
 }finally{loading=false;$('reload').disabled=false}
}
$('reload').onclick=observe;
observe();setInterval(observe,300000);
