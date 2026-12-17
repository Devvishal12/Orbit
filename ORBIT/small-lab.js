const ui=Object.fromEntries([...document.querySelectorAll('#field [id]')].map(n=>[n.id,n]));
const fmt=t=>new Date(t).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})+' IST';
const number=n=>Math.round(n).toLocaleString('en-IN');
const reduce=matchMedia('(prefers-reduced-motion:reduce)');
const options=(el,rows)=>rows.forEach(([label],i)=>el.add(new Option(label,i)));
function element(tag,text,parent){
 const node=document.createElement(tag);
 node.textContent=text;parent.append(node);return node;
}
const bodies=[['Bennu',484],['Ryugu',896],['Psyche',222000],['Vesta',523000],['Halley · length',15000],['67P',4000]];
const refs=[['Person',1.7],['100 m tower',100],['City · 20 km',20000],['Earth',12742000]];
options(ui.scaleBody,bodies);options(ui.reference,refs);
function compare(){
 const a=bodies[ui.scaleBody.value][1],b=refs[ui.reference.value][1];
 document.querySelectorAll('#field .bars div').forEach((bar,i)=>bar.style.width=100*(i?b:a)/Math.max(a,b)+'%');
 ui.scaleResult.textContent='Orange · '+number(a)+' m / Blue · '+b.toLocaleString('en-IN')+' m. Ratio '+(a/b).toPrecision(4)+' ×';
}
ui.scaleBody.onchange=ui.reference.onchange=compare;compare();
function impact(){
 const d=+ui.diam.value,v=+ui.speed.value,a=+ui.angle.value;
 const mass=3000*Math.PI*d**3/6;
 ui.impact.textContent=d+' m · '+v+' km/s · '+a+'° → '+(mass*(v*1000)**2/2/4.184e15).toPrecision(4)+' megatons TNT equivalent. Vertical speed '+(v*Math.sin(a*Math.PI/180)).toFixed(2)+' km/s.';
}
ui.diam.oninput=ui.speed.oninput=ui.angle.oninput=impact;impact();
const scenes=[
 '01 · An asteroid roughly 10 km wide approached a shallow sea over today’s Yucatán Peninsula.',
 '02 · The collision vaporized rock and seawater. A crater roughly 180 km across formed beneath today’s sediments.',
 '03 · Ejected debris returned through the atmosphere. Dust and sulfate aerosols scattered sunlight and cooled the surface.',
 '04 · Reduced photosynthesis disrupted food webs. About three quarters of species disappeared, including non-avian dinosaurs.'
];
let timer;
function scene(){
 const i=+ui.epoch.value;
 ui.storyText.textContent=scenes[i];
 ui.skyRock.style.transform=i?'translate('+ui.eventScene.clientWidth*.3+'px,126px)':'none';
 ui.skyRock.style.opacity=i>1?0:1;
 ui.flash.style.transform='scale('+[0,2,7,8][i]+')';
 ui.flash.style.opacity=[0,1,.45,0][i];
 ui.eventScene.style.backgroundColor=i>=2?'#171622':'transparent';
 ui.eventScene.style.backgroundBlendMode=i>=2?'multiply':'normal';
}
function stop(){clearTimeout(timer);timer=null;ui.storyPlay.textContent='Play story'}
ui.epoch.oninput=()=>{stop();scene()};scene();
ui.storyPlay.onclick=()=>{
 if(timer)return stop();
 ui.epoch.value=0;scene();ui.storyPlay.textContent='Pause';
 function next(){ui.epoch.stepUp();scene();if(+ui.epoch.value===3)stop();else timer=setTimeout(next,4500)}
 timer=setTimeout(next,4500);
};
let dartAnimation;
function dart(){
 const delta=+ui.deflect.value,p=715-delta;
 ui.dart.textContent='Orange · original. Blue · '+Math.floor(p/60)+' h '+p%60+' min. After one original orbit the blue moon leads by '+(360*delta/p).toFixed(1)+'°.';
 dartAnimation?.cancel();ui.dartPlay.textContent='Play comparison';
 ui.satellite.style.setProperty('--lead',360*delta/p+'deg');
}
ui.deflect.oninput=dart;dart();
ui.dartPlay.onclick=()=>{
 dartAnimation?.cancel();
 ui.satellite.style.setProperty('--lead','0deg');
 dartAnimation=ui.satellite.animate([{transform:'rotate(0deg)'},{transform:'rotate(360deg)'}],12000);
 const current=dartAnimation;
 function step(){
   if(current!==dartAnimation||current.playState==='idle')return;
   ui.satellite.style.setProperty('--lead',360*ui.deflect.value/(715-ui.deflect.value)*Math.min(1,current.currentTime/12000)+'deg');
   if(current.playState==='running')requestAnimationFrame(step);
 }
 step();
};
const showers=[
 ['Quadrantids','3–4 Jan · north-east','Short peak near dawn. Northern India generally has a higher radiant.'],
 ['Lyrids','21–23 Apr · east','Watch after midnight as Vega rises. Dust comes from comet Thatcher.'],
 ['Eta Aquariids','5–6 May · east','Look before dawn, particularly from southern India. Fast streaks trace debris from Halley.'],
 ['Perseids','12–13 Aug · north-east','Best before dawn. Monsoon clouds can limit views. Parent comet Swift–Tuttle.'],
 ['Orionids','21–22 Oct · east','After midnight, look away from Orion for longer trails left by Halley debris.'],
 ['Leonids','17–18 Nov · east','Watch before dawn as Leo rises. Comet Tempel–Tuttle supplies the dust.'],
 ['Geminids','13–14 Dec · north-east','Start late evening and continue past midnight. Unusually, the parent is asteroid Phaethon.']
];
options(ui.shower,showers);
ui.shower.onchange=()=>{const [,date,note]=showers[ui.shower.value];ui.peak.textContent=date;ui.skyNote.textContent=note};
ui.shower.onchange();
ui.halleyPath.onclick=()=>{
 const select=document.getElementById('visitor');
 select.value='halley';select.dispatchEvent(new Event('change'));location.hash='trail';
};
function countdown(){
 const mins=Math.max(0,Math.floor((Date.parse('2061-01-01T00:00:00+05:30')-Date.now())/60000));
 ui.countdown.textContent=number(mins/1440|0)+' days · '+Math.floor(mins/60)%24+' h · '+mins%60+' min';
}
countdown();setInterval(countdown,60000);

let passes=[],flyby=null;
function list(){
 ui.passes.replaceChildren();
 const now=Date.now();
 const upcoming=passes.filter(p=>p.time>now&&p.time<=now+ui.days.value*86400000);
 if(!upcoming.length)ui.passes.textContent='No predicted passes in this window.';
 for(const p of upcoming){
   const btn=element('button',p.des+' · '+fmt(p.time)+' · '+(p.km/384400).toFixed(2)+' LD · '+p.speed.toFixed(2)+' km/s ↗',ui.passes);
   btn.onclick=()=>{flyby=p;choose(4);location.hash='studio';ui.studio.scrollIntoView()};
 }
}
ui.days.onchange=list;
async function tracker(){
 const response=await fetch('/api/encounters');
 if(!response.ok)throw Error();
 const data=await response.json();
 ui.checked.textContent='JPL predictions retrieved '+fmt(data.checked)+' · updated every 15 minutes';
 if(data.passes){passes=data.passes;list()}else ui.passes.textContent='Approach feed unavailable';
 ui.risks.replaceChildren();
 if(!data.risk?.length)ui.risks.textContent=data.risk?'No matching objects.':'Sentry unavailable.';
 for(const r of data.risk||[]){
   const link=element('a',r.des+' · '+r.range+' · '+(r.ip*100).toPrecision(3)+'% · Palermo '+r.ps_cum,ui.risks);
   link.href='https://cneos.jpl.nasa.gov/sentry/details.html#?des='+encodeURIComponent(r.des);
 }
}
async function news(){
 const data=await (await fetch('/api/sun-news?topic=rocks')).json();
 if(!data.articles?.length)throw Error();
 ui.newsTime.textContent='Checked '+fmt(data.checked);
 ui.headlines.replaceChildren();
 for(const story of data.articles.slice(0,6)){
   const article=element('article','',ui.headlines);
   element('small',fmt(story.published),article);
   element('h3',story.title,article);
   element('p',story.summary,article);
   element('a','Read at ScienceDaily ↗',article).href=story.link;
 }
}
function update(){
 if(document.hidden)return;
 tracker().catch(()=>ui.checked.textContent='JPL update unavailable. Check timestamps or open the official tables.');
 news().catch(()=>ui.newsTime.textContent='News update delayed. Retrying automatically.');
}
update();setInterval(update,900000);

const views=[
 ['A battered surface','Rotate this irregular, cratered model to see shadows along crater rims. Its shape is procedural. The object profiles above contain the actual dimensions.','Surface relief'],
 ['Inside a small body','A possible mixture of fractured rock, metal-rich inclusions and buried water ice. Pale blue represents ice and amber represents metal. This is an illustrative section. Many rubble piles have large voids and no distinct core.','Section opening'],
 ['Two tails, one comet','As ice sublimates, it releases dust and gas. Solar wind pushes the blue ion tail away from the Sun. Larger dust grains form a broader curved trail. Move closer to the Sun on the left to increase activity.','Distance from Sun'],
 ['Between Mars and Jupiter','The main belt lies roughly 2.1–3.3 AU from the Sun. The two guide rings mark Mars and Jupiter. Inner objects orbit faster. This accelerated sample exaggerates particle sizes and density.','Viewing tilt'],
 ['Past Earth','Select a JPL encounter below or explore this example. The simulation uses a straight tangent at closest approach. The direction is illustrative, Earth is enlarged and each pass is scaled independently.','Time from closest approach']
];
let mode=0,redraw=()=>{},running=!reduce.matches;
function measure(){
 const f=ui.adjust.value/100,p=flyby||{km:384400,speed:15};
 const hours=(f-.5)*24;
 ui.measurement.textContent=[
 Math.round(f*100)+'% relief · simulated',
 Math.round(20+f*140)+'° wedge removed',
 (0.5+f*4.5).toFixed(2)+' AU · simplified heating model',
 '2,400 bodies · '+Math.round(10+f*75)+'°',
 (p.des||'Example')+' · '+hours.toFixed(1)+' h · '+number(Math.hypot(p.km,hours*3600*p.speed))+' km from center · '+p.speed.toFixed(2)+' km/s'
 ][mode];
}
function choose(i){
 mode=i;
 [...ui.modes.children].forEach((btn,j)=>btn.setAttribute('aria-pressed',j===i));
 const [title,description,label]=views[i];
 ui.modeTitle.textContent=title;
 ui.modeLabel.textContent='0'+(i+1)+' / MODEL';
 ui.description.textContent=description+(i===4&&flyby?' '+flyby.des+' · closest '+fmt(flyby.time)+' · '+number(flyby.km)+' km.':'');
 ui.adjustLabel.textContent=label;
 ui.adjust.value=[70,50,12,58,50][i];measure();redraw(true);
}
[...ui.modes.children].forEach((btn,i)=>btn.onclick=()=>choose(i));
ui.adjust.oninput=()=>{measure();redraw(false)};
choose(0);
async function studio(){
 const T=await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js');
 const renderer=new T.WebGLRenderer({canvas:ui.rocks,alpha:true,antialias:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.05,100);
 const root=new T.Group(),model=new T.Group();
 scene.add(root);root.add(model);
 const sun=new T.DirectionalLight(0xffe0b8,3.1);sun.position.set(-4,3,3);
 scene.add(sun,new T.HemisphereLight(0xe0efff,0x675348,1.25));
 function mesh(geometry,color,parent=model){
   const obj=new T.Mesh(geometry,new T.MeshStandardMaterial({color,side:T.DoubleSide}));
   parent.add(obj);return obj;
 }
 function sphere(r,color,parent){return mesh(new T.SphereGeometry(r,40,30),color,parent)}
 let seed=909;
 const random=()=>((seed=seed*16807%2147483647)/2147483647);
 const pits=Array.from({length:42},()=>[new T.Vector3(random()-.5,random()-.5,random()-.5).normalize(),.05+random()*.17]);
 function rock(){
   const body=mesh(new T.IcosahedronGeometry(1,40),0x998e84);
   const pos=body.geometry.attributes.position,v=new T.Vector3();
   for(let i=0;i<pos.count;i++){
     v.fromBufferAttribute(pos,i);
     let depth=.09*Math.sin(v.x*5+v.z)*Math.cos(v.y*6)+.023*Math.sin(v.x*31)*Math.sin(v.z*40);
     for(const [center,r] of pits){
       const d=v.distanceTo(center)/r;
       if(d<1.2)depth+=r*(.14*Math.exp(-100*(d-.94)**2)-.43*Math.max(0,1-d*d));
     }
     v.multiplyScalar(1+depth);pos.setXYZ(i,v.x*1.12,v.y*.85,v.z);
   }
   body.geometry.computeVertexNormals();
   return body;
 }
 let apply=()=>{},advance=()=>{},zoom=1,frame,visible=false,last=0;
 function build(){
   model.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()});
   model.clear();model.rotation.set(0,0,0);root.rotation.set(0,0,0);zoom=1;seed=33;
   advance=()=>{};
   if(mode===0){
     const body=rock();
     const attr=body.geometry.attributes.position,base=attr.array.slice(),v=new T.Vector3();
     apply=f=>{
       for(let i=0;i<attr.count;i++){
         v.fromArray(base,i*3);const k=f+(1-f)/v.length();
         attr.setXYZ(i,v.x*k,v.y*k,v.z*k);
       }
       attr.needsUpdate=true;body.geometry.computeVertexNormals();
     };
     advance=dt=>model.rotation.y+=dt*.28;
   }else if(mode===1){
     const shell=sphere(1,0x958173);
     const sides=[1,-1].map(sign=>{
       const wall=mesh(new T.CircleGeometry(1,64,-Math.PI/2,Math.PI),0x56473e);
       for(let i=0;i<58;i++){
         const a=(random()-.5)*Math.PI,r=Math.sqrt(random())*.89;
         sphere(.024+.065*random(),[0x92cfe8,0xc58a48,0x86776e,0x302c2d][i%4],wall).position.set(Math.cos(a)*r,Math.sin(a)*r,0);
       }
       return wall;
     });
     apply=f=>{
       const half=(10+70*f)*Math.PI/180;
       shell.geometry.dispose();
       shell.geometry=new T.SphereGeometry(1,48,36,Math.PI/2+half,Math.PI*2-2*half);
       sides.forEach((s,i)=>s.rotation.y=-Math.PI/2+(i?half:-half));
     };
     let angle=0;
     advance=dt=>{angle+=dt/2.2;model.rotation.y=.35*Math.sin(angle)};
   }else if(mode===2){
     const head=rock();head.scale.setScalar(.21);head.position.x=-.86;
     const tails=[0x68ceff,0xffce96].map((color,i)=>{
       const geo=new T.BufferGeometry();
       geo.setAttribute('position',new T.BufferAttribute(new Float32Array(3600),3));
       const cloud=new T.Points(geo,new T.PointsMaterial({color,size:.022,transparent:true,opacity:.55,depthWrite:false,blending:T.AdditiveBlending}));
       cloud.frustumCulled=false;model.add(cloud);return cloud;
     });
     let phase=0,strength;
     advance=dt=>{
       phase+=dt*.29;head.rotation.y+=dt;
       tails.forEach((tail,j)=>{
         const pos=tail.geometry.attributes.position;
         for(let i=0;i<pos.count;i++){
           const u=(i/pos.count+phase*(1-j*.44))%1,w=(.09+u*(j?.32:.1))*strength;
           pos.setXYZ(i,-.86+u*strength*(j?1.8:2.1),Math.sin(i*43)*w-j*u*u*.54*strength,Math.cos(i*17)*w);
         }
         pos.needsUpdate=true;
       });
     };
     apply=f=>{strength=1-.89*f;advance(0)};
   }else if(mode===3){
     sphere(.086,0xffbb48).material.emissive.set(0xff8c25);
     for(const [au,color] of [[1.52,0xe88f61],[5.2,0xd5c393]]){
       mesh(new T.RingGeometry(au*.24,au*.24+.006,128),color);
       sphere(.045,color).position.x=au*.24;
     }
     const particles=Array.from({length:2400},()=>[2.1+random()*1.2,random()*6.28,(random()-.5)*.14]);
     const geo=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(7200),3);
     geo.setAttribute('position',pos);
     model.add(new T.Points(geo,new T.PointsMaterial({size:.013,color:0xffdfb0})));
     advance=dt=>{
       particles.forEach((p,i)=>{
         p[1]+=dt*1.8/p[0]**1.5;pos.setXYZ(i,.24*p[0]*Math.cos(p[1]),.24*p[0]*Math.sin(p[1]),p[2]);
       });pos.needsUpdate=true;
     };
     apply=f=>{model.rotation.x=(10+75*f)*Math.PI/180;advance(0)};
   }else{
     const earth=sphere(.26,0x3984d4);earth.position.y=-.26;
     const map=new T.TextureLoader().load('assets/planet-textures/earth.webp',texture=>{
       if(!earth.parent){texture.dispose();return}
       texture.colorSpace=T.SRGBColorSpace;earth.material.color.set(0xffffff);
       earth.material.map=texture;earth.material.needsUpdate=true;schedule();
     });
     const visitor=rock();visitor.scale.setScalar(.065);
     const p=flyby||{km:384400,speed:15},scale=Math.min(1.15/(43200*p.speed),.95/p.km);
     const y=-.26+Math.max(.42,p.km*scale);
     mesh(new T.BoxGeometry(86400*p.speed*scale,.006,.006),0xffc07a).position.y=y;
     let progress=0;
     apply=f=>{
       progress=f;
       visitor.position.set((f-.5)*86400*p.speed*scale,y,0);
     };
     advance=dt=>{
       apply((progress+dt/12)%1);
       const percent=Math.round(progress*100);
       if(percent!==+ui.adjust.value){ui.adjust.value=percent;measure()}
     };
   }
 }
 function render(){
   camera.position.z=3.65/Math.min(1,camera.aspect)/zoom;renderer.render(scene,camera);
 }
 function tick(now){
   advance(Math.min(.06,(now-last)/1000));last=now;render();
   frame=requestAnimationFrame(tick);
 }
 function schedule(){
   cancelAnimationFrame(frame);
   ui.spin.textContent=running?'Pause':'Play';
   if(visible&&!document.hidden){render();if(running){last=performance.now();frame=requestAnimationFrame(tick)}}
 }
 redraw=reset=>{
   if(reset)build();
   else if(mode===4)running=false;
   apply(ui.adjust.value/100);schedule();
 };
 ui.spin.onclick=()=>{running=!running;schedule()};
 ui.resetView.onclick=()=>choose(mode);
 ui.plus.onclick=()=>{zoom=Math.min(2.8,zoom*1.18);render()};
 ui.minus.onclick=()=>{zoom=Math.max(.55,zoom/1.18);render()};
 ui.rocks.onpointerdown=e=>ui.rocks.setPointerCapture(e.pointerId);
 ui.rocks.onpointermove=e=>{
   if(!ui.rocks.hasPointerCapture(e.pointerId))return;
   root.rotation.y+=e.movementX*.012;root.rotation.x+=e.movementY*.012;if(!running)render();
 };
 new ResizeObserver(([entry])=>{
   const {width,height}=entry.contentRect;if(!width||!height)return;
   camera.aspect=width/height;camera.updateProjectionMatrix();renderer.setSize(width,height,false);schedule();
 }).observe(ui.viewport);
 new IntersectionObserver(([e])=>{visible=e.isIntersecting;schedule()}).observe(ui.viewport);
 document.addEventListener('visibilitychange',schedule);
 redraw(true);
}
const loader=new IntersectionObserver(([entry])=>{
 if(!entry.isIntersecting)return;
 loader.disconnect();
 studio().catch(()=>{
   ui.viewport.hidden=true;
   ui.spin.parentElement.hidden=true;
   ui.spin.parentElement.style.display='none';
   ui.hint.textContent='3D unavailable. Check WebGL and the connection. The field notes remain available.'});
},{rootMargin:'400px'});
loader.observe(ui.studio);
