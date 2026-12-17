import * as T from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
const get=id=>document.getElementById(id);
const canvas=get('shield'),motion=get('motion'),reset=get('resetView');
const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.1,100);
const root=new T.Group(),field=new T.Group();
scene.add(root);
root.add(field);
const sun=new T.DirectionalLight(0xffeed9,3);
sun.position.set(-5,2,2);
root.add(sun,new T.AmbientLight(0x97beff,.55));
const earth=new T.Mesh(new T.SphereGeometry(1,48,48),new T.MeshPhongMaterial({color:0x346eaf,shininess:9}));
root.add(earth);
// Orient the Earth texture with the subsolar longitude facing the incoming wind.
let solarMinute=-1;
function solarOrientation(){
 const minute=Math.floor(Date.now()/60000);
 if(minute===solarMinute)return;
 solarMinute=minute;
 const days=minute/1440-10957.5;
 const rad=Math.PI/180;
 const anomaly=(357.529+.98560028*days)*rad;
 const longitude=(280.459+.98564736*days+1.915*Math.sin(anomaly)+.020*Math.sin(2*anomaly))*rad;
 const tilt=(23.439-.00000036*days)*rad;
 const declination=Math.asin(Math.sin(tilt)*Math.sin(longitude));
 const ascension=Math.atan2(Math.cos(tilt)*Math.sin(longitude),Math.cos(longitude));
 const sidereal=(280.46061837+360.98564736629*days)*rad;
 earth.rotation.y=Math.PI-ascension+sidereal;
 sun.position.set(-Math.cos(declination),Math.sin(declination),0);
}
const line=new T.LineBasicMaterial({color:0x63ecff,transparent:true,opacity:.33,depthWrite:false,blending:T.AdditiveBlending});
// Dipole loops stretched downstream for a schematic magnetotail.
for(let j=0;j<12;j++){
 const a=j*Math.PI/6;
 for(const radius of [1.55,2.1,2.8,3.5]){
  const points=[];
  for(let i=0;i<=96;i++){
   const t=i*Math.PI/96,s=Math.sin(t),r=radius*s*s;
   const x=r*s*Math.cos(a);
   points.push(new T.Vector3(x>0?x*(1+.55*r):x,r*Math.cos(t)*1.6,r*s*Math.sin(a)));
  }
  field.add(new T.Line(new T.BufferGeometry().setFromPoints(points),line));
 }
}
const count=1100,coords=new T.BufferAttribute(new Float32Array(count*3),3);
const geometry=new T.BufferGeometry();
geometry.setAttribute('position',coords);
const wind=new T.Points(geometry,new T.PointsMaterial({color:0xffc587,size:.034,transparent:true,opacity:.86}));
wind.frustumCulled=false;
root.add(wind);
const seeds=Array.from({length:count},()=>[Math.random()*20,Math.random()*Math.PI*2,Math.random()*4]);
let frame=0,last=0,time=0,visible=false,paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
function draw(){
 const level=Number(getLevel.value);
 field.scale.x=1-level*.075;
 field.scale.y=1-level*.04;
 line.color.setHSL(.52-level*.046,.95,.69);
 solarOrientation();
 for(let i=0;i<count;i++){
  const [phase,a,d]=seeds[i];
  const x=(phase+time*(1.55+level*.38))%20-10;
  const r=d+(3.6-.26*level)*Math.exp(-(Math.min(0,x)**2)/10)/(1+.14*d);
  coords.setXYZ(i,x,r*Math.cos(a),r*Math.sin(a));
 }
 coords.needsUpdate=true;
 renderer.render(scene,camera);
}
const getLevel=get('scenario');
function tick(now){
 time+=Math.min(.05,(now-last)/1000);
 last=now;draw();frame=requestAnimationFrame(tick);
}
function sync(){
 cancelAnimationFrame(frame);
 motion.textContent=paused?'Play':'Pause';
 if(!visible||document.hidden)return;
 draw();last=performance.now();
 if(!paused)frame=requestAnimationFrame(tick);
}
new ResizeObserver(([entry])=>{
 const {width,height}=entry.contentRect;
 if(!width||!height)return;
 renderer.setSize(width,height,false);
 camera.aspect=width/height;
 camera.position.z=Math.max(10,10/camera.aspect);
 camera.updateProjectionMatrix();sync();
}).observe(canvas);
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(canvas);
document.addEventListener('visibilitychange',sync);
motion.disabled=reset.disabled=false;
motion.onclick=()=>{paused=!paused;sync()};
reset.onclick=()=>{root.rotation.y=0;sync()};
getLevel.addEventListener('change',sync);
let start=0;
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);start=e.clientX};
canvas.onpointermove=e=>{
 if(!canvas.hasPointerCapture(e.pointerId))return;
 root.rotation.y+=(e.clientX-start)*.008;start=e.clientX;
 if(paused)draw();
};
new T.TextureLoader().load('assets/planet-textures/earth.webp',texture=>{
 texture.colorSpace=T.SRGBColorSpace;
 earth.material.map=texture;earth.material.color.set(0xffffff);earth.material.needsUpdate=true;sync();
});
