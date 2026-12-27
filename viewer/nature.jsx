import React,{useMemo,useState,useEffect,useRef,Suspense} from 'react';
import {createPortal,useFrame,useLoader} from '@react-three/fiber';
import * as T from 'three';
import {au,day,distancesAt} from './ephemeris.mjs';
const V=T.Vector3,pi=Math.PI,rad=pi/180,clamp=T.MathUtils.clamp;
const modes=['Comet tails','Magnetospheres','Saturn rings','Moon shadows','Flares & CME'];
// Approximate tilt to the spin axis, relative visual extent and field type.
const fields={
 Mercury:[0,1.45,'Weak dipole shifted north'],Venus:[null,1.15,'Solar wind drapes around the ionosphere'],
 Earth:[11,2.4,'Tilted dipole • compressed dayside and long nightside tail'],
 Mars:[null,1.22,'Induced field with local crustal loops'],Jupiter:[10,3.7,'Large rotating magnetodisc and plasma sheet'],
 Saturn:[0,3,'Almost aligned dipole'],Uranus:[59,2.7,'Strongly tilted, offset dipole'],Neptune:[47,2.6,'Tilted, off-centre dipole']
};
// Centre of each replay window, UTC. Geometry is evaluated from the ephemeris.
const passes={Io:['2025-01-01T04:40Z',1821.6],Europa:['2025-01-03T14:20Z',1560.8],Ganymede:['2025-01-06T15:10Z',2634.1],Moon:['2024-04-08T18:20Z',1737.4]};
const comets={'67P':'2015-08-13',Halley:'1986-02-09'};
const bands={'C ring':[74658,92000],'B ring':[92000,117507],'Cassini Division':[117507,122170],'A ring':[122170,136775]};
const events={'05:36:06':530,'12:24:05':677,'22:24:06':952,'X1.0 flare':0};
const options=[comets,fields,bands,passes,events];
const sources=['https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html','https://pwg.gsfc.nasa.gov/stargaze/mill_8.htm','https://nssdc.gsfc.nasa.gov/planetary/factsheet/satringfact.html','https://ssd.jpl.nasa.gov/sats/phys_par/','https://cdaw.gsfc.nasa.gov/CME_list/UNIVERSAL/2024_05/univ2024_05.html'];
const solar='https://science.nasa.gov/svs/multiple-m-and-x-flares-from-active-region-13663-and-13664-may-8-2024/';
const format=t=>new Date(t).toLocaleString('en-GB',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})+' IST';
export function natureStart(n=0,id=['67P','Earth','B ring','Io','22:24:06'][n]){
 const listeners=new Set();
 const clock={value:[.39,0,0,.4,0][n],subscribe:f=>{listeners.add(f);return ()=>listeners.delete(f)},read:()=>clock.value,
  seek:t=>{clock.value=t;for(const f of listeners)f()}};
 return {clock,nature:true,mode:5,n,id,a:'Earth',playing:true,rate:1,detail:false,
 view:{az:0,el:n===2?.36:0,zoom:1}};
}
function sample({n,id,time}){
 if(n===0){
  const epoch=Date.parse(comets[id])+(time-.5)*400*day;
  const v=new V(...distancesAt(new Date(epoch))[id]);
  const velocity=new V(...distancesAt(new Date(epoch+day/100))[id]).sub(v);
  return {epoch,r:v.length(),bend:velocity.cross(v.clone().normalize()).length()/velocity.length()};
 }
 if(n===3){
  const parent=id==='Moon'?'Earth':'Jupiter',R=parent==='Earth'?6371:69911;
  const epoch=Date.parse(passes[id][0])+(time-.5)*5*3600000;
  const p=distancesAt(new Date(epoch)),planet=new V(...p[parent]);
  const m=new V(...p[id]).sub(planet).multiplyScalar(au/R);
  const sun=planet.clone().negate().normalize(),east=new V(0,0,1).cross(sun).normalize(),north=sun.clone().cross(east);
  const moon=new V(m.dot(east),m.dot(north),m.dot(sun));
  const d=planet.length()*au/R,dir=moon.clone().sub(new V(0,0,d)).normalize();
  const along=-moon.dot(dir),min=moon.clone().addScaledVector(dir,along);
  const hit=along>0&&min.length()<1;
  const cone=(along-Math.sqrt(Math.max(0,1-min.lengthSq())))*696340/d;
  return {epoch,parent,moon,dir,hit,R,umbra:Math.max(0,passes[id][1]-cone),pen:passes[id][1]+cone};
 }
}
function Globe({name,r=1,shadow,spin=0}){
 const tex=useLoader(T.TextureLoader,'assets/'+(comets[name]?'':'planet-textures/')+name.toLowerCase()+'.webp');
 tex.colorSpace=T.SRGBColorSpace;
 const uniforms=useMemo(()=>({origin:{value:new V()},axis:{value:new V()},radii:{value:new T.Vector2()}}),[]);
 if(shadow){
  uniforms.origin.value.copy(shadow.moon);uniforms.axis.value.copy(shadow.dir);
  uniforms.radii.value.set(shadow.umbra/shadow.R,shadow.pen/shadow.R);
 }
 function shade(shader){
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader='varying vec3 surfacePos;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nsurfacePos=(modelMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader='varying vec3 surfacePos; uniform vec3 origin,axis; uniform vec2 radii;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 rel=surfacePos-origin;
    float miss=length(cross(rel,axis));
    if(dot(rel,axis)>0.) outgoingLight*=.025+.975*smoothstep(radii.x,radii.y,miss);
    #include <opaque_fragment>`);
 }
 return <mesh rotation-y={spin} scale={comets[name]?[1,.8,.76]:1}><sphereGeometry args={[r,48,48]}/>
 <meshStandardMaterial map={tex} roughness={1} {...(shadow?{onBeforeCompile:shade}:{})} emissive={name==='Sun'?'#ff8a26':'black'} emissiveIntensity={.34}/></mesh>
}
// Immutable seed buffers. Travel, bending and orbital shear are GPU transforms.
function Particles({kind,time,strength=1,band=0}){
 const count=kind===2?48000:5200;
 const data=useMemo(()=>{const a=new Float32Array(count*3);for(let i=0;i<a.length;i++)a[i]=Math.random();return a},[count]);
 const u=useMemo(()=>({t:{value:0},k:{value:kind},power:{value:1},band:{value:0}}),[kind]);
 u.t.value=time;u.power.value=strength;u.band.value=band;
 const mat=useRef();
 useFrame((_,dt)=>{if(mat.current){const v=mat.current.uniforms;v.t.value=time;v.power.value=strength;v.band.value=band}});
 return <points frustumCulled={false}><bufferGeometry><bufferAttribute attach="attributes-position" args={[data,3]}/></bufferGeometry>
 <shaderMaterial ref={mat} uniforms={u} transparent depthWrite={false} vertexShader={`
 #include <common>
 #include <logdepthbuf_pars_vertex>
 uniform float t,k,power,band;
 varying vec4 col;
 void main(){
 float a=position.y*6.283185,b=position.z,u=fract(position.x+t*4.);
 vec3 p;float sz=2.;
 if(k==2.){
 float km=mix(74658.,136775.,position.x);
 float r=km/60268.;
 float zone=km<92000.?0.:km<117507.?1.:km<122170.?2.:3.;
 float keep=zone==2.?.017:zone==0.?.29:zone==1.?1.:.67;
 if(abs(km-133590.)<162.||abs(km-136530.)<21.)keep=0.;
 a+=t*86400.*sqrt(37931207.8/(km*km*km));
 p=vec3(cos(a)*r,.003*(b-.5),sin(a)*r);
 col=vec4(mix(vec3(.86,.73,.56),vec3(.98,.96,.92),b),b<keep?(zone==band?.97:.44):0.);
 sz=clamp((2.7+4.*fract(b*39.))/max(.1,-(modelViewMatrix*vec4(p,1.)).z),1.35,8.);
 }else if(k==0.){
 float dust=step(.48,b),w=(.025+u*(.12+.37*dust))*fract(b*16.);
 p=vec3(u*power*(1.-.24*dust),w*cos(a)-dust*band*u*u*power*.39,w*sin(a));
 col=vec4(mix(vec3(.24,.69,1.),vec3(1.,.79,.48),dust),(.1+.65*(1.-u))*min(1.,power*.6));
 }else if(k==1.){
 float x=5.-u*12.,d=max(0.,power*power-pow(max(0.,x),2.));
 float w=sqrt(b*b*12.+d);
 p=vec3(x,w*cos(a),w*sin(a));col=vec4(1.,.62,.31,.4*sin(u*3.14159));
 }else{
 float w=t*(1.+b*.13);
 p=vec3(4.6*w-.24*w*b-.58*w*b*b,1.35*w*cos(a)*b,1.35*w*sin(a)*b);
 col=vec4(1.,.45+b*.5,.2,.54);sz=2.6;
 }
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);gl_PointSize=sz;
 #include <logdepthbuf_vertex>
 }`} fragmentShader={`
 #include <logdepthbuf_pars_fragment>
 uniform float k; varying vec4 col;
 void main(){
 #include <logdepthbuf_fragment>
 vec2 xy=2.*gl_PointCoord-1.;
 if(length(xy)>1.||col.a==0.)discard;
 vec4 pixel=col; if(k==2.) pixel.rgb*=.42+.58*max(0.,dot(vec3(xy,sqrt(max(0.,1.-dot(xy,xy)))),vec3(-.5,-.5,.707)));
 gl_FragColor=pixel;
 }`}/></points>
}
function Field({id,time}){
 const [tilt,size]=fields[id];
 const lines=useMemo(()=>{
  const coords=[];
  function path(fn){
   let prev=fn(0);
   for(let j=1;j<=100;j++){const next=fn(j/100);coords.push(...prev,...next);prev=next}
  }
  if(tilt===null){
   for(let j=0;j<18;j++)path(u=>{
    const a=2*pi*j/18,x=1.21-7*u,r=(1.1+j%3*.09)*Math.sqrt(1-Math.max(x/1.21,0)**2);
    return [x,r*Math.cos(a),r*Math.sin(a)];
   });
   if(id==='Mars')for(let j=0;j<8;j++)path(u=>[.44*Math.cos(pi*u)-.3,-.91-.29*Math.sin(pi*u),j*.08-.28]);
  }else{
   for(let j=0;j<16;j++)for(let h=0;h<5;h++)path(u=>{
    const a=j*pi/8,theta=.18+u*(pi-.36),r=(1.24+(size-1.2)*h/4)*Math.sin(theta)**2;
    const v=new V(r*Math.sin(theta)*Math.cos(a),r*Math.cos(theta),r*Math.sin(theta)*Math.sin(a));
    v.y+=({Mercury:.2,Uranus:.3,Neptune:.5}[id]??0);
    v.applyAxisAngle(new V(0,0,1),tilt*rad);
    if(v.x<0)v.x*=1+.92*(r/size)**2;
    if(id==='Jupiter')v.y*=.8;
    return v.toArray();
   });
  }
  return new Float32Array(coords);
 },[id]);
 return <><Globe name={id} spin={time*2*pi}/><Particles kind={1} time={time} strength={size}/>
 <lineSegments><bufferGeometry><bufferAttribute attach="attributes-position" args={[lines,3]}/></bufferGeometry>
 <lineBasicMaterial transparent opacity={tilt===null?.78:.42} color={tilt===null?'#ff9f54':'#56dfff'} depthWrite={false}/></lineSegments></>
}
function Exhibit({s}){
 const {n,id}=s;const time=React.useSyncExternalStore(s.clock.subscribe,s.clock.read);
 const e=useMemo(()=>sample({n,id,time}),[n,id,time]);
 return <><ambientLight intensity={.44}/><directionalLight position={n===1?[6,2,3]:n===0?[-5,2,2]:[0,3,8]} intensity={2.3}/>
 {n===0&&<group position-x={-1.55}><Globe name={id} r={.19} spin={time*10}/><Particles kind={0} time={time} strength={clamp(5/e.r,.3,4.1)} band={e.bend}/></group>}
 {n===1&&<Field id={id} time={time}/>}
 {n===2&&<><Globe name="Saturn" spin={time*14.16}/><Particles kind={2} time={time} band={Object.keys(bands).indexOf(id)}/></>}
 {n===3&&<Globe name={e.parent} shadow={e} spin={time*(e.parent==='Earth'?1.31:3.17)}/>}
 {n===4&&<>
 <group position-x={-2.1}><Globe name="Sun" r={.61}/>
 {events[id]?<Particles kind={4} time={time*.87}/>:<>
  <mesh position={[.55,.14,.22]} scale={.06+.16*Math.exp(-time*16)}><sphereGeometry args={[1,24,24]}/><meshBasicMaterial color="#fffad6"/></mesh>
  {[0,1,2,3,4].map(j=><mesh key={j} position={[.51,.09,.18]} rotation={[j*.29,0,-pi/2]}><torusGeometry args={[.23+j*.035,.009,6,40,pi]}/><meshBasicMaterial color="#ffb047" transparent opacity={.85-time*.55}/></mesh>)}
 </>}</group>
 <group position-x={2}><Globe name="Earth" r={.24} spin={time*(events[id]?au/events[id]/86400*2*pi:.036)}/></group>
 {!events[id]&&<mesh position={[-1.5+3.27*time,.14,.05]}><sphereGeometry args={[.06,12,12]}/><meshBasicMaterial color="#afffff"/></mesh>}
 </>}</>
}
export function NatureView({s}){
 const [world,camera]=useMemo(()=>[new T.Scene(),new T.PerspectiveCamera(42,1,.01,100)],[]);
 useFrame(({gl,size})=>{
  const {az,el,zoom}=s.view;
  camera.setViewOffset(size.width,size.height,0,size.height*.085,size.width,size.height);
  const target=s.n===2&&s.detail?(bands[s.id][0]+bands[s.id][1])/120536:0;
  const distance=(target ? .88 :[7,s.id==='Jupiter'?12:9,7,5.65,8][s.n])/Math.min(1,camera.aspect)/zoom;
  camera.position.set(target+distance*Math.sin(az)*Math.cos(el),distance*Math.sin(el),distance*Math.cos(az)*Math.cos(el));
  camera.lookAt(target,0,0);camera.updateProjectionMatrix();
  gl.render(world,camera);
 },1);
 return createPortal(<Suspense fallback={null}><Exhibit key={s.n+'-'+s.id} s={s}/></Suspense>,world);
}
function Caption({s}){
 const {n,id,time}=s;
 const e=sample(s);
 if(n===0)return <><b>{format(e.epoch)} · {e.r.toFixed(2)} AU · {(1/e.r**2).toFixed(2)}× Earth sunlight</b><br/>Sun at left · blue ions stream away. Dust lags behind the orbit. JPL elements, illustrative activity and tail lengths.</>;
 if(n===1)return <><b>{fields[id][2]}</b><br/>Solar wind from right · {fields[id][0]===null?'no global dipole':fields[id][0]+'° approximate magnetic tilt'} · schematic field, compressed scale.</>;
 if(n===2){
 const [lo,hi]=bands[id];
 return <><b>{lo.toLocaleString()}–{hi.toLocaleString()} km from centre · midpoint orbit {(2*pi*Math.sqrt(((lo+hi)/2)**3/37931207.8)/3600).toFixed(2)} h</b><br/>Ice and rock · {id==='Cassini Division'?'sparse gap between A and B':'selected band highlighted'} · Keplerian motion, enlarged grains.</>}
 if(n===3)return <><b>{format(e.epoch)} · {id} → {e.parent}</b><br/>{e.hit?'Shadow axis on disk · approximate umbra diameter '+Math.round(e.umbra*2)+' km':'Shadow axis off disk'} · sun-facing view. Modeled geometry, illustrative surface orientation.</>;
 if(!events[id])return <><b>8 May 2024 · X1.0 peak 07:11 IST · AR 13663</b><br/>Radiation pulse · {Math.round(time*499)} / 499 seconds to 1 AU. GOES class corresponds to 0.0001 W/m² peak soft X-ray flux. Schematic loops, separate from the plasma replays.</>;
 return <><b>8 May 2024 · {id} UTC · halo CME · {events[id]} km/s</b><br/>SOHO/LASCO projected speed · {(time*au/events[id]/3600).toFixed(1)} h elapsed · {(au/events[id]/3600).toFixed(1)} h to 1 AU at constant speed. Illustrative Earthward path, no impact prediction.<br/>
 Select X1.0 flare to follow radiation instead.</>
}
export function NaturePanel({s,change,close}){
 const drag=useRef();
 const time=React.useSyncExternalStore(s.clock.subscribe,s.clock.read);
 const patch=values=>change(old=>old?.nature?{...old,...values}:old);
 useEffect(()=>{
  function key(e){if(e.key==='Escape'){e.stopPropagation();close()}}
  window.addEventListener('keydown',key,true);
  return ()=>window.removeEventListener('keydown',key,true)
 },[]);
 useEffect(()=>{
  if(!s.playing)return;
  let last=performance.now();
  const timer=setInterval(()=>{
   const now=performance.now(),step=Math.min(120,now-last);last=now;
   if(!document.hidden){
    const t=s.clock.read()+step*s.rate/[42000,26000,85000,37000,29000][s.n];
    s.clock.seek(t%1);
   }
  },40);
  return ()=>clearInterval(timer)
 },[s.playing,s.clock,s.rate]);
 function zoom(f){s.view.zoom=clamp(s.view.zoom*f,.65,s.n===2&&!s.detail?3:2.6)}
 return <div className="phenomena">
 <style>{styles}</style>
 <div className="ph-drag" onPointerDown={e=>{drag.current=[e.clientX,e.clientY];e.currentTarget.setPointerCapture(e.pointerId)}}
 onPointerMove={e=>{if(!drag.current||!e.currentTarget.hasPointerCapture(e.pointerId))return;
  s.view.az-=(e.clientX-drag.current[0])*.008;s.view.el=clamp(s.view.el+(e.clientY-drag.current[1])*.008,-1.52,1.52);drag.current=[e.clientX,e.clientY]}}
 onWheel={e=>zoom(Math.exp(-e.deltaY*.001))}/>
 <div className="ph-top"><select aria-label="Space phenomenon" value={s.n} onChange={e=>change(natureStart(+e.target.value))}>{modes.map((m,i)=><option key={m} value={i}>{m}</option>)}</select>
 <button onClick={close}>Exit ×</button></div>
 <div className="ph-panel">
 <div className="ph-row"><select aria-label="Phenomenon target" value={s.id} onChange={e=>change(natureStart(s.n,e.target.value))}>{Object.keys(options[s.n]).map(name=><option key={name} value={name}>{name}{s.n===4&&events[name]?' UTC':''}</option>)}</select>
 {s.n===2&&<button onClick={()=>patch({detail:!s.detail,view:{az:0,el:.45,zoom:1}})}>{s.detail?'Overview':'Fly closer'}</button>}
 <button onClick={()=>patch({playing:!s.playing})}>{s.playing?'Pause':'Play'}</button>
 <select aria-label="Animation speed" value={s.rate} onChange={e=>patch({rate:+e.target.value})}>{[.25,1,2,4].map(v=><option key={v} value={v}>{v}×</option>)}</select>
 <button aria-label="Zoom out" onClick={()=>zoom(.8)}>−</button><button aria-label="Zoom in" onClick={()=>zoom(1.25)}>+</button>
 <button onClick={()=>change(natureStart(s.n,s.id))}>Reset</button></div>
 <input type="range" min="0" max="1" step=".0001" value={time} aria-label="Replay position" onChange={e=>{s.clock.seek(+e.target.value);patch({playing:false})}}/>
 <Caption s={{...s,time}}/> <a href={s.id==="X1.0 flare"?solar:sources[s.n]} target="_blank" rel="noreferrer">NASA / JPL ↗</a>
 </div></div>
}
const styles=`
#solar-flight-viewer .fly-hud-root:has(.phenomena)>:not(.phenomena,.fly-canvas){display:none!important}
#solar-flight-viewer .phenomena{position:absolute;inset:0;z-index:10;color-scheme:dark;font:13px/1.55 system-ui;color:#c5d4e5;text-align:center}
.phenomena .ph-drag{position:absolute;inset:0;touch-action:none;cursor:grab}
.phenomena :is(.ph-top,.ph-panel){position:absolute;left:50%;transform:translateX(-50%);width:max-content;max-width:96%;background:#07101de8;border:1px solid #ffffff2d;padding:9px;border-radius:18px;box-sizing:border-box;backdrop-filter:blur(14px)}
.phenomena .ph-top{top:12px}
.phenomena .ph-panel{bottom:12px;width:min(96%,580px);max-height:35%;overflow:auto;padding:12px}
.phenomena :is(.ph-top,.ph-row){display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
.phenomena :is(select,button){background:#162336;color:#f1f6ff;padding:8px 10px;font:500 14px system-ui;border:1px solid #40516a;border-radius:10px;cursor:pointer}
.phenomena button:hover{background:#245077}
.phenomena a,.phenomena b{color:#9cddff}
.phenomena input[type=range]{width:98%;accent-color:#a1dfff;display:block;margin:10px auto}
body:has(.phenomena) #orbit-language{bottom:auto;top:150px}
@media(max-width:560px){.phenomena :is(select,button){padding:7px;font-size:12px}.phenomena .ph-panel{font-size:12px}}
`;
