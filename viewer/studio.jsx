import React,{useEffect,useMemo,useRef,useState} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';

// NASA SPDF OMNI2 hourly, May 10–12 2024 UTC. Speed, proton density, GSM Bz, flow pressure.
const storm=[[410.0, 5.4, -3.0, 1.85], [398.0, 5.5, -3.7, 1.76], [425.0, 6.6, 0.1, 2.24], [430.0, 10.5, -0.9, 3.53], [432.0, 12.0, -3.4, 4.07], [430.0, 11.3, -0.7, 3.77], [422.0, 9.0, -1.0, 2.87], [416.0, 9.3, -1.2, 2.89], [412.0, 8.5, 0.1, 2.59], [415.0, 8.0, -0.2, 2.46], [421.0, 4.3, -3.2, 1.35], [423.0, 3.5, -3.1, 1.13], [409.0, 2.9, -1.9, 0.95], [411.0, 3.2, 0.6, 1.07], [446.0, 5.1, -1.0, 1.88], [455.0, 14.2, -0.6, 5.26], [449.0, 15.6, 1.9, 5.69], [571.0, 29.1, -5.9, 17.75], [697.0, 32.9, -18.0, 31.18], [664.0, 35.2, -1.2, 28.61], [702.0, 48.1, -26.9, 55.89], [697.0, 32.6, -35.0, 36.5], [729.0, 20.1, -13.7, 26.26], [740.0, 20.2, 4.8, 27.78], [742.0, 14.7, -35.3, 20.76], [732.0, 25.2, -34.0, 33.37], [738.0, 38.4, -20.5, 48.76], [748.0, 17.5, -22.8, 23.68], [704.0, 8.4, -18.9, 10.4], [700.0, 19.9, 5.9, 23.06], [692.0, 31.7, -9.9, 41.47], [689.0, 33.9, -18.0, 42.57], [709.0, 22.6, -15.5, 30.43], [691.0, 13.1, -35.2, 17.55], [691.0, 32.8, -12.7, 43.1], [759.0, 17.8, -1.3, 24.18], [809.0, 12.5, -16.5, 22.57], [804.0, 8.5, -22.3, 13.84], [770.0, 7.9, -19.8, 10.98], [793.0, 7.5, -14.6, 11.0], [785.0, 5.2, -7.9, 7.62], [796.0, 4.5, -4.6, 7.14], [863.0, 8.3, 2.0, 15.9], [880.0, 8.5, 0.8, 16.44], [896.0, 7.0, 0.2, 13.18], [894.0, 8.1, 0.9, 15.65], [887.0, 7.0, 8.0, 13.17], [882.0, 1.7, 3.5, 2.64], [938.0, 2.0, 0.5, 3.52], [1006.0, 2.5, -4.9, 5.06], [960.0, 4.5, -3.2, 8.29], [935.0, 6.6, 2.2, 11.54], [926.0, 9.0, 1.9, 15.43], [909.0, 3.1, 3.0, 5.24], [886.0, 2.2, 2.8, 3.58], [876.0, 1.5, 1.8, 2.48], [853.0, 1.3, 1.0, 1.95], [855.0, 1.7, 1.0, 2.57], [878.0, 3.1, 5.3, 5.03], [875.0, 1.4, 4.4, 2.14], [874.0, 1.0, 3.5, 1.53], [859.0, 0.9, 2.9, 1.24], [862.0, 1.0, 0.1, 1.39], [852.0, 0.9, 1.0, 1.31], [840.0, 1.1, 2.0, 1.55], [854.0, 1.4, 1.9, 2.04], [900.0, 1.8, 0.9, 2.8], [872.0, 2.0, 1.2, 3.38], [863.0, 2.3, -1.5, 3.48], [834.0, 3.1, -4.9, 4.59], [834.0, 4.5, -1.7, 6.9], [829.0, 6.9, 3.2, 10.23]];
const planets=['Mercury','Venus','Earth','Mars','Jupiter','Saturn','Uranus','Neptune'];
const modes=['Solar wind','Free flight','Cinematic','Split screen','Interiors'];
const Y=new T.Vector3(0,1,0),X=new T.Vector3(1,0,0);
const clamp=T.MathUtils.clamp;
const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function makeStudio(target){
  return {mode:0,a:planets.includes(target)?target:'Earth',b:target==='Saturn'?'Mars':'Saturn',
    input:{keys:new Set(),yaw:0,pitch:0,zoom:[1,1],angles:[[0,0],[0,0]],time:0,velocity:new T.Vector3()},
    speed:1,shot:'Flyby',paused:false,linked:false,reset:0,wind:null};
}
function Wind({settings,stateRef,radius}){
  const points=useRef();
  const shader=useMemo(()=>({travel:{value:0},boundary:{value:2.3},particles:{value:.6}}),[]);
  const seeds=useMemo(()=>{
    const values=new Float32Array(4800*3);
    for(let i=0;i<values.length;i++)values[i]=Math.random();
    return values;
  },[]);
  const direction=useMemo(()=>new T.Vector3(),[]);
  useFrame((_,dt)=>{
    const p=stateRef.current.studioPositions;
    if(!points.current||!p)return;
    points.current.position.copy(p.Earth);
    direction.subVectors(p.Earth,p.Sun).normalize();
    points.current.quaternion.setFromUnitVectors(X,direction);
    const sample=settings.wind;
    if(!sample)return;
    const {speed,density}=sample;
    if(!settings.paused)shader.travel.value+=Math.min(dt,.08)*speed/4200;
    // Pressure-balance scaling. Inner cavity deliberately compressed for this view.
    shader.boundary.value=clamp(2.65*Math.pow(2/(sample.pressure??(1.6726e-6*density*speed*speed)),1/6),1.4,3.4);
    shader.particles.value=clamp(Math.sqrt(density/16),.22,1);
  });
  return <points ref={points} scale={radius} visible={!!settings.wind} frustumCulled={false}>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[seeds,3]}/></bufferGeometry>
    <shaderMaterial uniforms={shader} transparent depthWrite={false} blending={T.AdditiveBlending}
      vertexShader={`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float travel,boundary,particles;
      varying vec4 tint;
      void main(){
        float u=fract(position.x+travel*(.85+.3*position.y));
        float x=mix(-10.,12.,u);
        float r=5.*position.y;
        float arc=boundary*sqrt(max(0.,1.-pow(min(1.,max(0.,-x/boundary)),2.)));
        float bend=arc*(1.+.10*max(0.,x));
        float radial=sqrt(r*r+bend*bend);
        float a=position.z*6.2831853+.06*sin(x+travel);
        vec3 p=vec3(x,radial*cos(a),radial*sin(a));
        float shock=exp(-abs(length(p)-boundary)*2.)*(1.-smoothstep(-1.,1.,x));
        tint=vec4(mix(vec3(1.,.52,.16),vec3(.37,.84,1.),smoothstep(-3.,0.,x)),particles*(.84+shock)*smoothstep(0.,.14,u)*(1.-smoothstep(.8,1.,u)));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=4.0+2.*shock;
        #include <logdepthbuf_vertex>
      }`} fragmentShader={`
      #include <logdepthbuf_pars_fragment>
      varying vec4 tint;
      void main(){
        #include <logdepthbuf_fragment>
        gl_FragColor=vec4(tint.rgb,tint.a*(1.-smoothstep(.22,.5,length(gl_PointCoord-.5))));
      }`}/>
  </points>;
}

// Reuse the viewer scene and renderer. The survey camera stays untouched.
export function StudioCamera({settings:s,stateRef,radii}){
  const cameras=useMemo(()=>[new T.PerspectiveCamera(),new T.PerspectiveCamera()],[]);
  const temp=useMemo(()=>Array.from({length:6},()=>new T.Vector3()),[]);
  const last=useRef('');
  useFrame(({gl,scene,size},dt)=>{
    const p=stateRef.current.studioPositions;
    if(!p||!size.width||!size.height)return;
    const [toward,side,aim,move,offset,previous]=temp;
    const input=s.input,split=s.mode===3,vertical=split&&size.width<650;
    const signature=[s.mode,s.reset,s.a,s.shot].join('/');
    const start=last.current!==signature;
    last.current=signature;
    dt=Math.min(.08,dt);
    if(start){input.time=0;input.velocity.setScalar(0);input.keys.clear()}
    if(!s.paused)input.time+=dt*s.speed;
    const W=size.width,H=size.height;
    gl.setScissorTest(split);
    for(let i=0;i<(split?2:1);i++){
      const w=split&&!vertical?W/2:W,h=vertical?H/2:H;
      const left=vertical?0:i*w,bottom=vertical?(1-i)*h:0;
      const camera=cameras[i],id=s.mode===0?'Earth':i?s.b:s.a;
      const pos=p[id],r=radii[id],fit=r*(id==='Saturn'?2.4:1);
      toward.subVectors(p.Sun,pos).normalize();
      side.crossVectors(Y,toward).normalize();
      camera.aspect=w/h;camera.fov=48;camera.near=r/200;camera.far=1000;
      camera.updateProjectionMatrix();
      const distance=fit*5.15/Math.min(1,w/h);
      if(s.mode===1){
        if(start){
          camera.position.copy(pos).addScaledVector(toward,distance).addScaledVector(Y,fit);
          camera.lookAt(pos);
          const angles=new T.Euler().setFromQuaternion(camera.quaternion,'YXZ');
          input.yaw=angles.y;input.pitch=angles.x;
        }else camera.position.add(offset.subVectors(pos,previous));
        previous.copy(pos);
        camera.rotation.set(input.pitch,input.yaw,0,'YXZ');
        const key=k=>Number(input.keys.has(k));
        // Match thrust to clearance in AU so a short key press doesn't
        // skip a planet now that its displayed radius is physical.
        const clearance = Math.max(r*.12, camera.position.distanceTo(pos)-r);
        const cruise = Math.min(1,clearance*1.8);
        move.set(key('d')-key('a'),key('e')-key('q'),key('s')-key('w')).normalize()
          .applyQuaternion(camera.quaternion).multiplyScalar(cruise*s.speed*(key('shift')?6:1));
        input.velocity.lerp(move,1-Math.exp(-9*dt));
        camera.position.addScaledVector(input.velocity,dt).clampLength(0,180);
        for(const name of ['Sun',...planets]){
          offset.subVectors(camera.position,p[name]);
          if(offset.length()<radii[name]*1.08)camera.position.copy(p[name]).add(offset.setLength(radii[name]*1.08));
        }
      }else if(s.mode===0){
        camera.position.copy(pos).addScaledVector(side,-r*13/Math.min(1,w/h)).addScaledVector(Y,r*2);
        camera.lookAt(pos);
      }else if(s.mode===2){
        const t=input.time*Math.PI/14;
        const orbit=s.shot==='Orbit',approach=s.shot==='Approach';
        const a=orbit?t:approach?.35*Math.cos(t):1.34*Math.sin(t);
        const d=distance*(orbit?1:approach?1.8+.95*Math.cos(t):.85+1.8*Math.sin(t)**2);
        camera.position.copy(pos).addScaledVector(toward,d*Math.cos(a)).addScaledVector(side,d*Math.sin(a))
          .addScaledVector(Y,d*(.14+.17*Math.cos(t)));
        camera.lookAt(pos);
      }else{
        const [az,el]=input.angles[i],d=distance/input.zoom[i];
        aim.copy(toward).applyAxisAngle(Y,az+.45);
        camera.position.copy(pos).addScaledVector(aim,d*Math.cos(el)).addScaledVector(Y,d*Math.sin(el));
        camera.lookAt(pos);
      }
      gl.setViewport(left,bottom,w,h);
      if(split)gl.setScissor(left,bottom,w,h);
      gl.render(scene,camera);
    }
    gl.setScissorTest(false);
    gl.setViewport(0,0,W,H);
  },1);
  return s.mode===0?<Wind settings={s} stateRef={stateRef} radius={radii.Earth}/>:null;
}

const rooms=[
 ['ISS · Cupola','iss035e010551','Expedition 35 · Earth observation and robotics',[
  [49,44,'Nadir window','The central window looks down toward Earth. Crew members use it to observe weather and photograph the surface.'],
  [24,47,'Side windows','Six angled windows surround the main window and extend the field of view for visiting vehicle operations.'],
  [49,21,'Window structure','The frames hold multiple panes. External shutters protect the glass when closed.']]],
 ['ISS · Robotics','iss042e099123','Expedition 42 · January 2015',[
  [77,38,'Robotic arm','The station arm is visible outside the right window. The Cupola provides a direct view during robotic operations.'],
  [28,53,'Workstation','The Cupola contains one of two station robotics workstations. Camera feeds supplement the view outside.']]],
 ['ISS · Destiny','iss007e11800','Expedition 7 · August 2003',[
  [45,44,'Translation path','Crew float through this central passage between laboratory racks. There is no fixed floor in microgravity.'],
  [79,45,'Rack bays','Interchangeable racks support research hardware and station systems. Power, cooling and data connections serve the payloads.']]],
 ['Orion · Mockup','jsc2022e044982','Johnson Space Center · training mockup, May 2016',[
  [33,27,'Crew displays','The mockup represents the crew interface. Displays consolidate vehicle status and navigation information.'],
  [76,22,'Window','Orion windows give the crew external visual references for orientation.'],
  [40,76,'Cabin fittings','Ground mockups help teams assess reach and clearance inside the crew module.']]]
];
function Interior(){
  const [room,change]=useState(0),[spot,select]=useState(0),[zoom,setZoom]=useState(1);
  const [pan,setPan]=useState([0,0]),drag=useRef();
  const [,id,caption,spots]=rooms[room];
  const reset=()=>{setPan([0,0]);setZoom(1)};
  function magnify(z){setZoom(z);setPan(pan.map(x=>clamp(x,-(z-1)*50,(z-1)*50)))}
  return <div className="fs-inside">
    <div className="fs-line">
      <select aria-label="Cabin" value={room} onChange={e=>{change(+e.target.value);select(0);reset()}}>{rooms.map(([name],i)=><option key={name} value={i}>{name}</option>)}</select>
      <button disabled={zoom===1} onClick={()=>magnify(zoom-1)}>−</button>
      <button onClick={reset}>{zoom}× Reset</button><button disabled={zoom===4} onClick={()=>magnify(zoom+1)}>+</button>
    </div>
    <div className="fs-photo" onPointerDown={e=>{
      if(e.target.closest('button'))return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current=[e.clientX,e.clientY,...pan,e.currentTarget.clientWidth,e.currentTarget.clientHeight];
    }} onPointerMove={e=>{
      if(!drag.current||!e.currentTarget.hasPointerCapture(e.pointerId))return;
      const [x,y,a,b,w,h]=drag.current,cap=(zoom-1)*50;
      setPan([clamp(a+100*(e.clientX-x)/w,-cap,cap),clamp(b+100*(e.clientY-y)/h,-cap,cap)]);
    }} onLostPointerCapture={()=>{drag.current=null}}>
      <div style={{position:'relative',transform:'translate('+pan[0]+'%,'+pan[1]+'%) scale('+zoom+')'}}>
        <img draggable="false" alt={rooms[room][0]} src={'assets/interiors/'+id+'.jpg'}/>
        {spots.map(([x,y,n],i)=><button key={n} style={{left:x+'%',top:y+'%',transform:'translate(-50%,-50%) scale('+1/zoom+')'}} aria-label={n} aria-pressed={i===spot} onClick={()=>select(i)}>{i+1}</button>)}
      </div>
    </div>
    <div className="fs-line">{spots.map((v,i)=><button key={v[2]} aria-pressed={i===spot} onClick={()=>{select(i);reset()}}>{i+1} · {v[2]}</button>)}</div>
    <p>{spots[spot][3]}</p><small>{caption} · <a href={'https://images.nasa.gov/details/'+id} target="_blank" rel="noreferrer">NASA · {id}</a> · Zoom and drag photo</small>
  </div>;
}
function WindPanel({s,patch}){
  const [hour,seek]=useState(21),[current,latest]=useState(null),[live,choose]=useState(false);
  useEffect(()=>{
    const abort=new AbortController();
    async function load(){
      if(document.hidden)return;
      try{
        const res=await fetch('/api/wind',{signal:abort.signal});
        if(!res.ok)throw Error();
        const reading=await res.json();
        if(reading.speed>0&&reading.density>0)latest(reading);
      }catch{/* Always retain the dated historical record. */}
    }
    load();
    const timer=setInterval(load,300000);
    return ()=>{clearInterval(timer);abort.abort()};
  },[]);
  const [animate,run]=useState(false);
  useEffect(()=>{
    if(!animate||live||s.paused)return;
    const timer=setInterval(()=>{if(!document.hidden)seek(t=>(t+1)%storm.length)},1200);
    return ()=>clearInterval(timer);
  },[animate,live,s.paused]);
  const [speed,density,bz,pressure]=storm[hour];
  const sample=live&&current?current:{speed,density,bz,pressure,time:Date.UTC(2024,4,10,hour)};
  useEffect(()=>{patch({wind:sample})},[live,current,hour]);
  return <>
    <div className="fs-line">
      <button aria-pressed={!live} onClick={()=>choose(false)}>May 2024 storm</button>
      {!live&&<button aria-pressed={animate} onClick={()=>run(!animate)}>{animate?'Hold hour':'Replay 72h'}</button>}
      <button disabled={!current} aria-pressed={live} onClick={()=>choose(true)}>{current?'NOAA · Latest available':'NOAA unavailable'}</button>
      <button onClick={()=>patch({paused:!s.paused})}>{s.paused?'Play':'Pause'}</button>
    </div>
    {!live&&<input aria-label="Storm hour" type="range" min="0" max="71" value={hour} onChange={e=>{run(false);seek(+e.target.value)}}/>}
    <div className="fs-line"><b>{sample.speed} km/s</b><b>{sample.density} protons/cm³</b>
      {sample.bz!=null&&<b>Bz {sample.bz} nT</b>}<b>{(sample.pressure??(1.6726e-6*sample.density*sample.speed**2)).toFixed(2)} nPa</b>
    </div>
    <small>{clock.format(sample.time)} IST · {live?<a href="https://www.swpc.noaa.gov/products/real-time-solar-wind" target="_blank" rel="noreferrer">NOAA SWPC · {current.source}</a>:<a href="https://spdf.gsfc.nasa.gov/pub/data/omni/low_res_omni/omni2_2024.dat" target="_blank" rel="noreferrer">NASA OMNI · hourly</a>}</small>
    <small>Sunward side on right · higher proton pressure compresses the cavity. Illustrative flow and scale, independent of map time.</small>
  </>;
}

export function FlightPanel({settings:s,change,close}){
  const drag=useRef(),input=s.input;
  const patch=values=>change(prev=>prev?{...prev,...values}:prev);
  useEffect(()=>{
    const clear=()=>input.keys.clear();
    const key=e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return}
      const k=e.key.toLowerCase();
      if(s.mode!==1||e.ctrlKey||e.altKey||e.metaKey||!['w','a','s','d','q','e','shift'].includes(k))return;
      e.preventDefault();
      if(e.type==='keydown')input.keys.add(k);else input.keys.delete(k);
    };
    window.addEventListener('keydown',key,true);
    window.addEventListener('keyup',key,true);
    window.addEventListener('blur',clear);
    return ()=>{window.removeEventListener('keydown',key,true);window.removeEventListener('keyup',key,true);window.removeEventListener('blur',clear);clear()};
  },[s.mode]);
  const target=k=><select aria-label={k==='a'?'Primary planet':'Second planet'} value={s[k]} onChange={e=>patch({[k]:e.target.value})}>
    {planets.map(name=><option key={name}>{name}</option>)}</select>;
  const reset=()=>{input.zoom=[1,1];input.angles=[[0,0],[0,0]];patch({reset:s.reset+1})};
  function each(i,fn){fn(i);if(s.linked)fn(1-i)}
  const pad=i=><div className="fs-pad" key={i} onPointerDown={e=>{
    e.currentTarget.setPointerCapture(e.pointerId);drag.current=[e.clientX,e.clientY];
  }} onLostPointerCapture={()=>{drag.current=null}} onPointerMove={e=>{
    if(!drag.current||!e.currentTarget.hasPointerCapture(e.pointerId))return;
    const dx=(e.clientX-drag.current[0])*.006,dy=(e.clientY-drag.current[1])*.006;
    drag.current=[e.clientX,e.clientY];
    if(s.mode===1){input.yaw-=dx;input.pitch=clamp(input.pitch-dy,-1.54,1.54)}
    if(s.mode===3)each(i,j=>{input.angles[j][0]-=dx;input.angles[j][1]=clamp(input.angles[j][1]+dy,-1.45,1.45)});
  }} onWheel={e=>{if(s.mode===3)each(i,j=>input.zoom[j]=clamp(input.zoom[j]*Math.exp(-e.deltaY*.001),.6,2.2))}}>
    {s.mode===3&&<div className="fs-line" onPointerDown={e=>e.stopPropagation()}>{target(i?'b':'a')}{[.83,1.2].map(f=><button key={f} onClick={()=>each(i,j=>input.zoom[j]=clamp(input.zoom[j]*f,.6,2.2))}>{f<1?'−':'+'}</button>)}</div>}
  </div>;
  return <section className="fs-shell" aria-label="Flight studio">
    <style>{css}</style>
    <div className="fs-views">{pad(0)}{s.mode===3&&pad(1)}</div>
    <header className="fs-line">
      <select aria-label="Studio mode" value={s.mode} onChange={e=>patch({mode:+e.target.value,paused:false,speed:1})}>{modes.map((name,i)=><option key={name} value={i}>{name}</option>)}</select>
      <button onClick={close}>Exit ✕</button>
    </header>
    {s.mode===4?<Interior/>:<div className="fs-panel">
      {s.mode===0?<WindPanel s={s} patch={patch}/>:<>
      <div className="fs-line">
        {s.mode!==3&&target('a')}
        {s.mode===2&&<><select aria-label="Camera shot" value={s.shot} onChange={e=>patch({shot:e.target.value})}>{['Flyby','Orbit','Approach'].map(n=><option key={n}>{n}</option>)}</select>
          <button onClick={()=>patch({paused:!s.paused})}>{s.paused?'Play':'Pause'}</button></>}
        {s.mode===3?<button aria-pressed={s.linked} onClick={()=>patch({linked:!s.linked})}>{s.linked?'Linked controls':'Link controls'}</button>:
          <select aria-label="Motion speed" value={s.speed} onChange={e=>patch({speed:+e.target.value})}>{(s.mode===1?[.05,.25,1,4,12]:[.25,.5,1,2]).map(n=><option key={n} value={n}>{n}×</option>)}</select>}
        <button onClick={reset}>Reset</button>
      </div>
      {s.mode===1&&<div className="fs-line">{['a','w','s','d','q','e'].map((k,i)=><button key={k} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);input.keys.add(k)}} onLostPointerCapture={()=>input.keys.delete(k)}>{['←','Forward','Back','→','Down','Up'][i]}</button>)}</div>}
      <small>{s.mode===1?'Drag to look · WASD move · Q/E vertical · Shift boost · planet-relative':s.mode===2?'Camera path only · speeds are artistic':'Drag each view to rotate · independent zoom'} · True distances</small>
      </>}
    </div>}
  </section>;
}

const css=`
#solar-flight-viewer .fly-hud-root:has(.fs-shell)>:not(.fs-shell,.fly-canvas){display:none!important}
body:has(.fs-shell) #orbit-language{bottom:auto;top:85px;right:8px}
#solar-flight-viewer .fs-shell{position:absolute;inset:0;z-index:9;overflow:hidden;isolation:isolate;color:#ecf4ff;font:14px/1.45 system-ui;color-scheme:dark}
.fs-shell .fs-line{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px}
.fs-shell :is(header,.fs-panel,.fs-pad>.fs-line){position:absolute;background:rgba(6,9,13,.8);backdrop-filter:blur(14px);border:1px solid #ffffff29;border-radius:16px;padding:8px;left:50%;transform:translateX(-50%);width:max-content;max-width:94%;box-sizing:border-box}
.fs-shell header{top:12px}
.fs-shell .fs-panel{bottom:19px;max-height:38%;overflow:auto;max-width:min(95%,620px);padding:12px}
.fs-shell .fs-views{display:flex;position:absolute;inset:0}
.fs-shell .fs-pad{flex:1;position:relative;touch-action:none;cursor:grab}
.fs-shell .fs-pad+.fs-pad{border-left:1px solid #ffffff47}
.fs-shell .fs-pad>.fs-line{top:76px}
.fs-shell :is(button,select){background:#ffffff0d;border:1px solid #ffffff29;color:#eef7ff;cursor:pointer;border-radius:10px;padding:8px 11px;font:500 13px system-ui;touch-action:none;user-select:none}
.fs-shell option{background:#11151a}
.fs-shell button:is(:hover,:active,[aria-pressed=true]){background:#154353;border-color:#70c9e1}
.fs-shell button:disabled{opacity:.52}
.fs-shell small,.fs-shell p{display:block;text-align:center;color:#bdcbd6;margin:6px 0 0;font-size:12px}
.fs-shell a,.fs-shell b{color:#93e5ed}
.fs-shell input{width:100%;accent-color:#81dae5;margin:9px 0}
.fs-shell .fs-panel .fs-line+.fs-line{margin-top:7px}
.fs-shell .fs-inside{position:absolute;inset:0;z-index:-1;background:#050709;padding:76px 12px 40px;overflow:auto}
.fs-shell .fs-photo{max-width:min(95%,78dvh,920px);margin:12px auto;overflow:hidden;border-radius:14px;touch-action:none;cursor:grab}
.fs-shell .fs-photo img{display:block;width:100%;user-select:none}
.fs-shell .fs-photo button{position:absolute;border-radius:50%;width:32px;height:32px;padding:0;background:#102433ed;border:2px solid #80ebff}
.fs-shell .fs-photo button[aria-pressed=true]{color:black;background:#ffbe76;border-color:white}
@media(max-width:649px){
 .fs-shell .fs-views{flex-direction:column}
 .fs-shell .fs-pad+.fs-pad{border:0;border-top:1px solid #ffffff47}
 .fs-shell .fs-pad+.fs-pad>.fs-line{top:4px}
 .fs-shell :is(button,select){padding:7px;font-size:12px}
 .fs-shell header{top:4px}
 .fs-shell .fs-pad>.fs-line{top:59px;padding:3px}
 .fs-shell .fs-panel{bottom:14px;padding:7px;max-height:35%}
 .fs-shell .fs-panel small{font-size:11px}
}
`;
