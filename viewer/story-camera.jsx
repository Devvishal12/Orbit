import React,{useEffect,useRef,useState} from 'react';
import * as T from 'three';

function controls(state){
 return state.manualCamera??={
  yaw:0,pitch:0,x:0,y:0,zoom:1,track:0,
  aim:new T.Vector3(),offset:new T.Vector3(),rotation:new T.Euler(0,0,0,'YXZ'),
  smoothZoom:1,turn:new T.Quaternion()
 };
}

// Apply offsets after the cinematic rig so playback and pauses both allow navigation.
export function steer(state,camera,anchor,targets,dt){
 const c=controls(state);
 const distance=camera.position.distanceTo(anchor);
 const selected=targets[c.track-1];
 const focus=selected?.visible?selected.position:anchor;
 const ease=1-Math.exp(-12*Math.min(dt,.2));
 c.smoothZoom+=(c.zoom-c.smoothZoom)*ease;
 if(!c.initialized){c.aim.copy(anchor);c.initialized=true}
 if(selected?.visible)c.aim.copy(focus);
 else c.aim.copy(anchor);
 c.turn.setFromEuler(c.rotation.set(c.pitch,c.yaw,0));
 camera.quaternion.multiply(c.turn);
 const range=selected?.visible?camera.position.distanceTo(focus):distance;
 c.offset.set(c.x,c.y,1).multiplyScalar(range/c.smoothZoom).applyQuaternion(camera.quaternion);
 camera.position.copy(c.aim).add(c.offset);
 camera.updateMatrixWorld();
}
export function MouseCamera({state,names}){
 const bar=useRef();
 const [,refresh]=useState(0);
 const c=controls(state);
 useEffect(()=>{
  const root=bar.current.closest('.flight-story');
  const abort=new AbortController();
  let drag;
  const listen=(name,fn)=>root.addEventListener(name,fn,{signal:abort.signal,passive:false});
  const blocked=e=>e.target.closest('article,aside,button,select,input,section,a,summary,.mouse-camera');
  listen('pointerdown',e=>{
   if(blocked(e))return;
   root.setPointerCapture(e.pointerId);
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,pan:e.button!==0||e.shiftKey};
   e.preventDefault();
  });
  listen('pointermove',e=>{
   if(!drag||drag.id!==e.pointerId)return;
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   drag.x=e.clientX;drag.y=e.clientY;
   if(drag.pan){c.x-=dx/innerHeight;c.y+=dy/innerHeight}
   else {c.yaw-=dx*.006;c.pitch-=dy*.006}
  });
  listen('lostpointercapture',()=>{drag=null});
  listen('contextmenu',e=>{if(!blocked(e))e.preventDefault()});
  listen('wheel',e=>{
   if(blocked(e))return;
   e.preventDefault();e.stopPropagation();
   c.zoom=T.MathUtils.clamp(c.zoom*Math.exp(-e.deltaY*(e.deltaMode?.035:.0015)),.2,12);
  });
  return ()=>abort.abort();
 },[state]);
 function select(track){
  if(track&&state.ice&&![3,5,6,7].includes(state.index))state.go(3);
  Object.assign(c,{track,x:0,y:0,zoom:track?1.55:1,yaw:0,pitch:0});
  if(!track&&state.zoom)state.zoom=1;
  refresh(n=>n+1);
 }
 return <div className="mouse-camera" ref={bar}>
 <style>{`
 .mouse-camera{position:absolute;right:1.5%;top:12%;z-index:6;display:flex;gap:5px;align-items:center}
 #solar-flight-viewer .mouse-camera :is(button,select){background:#101720e8!important;color:#fff!important;border:1px solid #ffffff38!important;padding:6px;font:12px system-ui;border-radius:6px}
 .flight-story:has(.mouse-camera){cursor:grab}
 .flight-story:has(.mouse-camera):active{cursor:grabbing}
 .mouse-camera small{font:11px system-ui;color:#c3cbd9}
 @media(max-width:960px){.mouse-camera small{display:none}.mouse-camera{top:15%}}
 `}</style>
 <small>Drag to orbit · Right drag to pan · Scroll to zoom</small>
 <select aria-label="Track spacecraft" value={c.track} onChange={e=>select(+e.target.value)}>
 <option value="0">Scene</option>{names.map((name,i)=><option key={name} value={i+1}>Track {name}</option>)}
 </select><button onClick={()=>select(0)}>Reset view</button></div>
}
