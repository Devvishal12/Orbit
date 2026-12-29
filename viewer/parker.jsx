import {MouseCamera,steer} from './story-camera.jsx';
import React, {useEffect,useMemo,useRef,useState} from 'react';
import {createPortal,useFrame} from '@react-three/fiber';
import * as T from 'three';
import {bodies,day,heliocentricPosition,orbitSamples} from './ephemeris.mjs';
import {CloseupModel} from './closeup-model.jsx';
import data from './parker-vectors.json';
import archive from './story-vectors.json';

const AU=149597870.7, solarRadius=695700/AU;
const names=['Sun','Mercury','Venus','Earth','Mars','Jupiter','Saturn','Uranus','Neptune','Parker Solar Probe'];
const planets=names.slice(1,-1).map(id=>bodies.find(b=>b.id===id));
const colors=['#ffed72','#b06ad5','#dca037','#21bde4','#ce6738','#d99a71','#ffdc89','#73c9ce','#5097fc','#dbe5f1'];
const vec=([x,y,z])=>new T.Vector3(x,z,-y);
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>clamp(x)**2*(3-2*clamp(x));
const mix=T.MathUtils.lerp;
const date=d=>Date.parse(d)/day;
const format=new Intl.DateTimeFormat('en-US',{month:'short',day:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'UTC',hour12:false});
const chapters=[
 ['2024-12-24','2026-10-01',32,'A star up close','Parker dives through the corona, the Sun’s outer atmosphere. On December 24, 2024 it reached about 191 km/s, faster than any previous spacecraft. Watch the tight white loop inside Mercury’s orbit as the planets move around the Sun.','./assets/planet-textures/sun.webp','Solar texture · illustrative'],
 ['2024-10-01','2024-10-20',12,'Behind the shield','A carbon-composite shield faces the Sun. In its shadow, instruments measure particles and electric and magnetic fields. Two WISPR cameras look sideways past the shield, tracing sunlight scattered by electrons in the solar wind.'],
 ['2024-10-15','2024-12-13',19,'Seven passes by Venus','After launch in August 2018, Parker used Venus seven times to shed orbital energy. On November 6, 2024 the final assist took it about 380 km above Venus, setting up its record dive. Earlier night-side images revealed cooler highlands as dark patches.','https://www.nasa.gov/wp-content/uploads/2022/02/wispr_4thflyby_985-1.gif','Venus · WISPR, February 2021 · NASA/APL/NRL'],
 ['2024-12-13','2024-12-25',20,'Through the corona','On December 24, Parker came within about 6.2 million km of the visible surface. The probe sampled the plasma directly. Researchers use those measurements to study how the corona heats up and how the solar wind accelerates.','https://assets.science.nasa.gov/dynamicimage/assets/science/hpd/solar-physics/WISPR%20screencap.png?width=600','WISPR · December 2024 · NASA/APL/NRL'],
 ['2024-12-25','2025-01-02',16,'A signal from Parker','During closest approach Parker operated autonomously. On December 27 UTC, controllers received a beacon confirming that the spacecraft was safe. A detailed status report followed on January 1. The science data would travel back to Earth over the following weeks.']
];
// Hermite interpolation uses the velocity in km/s at both Horizons samples.
function position(t){
 const fine=archive.passes[2];
 const d=t>=fine.epoch&&t<=fine.epoch+1?fine:data;
 const u=(t-d.epoch)*86400/d.seconds,i=Math.max(0,Math.min(d.vectors.length-2,Math.floor(u))),f=clamp(u-i);
 const a=d.vectors[i],b=d.vectors[i+1];
 return vec([0,1,2].map(k=>mix(a[k],b[k],ease(f))+d.seconds*f*(1-f)*((1-f)*a[k+3]-f*b[k+3]))).divideScalar(AU);
}
function World({s,camera}){
 const nodes=useRef([]),trail=useRef(),halo=useRef();
 const orbits=useMemo(()=>planets.map(body=>orbitSamples(body,new Date('2024-12-24')).map(vec)),[]);
 const stars=useMemo(()=>Float32Array.from({length:18000},()=>Math.random()*180-90),[]);
 const glow=useMemo(()=>{
  const c=document.createElement('canvas');c.width=c.height=256;
  const ctx=c.getContext('2d'),g=ctx.createRadialGradient(128,128,0,128,128,128);
  ['#fff779','#ffe92077','#ffcc0018','#ffbf0000'].forEach((color,i)=>g.addColorStop([0,.25,.55,1][i],color));
  ctx.fillStyle=g;ctx.fillRect(0,0,256,256);return new T.CanvasTexture(c)
 },[]);
 useEffect(()=>()=>glow.dispose(),[glow]);
 const path=useMemo(()=>new Float32Array(721*3),[]);
 const rig=useMemo(()=>({anchor:new T.Vector3(),eye:new T.Vector3(),dist:1,roll:0,detail:0}),[]);
 useFrame(({size:{width:w,height:h}},dt)=>{
  const n=s.chapter;if(!n){rig.ready=false;return;}
  const [start,end,duration]=chapters[n-1];
  if(!s.paused)s.time=Math.min(duration,s.time+Math.min(dt,.15));
  const f=s.time/duration;
  // Slow down the clock around the record encounter.
  const t=n===4?(f<.5?mix(date(start),date('2024-12-24'),1-(1-2*f)**3):mix(date('2024-12-24'),date(end),2*f-1)):mix(date(start),date(end),f);
  const p=position(t),m=nodes.current;
  m[9].position.copy(p);
  planets.forEach((b,i)=>m[i+1].position.copy(vec(heliocentricPosition(b,t+2440587.5))));
  if(rig.t!==t || rig.clock!==s.clock){
   rig.clock=s.clock;
   for(let i=0;i<=720;i++)position(t-(720-i)/8).toArray(path,i*3);
   trail.current.geometry.attributes.position.needsUpdate=true;
   if(s.clock)s.clock.textContent=format.format(t*day)+' TDB';
   if(s.range)s.range.textContent=((p.length()-solarRadius)*AU/1e6).toFixed(2)+' million km above the Sun';
   rig.t=t;
  }
  const wide=Math.sin(Math.PI*f)**2;
  const follow=n===4?ease((f-.08)/.43):n===5||n===2?1:0;
  const d=[0,.84+6*wide,1.2,.93+1.04*wide,1.2*Math.pow(.017/1.2,follow),.017*Math.pow(36,ease(f))][n];
  const angle=.44+f*1.1;
  const direction=new T.Vector3(Math.sin(angle),n===1?1.7-1.38*wide:1.65,Math.cos(angle)).normalize();
  direction.lerp(p.clone().normalize().applyAxisAngle(new T.Vector3(0,1,0),n===5?.22*ease(f):n===2?.36:0),follow).normalize();
  const k=rig.ready?1-Math.exp(-Math.min(dt,.15)*4):1;
  rig.ready=true;
  const lock=ease((rig.detail-.8)*5)*ease((s.time-1)/1.8)*follow;
  rig.anchor.lerp(p.clone().multiplyScalar(follow),mix(k,1,lock));
  rig.eye.lerp(direction,mix(k,1,lock)).normalize();
  rig.dist*=Math.pow(d/rig.dist,k);
  rig.detail=mix(rig.detail,follow,k);
  rig.roll=mix(rig.roll,n===4?.36*follow:0,k);
  const dist=rig.dist*Math.max(1,1.2*h/w);
  camera.near=Math.min(.001,dist*.0005);camera.aspect=w/h;
  camera.setViewOffset(w,h,w<720?0:-w*.115,w<720?h*.16:0,w,h);
  camera.position.copy(rig.anchor).addScaledVector(rig.eye,dist);
  camera.lookAt(rig.anchor);camera.rotateZ(rig.roll);
  steer(s,camera,rig.anchor,[m[9]],dt);
  const range=camera.position.distanceTo(p);
  m[9].scale.setScalar(Math.min(range,dist*2)*mix(.006,.115,rig.detail));
  m[9].lookAt(0,0,0);m[9].rotateY(Math.PI);m[9].rotateZ(Math.PI/2);
  m[0].scale.setScalar(Math.max(solarRadius,camera.position.length()*.006));
  halo.current.scale.setScalar(m[0].scale.x*6);
  m.forEach((o,i)=>{
   if(i&&i<9)o.scale.setScalar(camera.position.distanceTo(o.position)*.003);
   const q=o.position.clone().project(camera),el=s.labels.get(i);
   if(!el)return;
   el.hidden=Math.abs(q.z)>1||Math.abs(q.x)>.95||Math.abs(q.y)>.82||(rig.detail>.4&&(i===9||!i));
   el.style.transform='translate('+((q.x+1)*w/2+7)+'px,'+((1-q.y)*h/2-6)+'px)';
  });
 });
 return <>
 <ambientLight intensity={1.4}/><directionalLight position={[2,4,5]} intensity={3}/>
 <points><bufferGeometry><bufferAttribute attach="attributes-position" args={[stars,3]}/></bufferGeometry><pointsMaterial color="#768598" size={1} sizeAttenuation={false}/></points>
 {orbits.map((points,i)=><lineLoop key={i}><bufferGeometry onUpdate={g=>g.setFromPoints(points)}/><lineBasicMaterial color={colors[i+1]} transparent opacity={.48}/></lineLoop>)}
 <line ref={trail} frustumCulled={false}><bufferGeometry><bufferAttribute attach="attributes-position" args={[path,3]}/></bufferGeometry><lineBasicMaterial color="#fff" transparent opacity={.57}/></line>
 {colors.slice(0,9).map((color,i)=><mesh key={i} ref={o=>nodes.current[i]=o}><sphereGeometry args={[1,48,32]}/><meshBasicMaterial color={color}/></mesh>)}
 <sprite ref={halo}><spriteMaterial map={glow} blending={T.AdditiveBlending} depthWrite={false}/></sprite>
 <group ref={o=>nodes.current[9]=o}><CloseupModel id={names[9]} type="spacecraft"/></group>
 </>
}
export function ParkerView({s}){
 const [scene,camera]=useMemo(()=>[new T.Scene(),new T.PerspectiveCamera(48,1,.000001,500)],[]);
 useFrame(({gl})=>gl.render(scene,camera),1);
 return createPortal(<World s={s} camera={camera}/>,scene)
}
export function ParkerPanel({s,close,classic}){
 const [n,set]=useState(0),[paused,pause]=useState(false),article=useRef();
 function go(i){
  if(i<0||i>5)return;
  s.chapter=i;s.time=0;s.paused=false;pause(false);set(i);
  article.current?.scrollTo(0,0)
 }
 const [,,,title,copy,photo,caption]=chapters[n-1]||[];
 return <div className="flight-story parker-film">
 <style>{css}</style>
 <header><span>ORBIT　 /　 Parker Solar Probe Perihelion</span><button onClick={close}>Close　×</button></header>
 {!n?<button className="parker-start" onClick={()=>go(1)} onWheel={e=>{if(e.deltaY>0)go(1)}}>Parker Solar Probe’s Closest Pass by the Sun<small>Scroll or tap to continue ↓</small></button>:<>
 <MouseCamera state={s} names={['Parker']}/>
 {names.map((name,i)=><span key={i} className="ps-label" ref={el=>s.labels.set(i,el)}>{name}</span>)}
 <aside>
 <nav>{chapters.map((c,i)=><button key={i} title={c[3]} aria-current={i+1===n} onClick={()=>go(i+1)}>{i+1}</button>)}</nav>
 <article ref={article} onWheel={e=>{
 const el=e.currentTarget,now=performance.now();
 if(now-(s.last||0)<850||Math.abs(e.deltaY)<8)return;
 if(e.deltaY>0&&el.scrollTop+el.clientHeight>=el.scrollHeight-1||e.deltaY<0&&el.scrollTop<=0){
 s.last=now;go(n+Math.sign(e.deltaY))}
 }}>
 <small>{n} of 5　 /　 {title}</small>
 <p>{copy}</p>
 <button onClick={()=>go(n)}>↻ Replay animation</button>
 <button onClick={()=>{s.paused=!paused;pause(!paused)}}>{paused?'Play':'Pause'}</button>
 {photo&&<figure key={photo}><img src={photo} onError={e=>e.target.parentElement.hidden=true}/><figcaption>{caption}</figcaption></figure>}
 <p ref={el=>s.range=el}/>
 <small>JPL Horizons · Distances from the photosphere. Model sizes exaggerated for visibility.</small>
 </article>
 <div className="ps-controls"><button onClick={()=>go(n-1)}>← Back</button><button onClick={classic}>Full flight</button><button onClick={()=>go(n===5?0:n+1)}>{n===5?'Restart':'Next →'}</button></div>
 </aside>
 <time ref={el=>s.clock=el}/>
 </>}
 </div>
}
const css=`
body:has(.parker-film){overflow:hidden}
body:has(.parker-film) .orbit-bar{display:none!important}
#solar-flight-viewer:has(.parker-film){position:fixed!important;inset:0!important;width:100vw!important;height:100dvh!important;max-height:none!important;z-index:2147483600!important;background:#030509}
#solar-flight-viewer .parker-film{position:absolute;inset:0;z-index:15;color:#e4e9f0;font:14px/1.5 system-ui;overflow:hidden}
#solar-flight-viewer .fly-hud-root:has(.parker-film)>:not(.parker-film,.fly-canvas){display:none!important}
#solar-flight-viewer .parker-film button{background:transparent!important;color:white!important;border:none!important;box-shadow:none!important;font:12px system-ui;cursor:pointer;padding:8px}
.parker-film header,.parker-film .ps-controls,.parker-film nav{display:flex;justify-content:space-between;align-items:center}
.parker-film header{position:absolute;inset:2% 3% auto;z-index:8;font-size:12px}
#solar-flight-viewer .parker-film .parker-start{position:absolute;inset:0;background:black!important;width:100%;height:100%;font:300 clamp(26px,3.6vw,64px)/1.2 system-ui;padding:10%;border-radius:0}
.parker-start small,.parker-film time{position:absolute;bottom:4%;left:0;width:100%;text-align:center;color:#bec5d0;font:12px system-ui;pointer-events:none}
.ps-label{position:absolute;top:0;left:0;font:10px system-ui;letter-spacing:.17em;text-transform:uppercase;pointer-events:none;text-shadow:0 0 4px black}
.parker-film aside{position:absolute;left:3%;top:15%;width:clamp(260px,29%,435px);height:72%;background:linear-gradient(90deg,#000e,#000b 84%,transparent);display:flex;flex-direction:column;padding:1%}
.parker-film article{overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:14px 8px;min-height:0}
.parker-film figure{margin:14px 0}
.parker-film img{width:100%;max-height:23vh;object-fit:cover}
.parker-film small,.parker-film figcaption{color:#adbac8;font:12px/1.45 system-ui}
.parker-film nav,.parker-film .ps-controls{border-block:1px solid #ffffff25}
#solar-flight-viewer .parker-film button:is([aria-current=true],:hover){color:#ffd27a!important;background:#ffffff15!important}
@media(max-width:719px){
.parker-film aside{inset:auto 0 0;width:auto;height:38%;background:#030508ee}
.parker-film time{bottom:40%}
.parker-film .mouse-camera{top:8%}
.parker-film header span{max-width:65%}
}
`;
