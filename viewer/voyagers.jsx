import {MouseCamera,steer} from './story-camera.jsx';
import React, {useEffect,useMemo,useRef,useState} from 'react';
import {createPortal,useFrame} from '@react-three/fiber';
import * as T from 'three';
import {bodies,day,heliocentricPosition,orbitSamples} from './ephemeris.mjs';
import data from './deep-data.json';

const ships = ['Voyager 1','Voyager 2'];
const worlds = ['Sun','Jupiter','Saturn','Uranus','Neptune'].map(name=>bodies.find(body=>body.id===name));
const routes = ships.map(name=>data.routes[name]);
const firstDay = routes[1][0][0];
const duration = 64;
const calendar = new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeZone:'UTC'});
const toScene = ([x,y,z])=>new T.Vector3(x,z,-y);
const events = [
 ['1977-08-20','Two launches','Voyager 2 launched on 20 August. Voyager 1 followed on 5 September and took a faster route to Jupiter. A rare alignment let the spacecraft use gravity assists to travel between the outer planets.'],
 ['1979-03-05','Jupiter','Voyager 1 arrived in March and Voyager 2 in July. Their images revealed active volcanoes on Io, and Jupiter bent both spacecraft paths toward Saturn.'],
 ['1980-11-12','Saturn and Titan','Voyager 1’s Titan encounter sent it out of the plane of the planets. Voyager 2 passed Saturn in August 1981 and continued toward Uranus.'],
 ['1986-01-24','Uranus','Voyager 2 imaged Miranda’s cliffs and measured Uranus’s unusually tilted magnetic field. Its gravity assist set up the Neptune encounter.'],
 ['1989-08-25','Neptune','Voyager 2 flew past Neptune and observed active plumes on Triton. Neptune redirected it south of the planetary plane.'],
 ['2012-08-25','Voyager 1 crosses the heliopause','Voyager 1 entered interstellar space north of the planetary plane. The heliopause marks the outer boundary of the solar wind.'],
 ['2018-11-05','Both Voyagers in interstellar space','Voyager 2 crossed the heliopause on a different heading. The paths now show how far the twin spacecraft have separated.'],
].map(([date,title,copy])=>({epoch:Date.parse(date)/day,title,copy}));

export function startVoyagers(){
 const end=Math.min(Date.now()/day,...routes.map(rows=>rows.at(-1)[0]));
 return {story:true,voyagers:true,a:'Earth',opening:true,elapsed:0,zoom:1,end,labels:new Map()};
}
function dateAt(state){
 const neptune=events[4].epoch;
 return state.elapsed<=24
  ? T.MathUtils.lerp(firstDay,neptune,state.elapsed/24)
  : T.MathUtils.lerp(neptune,state.end,(state.elapsed-24)/(duration-24));
}

function GrandTour({state,camera}){
 const markers=useRef([]),trails=useRef([]);
 const projected=useMemo(()=>new T.Vector3(),[]);
 const target=useMemo(()=>new T.Vector3(),[]);
 const paths=useMemo(()=>routes.map(rows=>rows.map(row=>toScene(row.slice(1)))),[]);
 const orbits=useMemo(()=>worlds.slice(1).map(body=>orbitSamples(body,new Date(firstDay*day)).map(toScene)),[]);
 const stars=useMemo(()=>Float32Array.from({length:2700},(_,i)=>Math.sin(i*i+125.2*i)*630),[]);
 useFrame(({size:{width,height}},dt)=>{
  if(!state.opening)state.elapsed=Math.min(duration,state.elapsed+Math.min(.15,dt));
  const epoch=dateAt(state);
  const out=T.MathUtils.smootherstep(state.elapsed,12,57);
  const aspect=width/height;
  const radius=T.MathUtils.lerp(58,235,out)/Math.min(1,aspect)/state.zoom;
  camera.aspect=width/height;
  camera.position.set(radius*.25*out,radius*(1-.65*out),radius*(.22+.70*out));
  camera.lookAt(target);
  camera.setViewOffset(width,height,width<700?0:-width*.115,width<700?height*.09:0,width,height);
  camera.updateMatrixWorld();
  const jd=epoch+2440587.5;
  const mark=(index,name,visible=true)=>{
   const point=markers.current[index];
   point.visible=visible;
   point.scale.setScalar(radius*(index===0?.013:.006));
   projected.copy(point.position).project(camera);
   const label=state.labels.get(name);
   if(label){
    label.hidden=!visible||projected.z>1||Math.abs(projected.x)>.94||Math.abs(projected.y)>.89;
    if(!label.hidden)label.style.transform=`translate(${(projected.x+1)*width/2+8}px,${(1-projected.y)*height/2-6}px)`;
   }
  };
  worlds.forEach((body,index)=>{
   const [x,y,z]=heliocentricPosition(body,jd);
   markers.current[index].position.set(x,z,-y);

  });
  routes.forEach((rows,index)=>{
   const offset=(epoch-rows[0][0])/20;
   const sample=T.MathUtils.clamp(offset,0,rows.length-1);
   const low=Math.floor(sample);
   const point=markers.current[worlds.length+index];
   point.position.copy(paths[index][low]).lerp(paths[index][Math.min(low+1,rows.length-1)],sample-low);
   trails.current[index].geometry.setDrawRange(0,offset<0?0:low+1);
   point.visible=offset>=0;
  });
  steer(state,camera,target,markers.current.slice(worlds.length),dt);
  worlds.forEach((body,index)=>mark(index,body.id));
  ships.forEach((name,index)=>mark(worlds.length+index,name,epoch>=routes[index][0][0]));
 },-1);
 return <>
  <points><bufferGeometry><bufferAttribute attach="attributes-position" args={[stars,3]}/></bufferGeometry><pointsMaterial size={1.2} sizeAttenuation={false} color="#697384"/></points>
  {orbits.map((points,i)=><lineLoop key={worlds[i+1].id}><bufferGeometry onUpdate={geometry=>geometry.setFromPoints(points)}/><lineBasicMaterial color={worlds[i+1].color} transparent opacity={.42}/></lineLoop>)}
  {paths.map((points,i)=><line key={ships[i]} ref={node=>{trails.current[i]=node}}><bufferGeometry onUpdate={geometry=>geometry.setFromPoints(points)}/><lineBasicMaterial color={i?'#88bad7':'#efbc80'} transparent opacity={.63}/></line>)}
  {[...worlds.map(body=>body.color),'#efbc80','#88bad7'].map((color,index)=>
   <mesh key={index} ref={node=>{markers.current[index]=node}}><sphereGeometry args={[1,12,8]}/><meshBasicMaterial color={color}/></mesh>)}
 </>;
}
export function VoyagersView({s}){
 const [scene,camera]=useMemo(()=>{
  const scene=new T.Scene();
  scene.background=new T.Color('#030509');
  return [scene,new T.PerspectiveCamera(52,1,.05,1600)];
 },[]);
 useFrame(({gl})=>gl.render(scene,camera),1);
 return createPortal(<GrandTour state={s} camera={camera}/>,scene);
}
export function VoyagersPanel({s,close}){
 const [opening,setOpening]=useState(true);
 const [,tick]=useState(0);
 const root=useRef(null);
 function begin(){s.opening=false;setOpening(false)}
 useEffect(()=>{
  function wheel(event){
   if(!s.opening||event.deltaY<=0)return;
   event.preventDefault();
   begin();
  }
  const element=root.current;
  element.addEventListener('wheel',wheel,{passive:false});
  let drawn=-1;
  const timer=setInterval(()=>{
   if(s.opening||drawn===s.elapsed)return;
   drawn=s.elapsed;
   tick(n=>n+1);
  },160);
  return ()=>{clearInterval(timer);element.removeEventListener('wheel',wheel)};
 },[s]);
 const epoch=dateAt(s);
 const event=events.findLast(event=>event.epoch<=epoch)||events[0];
 return <div className="flight-story grand-tour" ref={root}>
  <style>{css}</style>{!opening&&<MouseCamera state={s} names={ships}/>}
  {!opening&&[...worlds.map(body=>body.id),...ships].map(name=><span key={name} className="grand-label" ref={node=>{if(node)s.labels.set(name,node);else s.labels.delete(name)}}>{name}</span>)}
  <header><span>{opening?'':'ORBIT / Voyagers'}</span><button onClick={close}>Close ×</button></header>
  {opening?<button className="grand-intro" onClick={begin}><span>Voyagers</span><small>The Grand Tour · 1977–present</small><em>Scroll or tap to begin ↓</em></button>:<>
   <article><small>THE GRAND TOUR</small><h2>{event.title}</h2><p>{event.copy}</p>
    <button onClick={()=>{s.elapsed=0;s.zoom=1;tick(n=>n+1)}}>↻ Replay simulation</button>
    <details><summary>Data and scale</summary><p>Both trajectories use interpolated 20-day JPL Horizons samples. The 3D playback begins at the first available Voyager 2 sample. Planet positions use Astronomy Engine. Orbit guides, marker sizes and playback speed are illustrative.</p><a href="https://science.nasa.gov/mission/voyager/">NASA Voyager mission ↗</a> · <a href="https://ssd.jpl.nasa.gov/horizons/">JPL Horizons ↗</a></details>
   </article>
   <time>{calendar.format(epoch*day)}</time>
   <div className="grand-zoom"><button aria-label="Zoom in" onClick={()=>s.zoom=Math.min(2,s.zoom*1.2)}>+</button><button aria-label="Zoom out" onClick={()=>s.zoom=Math.max(.65,s.zoom/1.2)}>−</button></div>
  </>}
 </div>;
}
const css=`
body:has(.grand-tour){overflow:hidden}
body:has(.grand-tour) .orbit-bar{display:none!important}
#solar-flight-viewer:has(.grand-tour){position:fixed!important;inset:0!important;width:100vw!important;height:100dvh!important;max-height:none!important;z-index:2147483600!important;background:#030509}
#solar-flight-viewer .grand-tour{position:absolute;inset:0;z-index:15;color:#e4e9f0;font:14px/1.5 system-ui;overflow:hidden}
#solar-flight-viewer .fly-hud-root:has(.grand-tour)>:not(.grand-tour,.fly-canvas){display:none!important}
.grand-tour header{position:absolute;z-index:2;inset:12px 18px auto;display:flex;justify-content:space-between;align-items:center}
#solar-flight-viewer .grand-tour button{background:#0d1117;color:#e4e9f0;border:1px solid #303945;border-radius:3px;padding:6px 10px;box-shadow:none;font:inherit;cursor:pointer}
#solar-flight-viewer .grand-intro{position:absolute;inset:0;width:100%;background:#030509;border:0;font:300 clamp(36px,6vw,85px)/1.1 system-ui}
.grand-intro small{display:block;font:300 clamp(15px,2vw,26px)/1.8 system-ui}
.grand-intro em{position:absolute;bottom:6%;left:0;right:0;font:13px system-ui}
.grand-tour article{position:absolute;left:4%;top:25%;width:min(25%,355px);max-height:60%;overflow:auto;padding:16px;background:#030509dc}
.grand-tour article h2{font:350 clamp(19px,2.3vw,36px)/1.15 system-ui;margin:.5em 0}
.grand-tour article small{font-size:10px;letter-spacing:.16em;color:#a7b4c1}
.grand-tour details{margin-top:16px;font-size:12px}
.grand-tour time{position:absolute;bottom:4%;width:100%;text-align:center;pointer-events:none}
.grand-label{position:absolute;top:0;left:0;font:11px system-ui;pointer-events:none;white-space:nowrap;text-shadow:0 1px 5px black}
.grand-zoom{position:absolute;right:2%;bottom:12%;display:grid;gap:3px}
@media(max-width:699px){.grand-tour article{top:auto;bottom:10%;left:4%;width:83%;max-height:36%;padding:9px}.grand-zoom{bottom:48%}.grand-label{font-size:9px}}
`;
