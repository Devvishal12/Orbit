const $=id=>document.getElementById(id);
const flights=[
 ['14 Jul 2023','LVM3 · Sriharikota','Vikram','ISRO’s four-legged lander carried the Pragyan rover. Its propulsion module carried the combined vehicle to lunar orbit.','https://www.isro.gov.in/Chandrayaan3_Details.html',[
 ['Earth orbit','A series of burns stretched the orbit before the 1 August departure.'],
 ['Lunar transfer','The spacecraft coasted toward the Moon under the influence of Earth and lunar gravity.'],
 ['5 Aug · Lunar capture','A braking burn inserted Chandrayaan-3 into lunar orbit.'],
 ['17 Aug · Separation','Vikram separated from the propulsion module, then lowered its orbit.'],
 ['23 Aug · Powered descent','Throttleable engines reduced the horizontal and vertical speeds. Sensors helped select a landing site.'],
 ['Touchdown','Vikram touched down at about 69° south. Pragyan later rolled down a ramp onto the surface.']]],
 ['16 Jul 1969','Saturn V · Kennedy Space Center','Eagle','The descent stage supported four legs and a landing engine. The ascent stage later lifted Armstrong and Aldrin back to lunar orbit.','https://www.nasa.gov/mission/apollo-11/',[
 ['Parking orbit','The third stage and the spacecraft entered Earth orbit.'],
 ['Translunar injection','A second firing of the S-IVB stage sent Apollo toward the Moon. Columbia docked with Eagle.'],
 ['19 Jul · Lunar orbit','The service propulsion engine slowed Apollo into orbit around the Moon.'],
 ['20 Jul · Undocking','Collins remained aboard Columbia while Armstrong and Aldrin prepared Eagle.'],
 ['Powered descent','Armstrong steered past a boulder field toward a smoother landing area.'],
 ['Tranquility Base','Eagle landed on 20 July UTC. The astronauts later returned samples to Earth.']]],
 ['20 Aug 1977','Titan IIIE · Cape Canaveral','Voyager 2','A high-gain antenna points toward Earth. Long booms carry instruments and radioisotope generators supply electricity far from sunlight.','https://science.nasa.gov/mission/voyager/',[
 ['Earth departure','The upper stages accelerated the probe onto an escape path.'],
 ['1979 · Jupiter','The probe used the giant planet’s gravity to redirect its trajectory.'],
 ['1981 · Saturn','Voyager examined the rings and moons before turning toward Uranus.'],
 ['1986 · Uranus','The encounter revealed an unusually tilted magnetic field.'],
 ['1989 · Neptune','Voyager photographed the Great Dark Spot and active plumes on Triton.'],
 ['2018 · Interstellar space','The spacecraft crossed the heliopause, the outer boundary of the solar wind bubble.']]]
];
const select=$('vehiclePick'),slider=$('playhead'),play=$('playFlight');
let mission=0,progress=0,playing=false,inspect=false,stage=-1,draw=()=>{},reset=()=>{},sync=()=>{},steps=[];
function present(){
 const i=inspect?-2:Math.min(steps.length-1,Math.floor(progress*(steps.length-1)+.00001));
 if(stage===i)return;
 stage=i;
 const flight=flights[mission];
 $('stageNo').textContent=inspect?'SPACECRAFT / SCHEMATIC':flight[0]+' · '+(i+1)+' / '+steps.length;
 $('stageName').textContent=inspect?flight[2]:steps[i][0];
 $('stageText').textContent=inspect?flight[3]:steps[i][1];
 [...$('stageButtons').children].forEach((b,j)=>b.setAttribute('aria-pressed',j===i));
}
function control(value){
 playing=value;play.textContent=playing?'Pause':inspect?'Rotate':progress>=1?'Replay':progress?'Resume':'Start launch';sync();
}
function seek(t){
 progress=t;slider.value=Math.round(t*1000);present();control(false);draw();
}
function switchMode(model){
 inspect=model;stage=-1;
 $('pathMode').setAttribute('aria-pressed',!model);$('modelMode').setAttribute('aria-pressed',model);
 slider.disabled=model;$('stageButtons').style.display=model?'none':'flex';
 reset();seek(progress);
}
function choose(){
 mission=select.selectedIndex;progress=0;
 const flight=flights[mission];
 steps=[['Countdown',flight[1]+' · final checks before ignition.'],['Liftoff','Thrust exceeds the weight of the launch vehicle. The stack begins its ascent.'],['Stage separation','Spent hardware falls away. The upper stage continues accelerating the spacecraft.'],...flight[5]];
 $('missionSource').href=flight[4];$('stageButtons').replaceChildren();
 steps.forEach(([name],i)=>{
   const b=document.createElement('button');b.textContent=i+1;b.title=name;b.setAttribute('aria-label',name);
   b.onclick=()=>seek(i/(steps.length-1));$('stageButtons').append(b);
 });
 switchMode(inspect);
}
select.onchange=choose;
$('modelMode').onclick=()=>switchMode(true);
$('pathMode').onclick=()=>switchMode(false);
slider.oninput=()=>seek(slider.value/1000);
$('restart').onclick=choose;
play.onclick=()=>{if(!playing&&progress===1&&!inspect)seek(0);control(!playing)};
choose();
async function init(){
 const T=await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js');
 const canvas=$('vehicle'),renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(40,1,.01,120);
 const group=parent=>{const g=new T.Group();parent.add(g);return g};
 const root=group(scene),space=group(root),craft=group(root),rocket=group(root);
 const key=new T.DirectionalLight(0xffedce,3);key.position.set(-4,6,4);
 scene.add(key,new T.HemisphereLight(0xdceaff,0x554468,1.6));
 function mesh(parent,shape,color,x=0,y=0,z=0){
   const obj=new T.Mesh(shape,new T.MeshStandardMaterial({color,roughness:.63}));
   obj.position.set(x,y,z);parent.add(obj);return obj;
 }
 const box=(p,c,x,y,z,w,h,d)=>mesh(p,new T.BoxGeometry(w,h,d),c,x,y,z);
 const cyl=(p,c,x,y,z,a,b,h)=>mesh(p,new T.CylinderGeometry(a,b,h,24),c,x,y,z);
 const gold=0xd89132,white=0xe9ebee,black=0x252833;
 const stars=new T.BufferGeometry(),coords=[];
 for(let i=0;i<950;i++)coords.push(Math.random()*60-30,Math.random()*40-20,-10-Math.random()*24);
 stars.setAttribute('position',new T.Float32BufferAttribute(coords,3));
 scene.add(new T.Points(stars,new T.PointsMaterial({size:.045,color:0xd9e8ff})));
 const earth=mesh(space,new T.SphereGeometry(.59,48,36),0x4385da,-2,0);
 const moon=mesh(space,new T.SphereGeometry(.45,48,36),0xb9b7b3,2,0);
 const planets=['jupiter','saturn','uranus','neptune'].map((name,i)=>mesh(space,new T.SphereGeometry(.3-i*.025,36,24),0x8ba7ca,-1.05+i*.91,i%2?.36:-.34));
 const ring=mesh(planets[1],new T.RingGeometry(.34,.46,64),0xbba689);
 ring.rotation.x=1.22;ring.material.side=T.DoubleSide;
 function texture(obj,url){
   new T.TextureLoader().load(url,map=>{map.colorSpace=T.SRGBColorSpace;obj.material.map=map;obj.material.color.set(0xffffff);obj.material.needsUpdate=true;draw()});
 }
 texture(earth,'assets/planet-textures/earth.webp');
 texture(moon,'https://threejs.org/examples/textures/planets/moon_1024.jpg');
 let outerLoaded=false;
 const vehicles=[group(craft),group(craft),group(craft)];
 for(const [i,g] of vehicles.slice(0,2).entries()){
   box(g,gold,0,0,0,1,.65,1);
   cyl(g,black,0,-.43,0,.12,.25,.24);
   if(i){
     cyl(g,white,0,.6,0,.42,.63,.64);
     box(g,black,0,.7,.49,.55,.2,.1);
   }else{
     box(g,0x14346c,0,.34,0,.94,.04,.94);
     for(let n=-3;n<=3;n++)box(g,white,n*.13,.37,0,.009,.01,.95);
   }
   for(const a of [-1,1])for(const b of [-1,1]){
     const leg=cyl(g,white,a*.66,-.4,b*.66,.035,.035,1.08);
     leg.rotation.z=a*.43;leg.rotation.x=-b*.38;
     cyl(g,gold,a*.86,-.87,b*.86,.12,.14,.045);
   }
   cyl(g,white,.32,.91,-.25,.014,.014,1.2);
 }
 const probe=vehicles[2];
 cyl(probe,gold,0,-.17,0,.42,.42,.45);
 const dish=mesh(probe,new T.SphereGeometry(1.2,48,18,0,Math.PI*2,Math.PI-.92,.92),white,0,1.25);
 dish.material.side=T.DoubleSide;
 cyl(probe,black,0,.38,0,.04,.04,.76);
 box(probe,gold,0,.8,0,.14,.12,.14);
 box(probe,white,0,-.25,0,3.2,.04,.04);
 for(let i=0;i<3;i++)cyl(probe,black,-1.5+i*.2,-.25,0,.17,.17,.15).rotation.z=Math.PI/2;
 box(probe,0x998875,1.43,-.25,0,.33,.36,.35);
 probe.rotation.x=.82;probe.rotation.z=.32;
 cyl(rocket,white,0,0,0,.19,.19,1.7);
 cyl(rocket,black,0,.25,0,.195,.195,.14);
 cyl(rocket,white,0,1,0,.02,.19,.34);
 const boosters=[-1,1].map(s=>cyl(rocket,0xbac7dc,s*.28,-.23,0,.09,.115,1.28));
 const lower=cyl(rocket,0x6b7786,0,-1.15,0,.19,.2,.6);
 const plume=cyl(rocket,0xff983c,0,-1.78,0,.15,0,.68);
 plume.material.emissive.set(0xff5912);
 const carrier=cyl(root,0xb7843b,0,0,0,.09,.09,.14);
 const line=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0x8ccdf6,transparent:true,opacity:.55}));
 space.add(line);
 const routes=[
 [-2,.59,0],[-2,.59,0],[-1.78,1,0],[-1.23,.26,.083],
 [-1.04,.325,.083],[2.68,.18,0],[2,.68,0],[1.89,.55,0],[2,.45,0]
 ];
 const fly=[...routes.slice(0,3),[-1.48,.49,0],[-1.05,.11,.08],[-.14,-.08,.12],[.77,.07,0],[1.68,-.04,0],[2.52,.52,0]];
 let curve,zoom=1,visible=false,frame,last=0;
 function position(t){
   if(t<1)return new T.Vector3(-2,.59,0);
   if(t>=3&&t<=4&&mission!==2){
     const a=.326+2*Math.PI*(t-3),r=.813+(t-3)*.2;
     return new T.Vector3(-2+r*Math.cos(a),r*Math.sin(a),.26*Math.sin(a));
   }
   return curve.getPoint(t/8);
 }
 reset=()=>{
   zoom=1;root.rotation.set(0,0,0);craft.rotation.set(0,0,0);
   vehicles.forEach((v,i)=>v.visible=i===mission);
   moon.visible=mission!==2;planets.forEach(p=>p.visible=mission===2);
   if(mission===2&&!outerLoaded){
     outerLoaded=true;
     planets.forEach((p,i)=>texture(p,'assets/planet-textures/'+['jupiter','saturn','uranus','neptune'][i]+'.webp'));
   }
   const points=(mission===2?fly:routes).map(p=>new T.Vector3(...p));
   // Sample each leg independently so every milestone lands at its own point.
   curve=new T.CatmullRomCurve3(points,false,'catmullrom',.22);
   line.geometry.dispose();line.geometry=new T.BufferGeometry().setFromPoints(Array.from({length:321},(_,i)=>position(i/40)));
 };
 const smooth=t=>{const x=Math.min(1,Math.max(0,t));return x*x*(3-2*x)};
 draw=()=>{
   const t=progress*8;
   const close=smooth((t-1.7)/1.3),landing=mission===2?0:smooth((t-6)/2);
   const point=position(t);
   if(!inspect&&t<1)$('stageName').textContent='T−'+Math.ceil((1-t)*5)+' · Countdown';
   space.visible=!inspect;rocket.visible=!inspect&&t<3;craft.visible=!rocket.visible;
   rocket.scale.setScalar(.16);rocket.position.copy(point);rocket.position.y+=.24;
   rocket.rotation.z=-.85*smooth((t-1)/2);
   const split=smooth(t-2);
   boosters.forEach((o,i)=>{o.visible=mission!==1;o.position.x=(i?1:-1)*(.28+split*1.6);o.position.y=-.23-split*1.5});
   lower.position.y=-1.15-2*split;
   plume.visible=t>=1&&t<2;
   craft.scale.setScalar(inspect?1:mission===2?.1:.095-.05*landing);
   if(inspect)craft.position.set(0,0,0);
   else{craft.position.copy(point);craft.position.y+=.04*landing}
   carrier.visible=!inspect&&mission!==2&&t>=3&&t<7;
   carrier.position.copy(point);carrier.position.x+=.35*smooth(t-6);carrier.position.y-=.13;
   const focus=new T.Vector3(-2*(1-close)+2*landing,.86*(1-close)+.48*landing,0);
   if(inspect)focus.set(0,0,0);
   focus.applyEuler(root.rotation);
   const distance=inspect?4.8:1.36+close*6.9-landing*7.1;
   camera.position.copy(focus);camera.position.z+=distance/Math.min(1,camera.aspect)/zoom;
   camera.lookAt(focus);renderer.render(scene,camera);
 };
 function tick(now){
   const dt=Math.min(.08,(now-last)/1000);last=now;
   if(inspect)craft.rotation.y+=dt*.48;
   else{
     progress=Math.min(1,progress+dt/36);slider.value=Math.round(progress*1000);present();
     if(progress===1){control(false);draw();return}
   }
   draw();frame=requestAnimationFrame(tick);
 }
 sync=()=>{
   cancelAnimationFrame(frame);
   if(playing&&visible&&!document.hidden){last=performance.now();frame=requestAnimationFrame(tick)}
 };
 reset();draw();
 new ResizeObserver(([entry])=>{
   const {width,height}=entry.contentRect;if(!width||!height)return;
   renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();draw();
 }).observe($('sceneBox'));
 new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(canvas);
 document.addEventListener('visibilitychange',sync);
 canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId);
 canvas.onpointermove=e=>{
   if(!canvas.hasPointerCapture(e.pointerId))return;
   root.rotation.x+=e.movementY*.01;root.rotation.y+=e.movementX*.01;draw();
 };
 $('zoomLess').onclick=()=>{zoom=Math.max(.6,zoom/1.2);draw()};
 $('zoomMore').onclick=()=>{zoom=Math.min(3,zoom*1.2);draw()};
}
const lazy=new IntersectionObserver(([entry])=>{
 if(!entry.isIntersecting)return;
 lazy.disconnect();
 init().catch(()=>{
   $('sceneBox').hidden=true;
   for(const el of [play,$('zoomLess'),$('zoomMore')])el.style.display='none';
   $('sceneNote').textContent='3D unavailable. Use the numbered steps to explore the journey.';
 });
},{rootMargin:'350px'});
lazy.observe($('flight-studio'));
