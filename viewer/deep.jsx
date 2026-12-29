import React,{useEffect,useMemo,useRef,useState} from 'react';
import {useFrame,createPortal} from '@react-three/fiber';
import * as T from 'three';
import data from './deep-data.json';

const {belt,routes,stars}=data;
const modes=['Kuiper Belt','Oort Cloud','Heliosphere','Voyager journey','Nearest stars'];
const AU=149597870.7, LY=63241.077, day=86400000;
const dateDay=d=>Date.parse(d)/day;
const dateText=t=>new Date(t*day).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const format=x=>x.toLocaleString('en-US',{maximumFractionDigits:2});
const {clamp,degToRad}=T.MathUtils;
const sc='https://science.nasa.gov/';
const links=[sc+'solar-system/kuiper-belt/facts/',sc+'solar-system/oort-cloud/facts/',sc+'heliophysics/focus-areas/heliosphere/',sc+'mission/voyager/',data.sources[1]];
const highlights={
 Pluto:'Neptune completes three orbits for every two by Pluto. This resonance keeps their close approaches apart.',
 Arrokoth:'New Horizons visited this two-lobed cold classical object on 1 January 2019.',
 Haumea:'A rapid spin stretches this dwarf planet. A stellar occultation revealed a narrow ring.',
 Makemake:'Frozen methane marks the surface of this dwarf planet. Hubble discovered its small moon MK2.',
 Quaoar:'This distant world has rings beyond the classical Roche limit for icy material.',
 Orcus:'Like Pluto, Orcus is in the 3:2 resonance with Neptune. Its companion is Vanth.',
 Varuna:'Changes in brightness as Varuna turns suggest an elongated, rapidly rotating body.',
 Neptune:'The giant planet’s gravity sculpts the inner edge of the belt and traps objects in resonances.'
};
const stops={
 'Voyager 1':[['1977-09-06','First sample'],['1979-03-05','Jupiter'],['1980-11-12','Saturn'],['2004-12-16','Termination shock'],['2012-08-25','Heliopause']],
 'Voyager 2':[['1977-08-21','First sample'],['1979-07-09','Jupiter'],['1981-08-26','Saturn'],['1986-01-24','Uranus'],['1989-08-25','Neptune'],['2007-08-30','Termination shock'],['2018-11-05','Heliopause']]
};
const layers=['Termination shock','Heliosheath','Heliopause'];
const clouds=['Inner cloud','Outer cloud','Full cloud'];
const all=[Object.keys(belt),clouds,layers,Object.keys(routes),Object.keys(stars)];
const V=T.Vector3;
function xyz(row){return new V(row[1],row[3],-row[2])}
function at(track,t){
 let i=0,j=track.length-1;
 while(j-i>1){const k=(i+j)>>1;if(track[k][0]>t)j=k;else i=k}
 return xyz(track[i]).lerp(xyz(track[j]),clamp((t-track[i][0])/(track[j][0]-track[i][0]),0,1));
}
function starPosition([ra,dec,pc]){
 const a=degToRad(ra),d=degToRad(dec);
 return new V(Math.cos(d)*Math.cos(a),Math.sin(d),-Math.cos(d)*Math.sin(a)).multiplyScalar(pc*3.26156);
}
function windowFor(n,id){
 const rows=n===0?belt[id]:routes[id];
 return rows?[rows[0][0],rows.at(-1)[0]]:n===1?[2000,100000]:[0,1];
}
export function deepStart(date,n=0,id=all[n][0]){
 const [min,max]=windowFor(n,id);
 return {deep:true,mode:6,a:'Earth',date,n,id,rig:{az:n===2||n===3?1.28:.32,el:[1.15,.36,.21,.22,.42][n],zoom:1,
 labels:new Map(),targets:new Map(),time:n===1?(id===clouds[0]?5000:40000):clamp(date/day,min,max),playing:false,rate:1,follow:false,center:new V()}};
}
function location(s,id,t){
 if(s.n===0)return at(belt[id],t);
 if(s.n===4)return starPosition(stars[id]);
 if(s.n===1)return new V(t/1000,0,0);
 const key=s.n===2?s.id:id;
 const track=routes[id];
 return at(track,s.n===2?dateDay(stops[id][key===layers[0]?stops[id].length-2:stops[id].length-1][0]):t);
}
function Dust({type,cut}){
 const positions=useMemo(()=>{
  let seed=43;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const a=[];
  for(let i=0;i<13500;i++){
   const phi=rand()*Math.PI*2, h=2*rand()-1;
   let r,lat;
   if(type===0){r=30+20*Math.sqrt(rand());lat=h*(.04+rand()**4*.42)}
   else{r=type===1?2+rand()*8:10+rand()*90;lat=type===1?.4*h:Math.asin(h)}
   const v=new V(Math.cos(phi)*Math.cos(lat),Math.sin(lat),Math.sin(phi)*Math.cos(lat)).multiplyScalar(r);
   if(!cut||v.y<0||v.z<0)a.push(...v.toArray());
  }
  return new Float32Array(a);
 },[type,cut]);
 return <points><bufferGeometry><bufferAttribute attach="attributes-position" args={[positions,3]}/></bufferGeometry>
 <pointsMaterial sizeAttenuation={false} size={type===0?1.35:1.6} color={type===1?'#ffd39a':'#7bbfea'} opacity={.38} transparent depthWrite={false}/></points>
}
function Path({coords,color='#7edbff',opacity=.5}){
 const a=useMemo(()=>new Float32Array(coords.flatMap(p=>p.toArray())),[coords]);
 return <line><bufferGeometry><bufferAttribute attach="attributes-position" args={[a,3]}/></bufferGeometry>
 <lineBasicMaterial transparent opacity={opacity} color={color} depthWrite={false}/></line>
}
function Ring({r,color='#779cc2'}){
 const coords=useMemo(()=>Array.from({length:193},(_,i)=>new V(Math.cos(i*Math.PI/96)*r,0,Math.sin(i*Math.PI/96)*r)),[r]);
 return <Path coords={coords} color={color} opacity={.46}/>
}
function Halo({r,color,active}){
 return <group>
 <mesh><sphereGeometry args={[r,56,30]}/><meshBasicMaterial color={color} side={T.BackSide} depthWrite={false} transparent opacity={active?.19:.045}/></mesh>
 {[0,Math.PI/2].map(a=><group key={a} rotation-x={a}><Ring r={r} color={color}/></group>)}
 </group>
}
function Dot({obj,color}){
 return <group ref={obj}>{[1,2.3,4].map((r,i)=><mesh key={r} scale={r}><sphereGeometry args={[1,14,10]}/><meshBasicMaterial color={color} transparent opacity={[1,.16,.04][i]} depthWrite={false} blending={T.AdditiveBlending}/></mesh>)}</group>
}
const tracks=Object.fromEntries(Object.entries({...belt,...routes}).map(([id,rows])=>[id,rows.map(xyz)]));
const origin=new V();
function Marker({s,id}){
 const group=useRef(),line=useRef(),path=useRef();
 const {n,rig}=s,selected=id===s.id||n===2||n===1;
 const color=id==='Sun'?'#ffb454':n===2?(id==='Voyager 1'?'#ffbc73':'#79e7ff'):selected?'#ffe0a3':'#8acdfc';
 const coords=useMemo(()=>new Float32Array(6),[]);
 useFrame(()=>{
  const pos=group.current.position;
  if(id!=='Sun')pos.copy(location(s,id,rig.time));
  if(line.current){
   pos.toArray(coords,3);line.current.attributes.position.needsUpdate=true;
  }
  if(path.current){
   const rows=routes[id],count=clamp(Math.floor((rig.time-rows[0][0])/20)+1,1,rows.length);
   path.current.setDrawRange(0,count);
  }
  rig.targets.set(id,group.current);
 },-1);
 useEffect(()=>()=>rig.targets.delete(id),[rig,id]);
 return <>
  <Dot obj={group} color={color}/>
  {id!=='Sun'&&(selected||n===4)&&<line frustumCulled={false}><bufferGeometry ref={line}><bufferAttribute attach="attributes-position" args={[coords,3]}/></bufferGeometry><lineBasicMaterial color={color} transparent opacity={selected?.56:.17}/></line>}
  {n===0&&id!=='Sun'&&<Path coords={tracks[id]} color={color} opacity={selected?.95:.22}/>}
  {n===3&&id!=='Sun'&&<line><bufferGeometry ref={path}><bufferAttribute attach="attributes-position" args={[routeBuffers[id],3]}/></bufferGeometry><lineBasicMaterial color="#6addff"/></line>}
 </>;
}
const routeBuffers=Object.fromEntries(Object.keys(routes).map(id=>[id,new Float32Array(tracks[id].flatMap(p=>p.toArray()))]));
function markers(s){return ['Sun',...(s.n===2?all[3]:s.n===1||s.n===3?[s.id]:all[s.n])]}
function Shapes({s}){
 const {n,id}=s;
 return <>
 {n===0&&<><Dust type={0}/><Ring r={30}/><Ring r={50}/></>}
 {n===1&&<>
 {id!==clouds[1]&&<><Dust type={1} cut={s.cut}/><Ring r={2}/><Ring r={5}/></>}
 {id!==clouds[0]&&<><Dust type={2} cut={s.cut}/><Ring r={10}/><Ring r={100}/></>}</>}
 {n===2&&<><Halo r={89} color="#60c5ff" active={id!==layers[2]}/><Halo r={120} color="#cd92ff" active={id!==layers[0]}/>
 {Object.keys(routes).map(name=><Path key={name} coords={tracks[name]} opacity={.48}/>)}</>}
 {n===3&&<><Ring r={30}/><Ring r={50}/><Halo r={120} color="#87afff" active={false}/></>}
 {n===4&&[5,10,15].map(r=><Ring key={r} r={r}/>)}
 {markers(s).map(name=><Marker key={name} id={name} s={s}/>)}
 </>;
}
const projected=new V();
function sizeOf(s){
 return [54,s.id===clouds[0]?11:108,143,195,14][s.n];
}
export function DeepView({s}){
 const [scene,camera]=useMemo(()=>[new T.Scene(),new T.PerspectiveCamera(43,1,.001,6000)],[]);
 useFrame(({gl,size:{width:w,height:h}},dt)=>{
  const r=s.rig;
  const [start,end]=windowFor(s.n,s.id);
  if(r.playing){
   r.time+=Math.min(dt,.12)*r.rate*(end-start)/55;
   if(r.time>=end){r.time=end;r.playing=false}
  }
  const focus=r.follow?r.targets.get(s.id)?.position:origin;
  r.center.lerp(focus||origin,1-Math.exp(-9*dt));
  const d=sizeOf(s)*3.55/Math.min(w/h,1)/r.zoom;
  camera.setViewOffset(w,h,0,h*.092,w,h);
  camera.position.set(Math.sin(r.az)*Math.cos(r.el),Math.sin(r.el),Math.cos(r.az)*Math.cos(r.el)).multiplyScalar(d).add(r.center);
  camera.lookAt(r.center);camera.updateMatrixWorld();
  const occupied=[];
  const labelOrder=Array.from(r.targets).sort(([a],[b])=>Number(b===s.id)-Number(a===s.id));
  for(const [name,mesh] of labelOrder){
   const p=mesh.position;
   mesh.scale.setScalar(camera.position.distanceTo(p)*(name===s.id||name==='Sun'?4.5:3)*.785/h);
   const el=r.labels.get(name);
   if(!el)continue;
   projected.copy(p).project(camera);
   const x=(projected.x+1)*w/2,y=(1-projected.y)*h/2;
   const yLabel=y<85?y+14:y-28;
   const visible=Math.abs(projected.z)<1&&x>8&&x<w-8&&y>38&&y<h*.8&&
    !occupied.some(([u,v])=>Math.abs(u-x)<93&&Math.abs(v-yLabel)<21);
   if(el.hidden===visible)el.hidden=!visible;
   if(visible){
    occupied.push([x,yLabel]);
    el.style.transform='translate3d('+clamp(x,48,w-48)+'px,'+yLabel+'px,0) translateX(-50%)';
   }
  }
  gl.render(scene,camera);
 },1);
 return createPortal(<Shapes key={s.n+'-'+s.id} s={s}/>,scene);
}
function Readout({s,t,drive}){
 const {n,id}=s;
 if(n===0){
  const p=at(belt[id],t);
  return <><b>{format(p.length())} AU from Sun · {format(p.length()*499/3600)} light-hours</b>
  <p>{highlights[id]}</p></>
 }
 if(n===1)return <><b>{format(t)} AU · {format(t/LY)} light-years · {format(t*499/day/365.25)} years at light speed</b>
  <p>Estimated inner edge 2,000–5,000 AU · outer edge 10,000–100,000 AU. Long-period comets provide indirect evidence for this reservoir.</p></>;
 if(n===2)return <><b>{['Supersonic solar wind slows abruptly','Hot, compressed solar wind flows outward','Solar plasma meets interstellar plasma'][layers.indexOf(id)]}</b>
 <p>{Object.keys(routes).map((k,i)=>{
 const list=stops[k],a=list.at(-2)[0],b=list.at(-1)[0];
 return <span key={k} style={{display:'block'}}>{k} · {id===layers[1]?['~94 to 122 AU','~84 to 119 AU'][i]:dateText(dateDay(id===layers[0]?a:b))+' · '+format(location(s,k,t).length())+' AU'}</span>
 })}</p></>;
 if(n===3){
  const p=at(routes[id],t),chapter=stops[id].filter(([d])=>dateDay(d)<=t).at(-1);
  return <><b>{format(p.length())} AU · {format(p.length()*499/3600)} light-hours from Sun</b>
  <p>{chapter?.[1]} · {chapter===stops[id].at(-1)?'Interstellar plasma beyond the heliopause':chapter===stops[id].at(-2)?'Crossing the heliosheath':'Outbound through the planetary system'}</p></>
 }
 const [ra,dec,pc,spectral,count]=stars[id],years=pc*3.26156;
 return <><b>{years.toFixed(2)} light-years · {spectral} · {count?count+' planets in archive':'Hipparcos reference star'}</b>
 <p>RA {(ra/15).toFixed(3)} h · Dec {dec.toFixed(2)}° · {format(Math.round(years*299792.458/drive))} years at {drive} km/s</p></>;
}
function Info({s}){
 const {n,id}=s;
 const reference=n===3?sc+'mission/voyager/voyager-'+id.slice(-1)+'/':links[n];
 return <div className="ds-info">
 {[
 'Heliocentric J2000 coordinates interpolated between annual JPL samples, 2000–2100. Lines show only that century. The blue dots illustrate the 30–50 AU belt. Neptune is a reference planet.',
 'The cloud has not been directly imaged. Dots, density and the division between the flatter inner and spherical outer regions are illustrative. The slider moves a distance marker.',
 'Spherical guides at 89 and 120 AU are illustrative. The boundaries vary with direction and solar activity. Markers use each probe’s own crossing date. Select the sheath to compare its approximate span.',
 'JPL Horizons coordinates at 20-day intervals. Dates are rounded to a day. Interpolated paths are approximate near flybys. The 120 AU shell is a guide. The spacecraft remain far inside the Oort Cloud’s outer limit.',
 'Selected nearby systems, equatorial coordinates. Circles mark 5, 10 and 15 light-years. The travel estimate assumes constant speed toward a stationary star. NASA Exoplanet Archive snapshot, December 2026.'
 ][n]} Marker sizes are exaggerated. <a target="_blank" rel="noreferrer" href={reference}>NASA ↗</a>
 {[0,2,3].includes(n)&&<> · <a href={data.sources[0]} target="_blank" rel="noreferrer">JPL Horizons ↗</a></>}
 {n===4&&<> · <a target="_blank" rel="noreferrer" href="https://github.com/astronexus/HYG-Database">Alpha Cen A &amp; Sirius · HYG v4.1 ↗</a></>}
 </div>
}
export function DeepPanel({s,change,close}){
 const {rig:r,n,id}=s;
 const drag=useRef();
 const [,refresh]=useState(0),[drive,setDrive]=useState(17),[help,explain]=useState(false);
 const render=()=>refresh(v=>v+1);
 const [start,end]=windowFor(n,id);
 const timed=n===0||n===3;
 useEffect(()=>{
  function key(e){if(e.key==='Escape'){e.stopPropagation();close()}}
  window.addEventListener('keydown',key,true);
  let prior=r.time;
  const timer=setInterval(()=>{if(prior!==r.time){prior=r.time;render()}},120);
  return ()=>{clearInterval(timer);window.removeEventListener('keydown',key,true)};
 },[r]);
 function seek(t){r.playing=false;r.time=clamp(t,start,end);render()}
 function select(key){
  const fresh=deepStart(s.date,n,key);
  if(timed)fresh.rig.time=clamp(r.time,...windowFor(n,key));
  if(n!==1)Object.assign(fresh.rig,{az:r.az,el:r.el,zoom:r.zoom,rate:r.rate,follow:r.follow});
  if(n===1)fresh.rig.time=key===clouds[0]?5000:40000;
  change({...fresh,cut:s.cut});
 }
 function zoom(f){r.zoom=clamp(r.zoom*f,.65,22)}
 return <div className="deep-map">
 <style>{css}</style>
 <div className="ds-pad" onPointerDown={e=>{drag.current=[e.clientX,e.clientY];e.currentTarget.setPointerCapture(e.pointerId)}}
 onPointerMove={e=>{if(!drag.current||!e.currentTarget.hasPointerCapture(e.pointerId))return;
 r.az-=(e.clientX-drag.current[0])*.008;r.el=clamp(r.el+(e.clientY-drag.current[1])*.008,-1.54,1.54);drag.current=[e.clientX,e.clientY]}}
 onWheel={e=>zoom(Math.exp(-e.deltaY*.0015))}/>
 {markers(s).map(name=><button key={name} ref={el=>{if(el)r.labels.set(name,el);else r.labels.delete(name)}} className="ds-tag" data-active={name===id} onClick={()=>{
 if(name==='Sun'){r.follow=false;r.zoom=1;render()}
 else if(n===2){const next=deepStart(s.date,3,name);next.rig.time=dateDay(stops[name].at(id===layers[0]?-2:-1)[0]);change(next)}
 else select(name);
 }}>{name}</button>)}
 <div className="ds-top ds-row"><select aria-label="Deep space view" value={n} onChange={e=>{explain(false);change(deepStart(s.date,+e.target.value))}}>
 {modes.map((m,i)=><option key={m} value={i}>{m}</option>)}</select>
 <button onClick={()=>explain(!help)} aria-pressed={help}>Data</button><button onClick={close}>Exit ×</button></div>
 <div className="ds-panel">
 <div className="ds-row">
 <select aria-label="Explore target" value={id} onChange={e=>select(e.target.value)}>{all[n].map(k=><option key={k}>{k}</option>)}</select>
 {timed&&<><button onClick={()=>{if(r.time>=end)r.time=start;r.playing=!r.playing;render()}}>{r.playing?'Pause':'Play'}</button>
 <select aria-label="Replay speed" value={r.rate} onChange={e=>{r.rate=+e.target.value;render()}}>{[.25,1,4].map(v=><option value={v} key={v}>{v}×</option>)}</select></>}
 {n===3&&<select aria-label="Journey milestone" value="" onChange={e=>seek(+e.target.value)}><option disabled value="">Jump to…</option>{stops[id].map(([d,v])=><option key={d} value={dateDay(d)}>{v} · {d.slice(0,4)}</option>)}</select>}
 {n===1&&<button aria-pressed={!!s.cut} onClick={()=>change({...s,cut:!s.cut})}>Cutaway</button>}
 {n===4&&<select aria-label="Travel speed" value={drive} onChange={e=>setDrive(+e.target.value)}>{[17,100,1000,30000].map(v=><option key={v} value={v}>{v} km/s</option>)}</select>}
 {n!==2&&<button aria-pressed={r.follow} onClick={()=>{r.follow=!r.follow;render()}}>Focus</button>}
 <button aria-label="Zoom out" onClick={()=>zoom(.75)}>−</button><button aria-label="Zoom in" onClick={()=>zoom(1.35)}>+</button>
 <button onClick={()=>change(deepStart(s.date,n,id))}>Reset</button></div>
 {timed&&<div className="ds-row"><input type="range" aria-label="Journey date" min={start} max={end} value={Math.round(r.time)} onChange={e=>seek(+e.target.value)}/><span>{dateText(r.time)}</span></div>}
 {n===1&&<input type="range" aria-label="Distance in AU" min={id===clouds[1]?10000:start} max={id===clouds[0]?10000:end} step="100" value={r.time} onChange={e=>seek(+e.target.value)}/>}
 <Readout s={s} t={r.time} drive={drive}/>
 <small>{['JPL · 2000–2100 · illustrative dust','Hypothetical cloud · NASA estimates','Illustrative shells · select a probe to replay','JPL · 1977–2028 · sampled path','Selected stars · constant-speed estimate'][n]}</small>
 {help&&<Info s={s}/>}</div></div>
}
const css=`
#solar-flight-viewer .fly-hud-root:has(.deep-map)>:not(.deep-map,.fly-canvas){display:none!important}
#solar-flight-viewer .deep-map{position:absolute;inset:0;z-index:10;color-scheme:dark;color:#dceaf6;text-align:center;font:14px/1.45 system-ui;overflow:hidden}
.deep-map .ds-pad{position:absolute;inset:0;cursor:grab;touch-action:none}
.deep-map :is(.ds-top,.ds-panel){position:absolute;left:50%;transform:translateX(-50%);box-sizing:border-box;max-width:96%;background:#08101def;border:1px solid #ffffff30;border-radius:18px;padding:10px;backdrop-filter:blur(15px)}
.deep-map .ds-top{top:10px;width:max-content}
.deep-map .ds-panel{bottom:12px;width:min(96%,680px);max-height:35%;overflow:auto}
.deep-map .ds-row{display:flex;align-items:center;justify-content:center;gap:6px;flex-wrap:wrap;margin:4px auto}
.deep-map :is(button,select){background:#142338;color:#ebf6ff;font:500 13px system-ui;border:1px solid #39516a;border-radius:10px;cursor:pointer;padding:7px 10px}
.deep-map .ds-tag{position:absolute;left:0;top:0;font-size:12px;background:#071320bc;border:0;padding:2px 5px;white-space:nowrap}
.deep-map button:is(:hover,[aria-pressed=true]){background:#b9e4ff;color:#041121}
.deep-map .ds-tag[data-active=true]{color:#ffd492;background:#2c200e}
.deep-map input{accent-color:#a6e1ff;min-width:120px;flex:1;width:93%;margin:7px}
.deep-map a,.deep-map b{color:#a6e1ff}
.deep-map p{margin:4px auto;color:#e4edf6;font:inherit}
.deep-map small{color:#a7b7cc}
.deep-map .ds-info{margin-top:9px;padding:8px;border-top:1px solid #ffffff29}
body:has(.deep-map) #orbit-language{bottom:auto;top:145px}
@media(max-width:540px){.deep-map :is(select,button){font-size:12px;padding:6px}.deep-map .ds-panel{font-size:12px}.deep-map .ds-tag{font-size:11px;padding:2px 4px}}
`;
