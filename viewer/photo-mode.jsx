import React, {useEffect, useRef, useState} from 'react';
import {addAfterEffect} from '@react-three/fiber';

function crop(width,height,shape) {
  if (shape==='Full') return {x:0,y:0,width,height};
  const [a,b]=shape.split(':').map(Number);
  const units=Math.floor(Math.min(width/a,height/b));
  return {x:Math.floor((width-units*a)/2),y:Math.floor((height-units*b)/2),width:units*a,height:units*b};
}

// Capture one completed WebGL frame before the browser clears its drawing
// buffer. No permanent preserveDrawingBuffer, second renderer or upscaling.
function encode(canvas,shape) {
  const box=crop(canvas.width,canvas.height,shape);
  if(!box.width || !box.height) throw Error('Empty frame');
  let image=canvas;
  if (shape!=='Full') {
    image=document.createElement('canvas');
    image.width=box.width;
    image.height=box.height;
    image.getContext('2d',{alpha:false}).drawImage(canvas,-box.x,-box.y);
  }
  return new Promise((resolve,reject)=>{
    image.toBlob(blob=>blob?resolve(blob):reject(Error('PNG unavailable')),'image/png');
  });
}

export function PhotoMode({target, name, motion, paths, onPaths, close}) {
  const [shape,setShape]=useState('Full');
  const [grid,setGrid]=useState(false);
  const [ev,setEv]=useState(0);
  const [size,setSize]=useState([0,0]);
  const [saving,setSaving]=useState(false);
  const [status,setStatus]=useState('');
  const job=useRef(null);
  const closeButton=useRef();
  useEffect(()=>{
    const canvas=target.current.querySelector('canvas');
    if (!canvas) return;
    const resize=()=>{
      if(canvas.width && canvas.height) setSize([canvas.width,canvas.height]);
    };
    resize();
    const observer=new MutationObserver(resize);
    observer.observe(canvas,{attributes:true,attributeFilter:['width','height']});
    const previous=document.activeElement;
    closeButton.current?.focus({preventScroll:true});
    return ()=>{
      observer.disconnect();
      job.current?.cancel();
      job.current=null;
      motion.current.ev=0;
      if(previous?.isConnected)previous.focus?.({preventScroll:true});
    };
  },[target,motion]);

  function capture(){
    if(job.current)return;
    const canvas=target.current.querySelector('canvas');
    if(!canvas || !canvas.width)return;
    setSaving(true);
    setStatus('');
    function fail(){
      if (job.current!==ticket)return;
      ticket.cancel();
      job.current=null;
      setStatus('Could not save. Try again with the map visible.');
      setSaving(false);
    }
    const remove=addAfterEffect(async()=>{
      remove();
      try {
        const stamp=motion.current.date.current.toISOString().slice(0,10);
        const blob=await encode(canvas,shape);
        if(job.current!==ticket)return;
        const url=URL.createObjectURL(blob);
        const link=document.createElement('a');
        link.href=url;
        link.download='ORBIT-'+name.replace(/[^a-z0-9]+/gi,'-')+'-'+stamp+'.png';
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(()=>URL.revokeObjectURL(url),10000);
        clearTimeout(timer);
        setStatus('PNG ready');
        job.current=null;
        setSaving(false);
      } catch {fail();}
    });
    const timer=setTimeout(fail,10000);
    const ticket={cancel:()=>{clearTimeout(timer);remove();}};
    job.current=ticket;
  }
  const [w,h]=size;
  const box=crop(w,h,shape);
  return <section className="orbit-photo" aria-label="Photo mode">
    {w>0 && h>0 && <div className="photo-frame" data-grid={grid}
      style={{left:100*box.x/w+'%',top:100*box.y/h+'%',width:100*box.width/w+'%',height:100*box.height/h+'%'}}/>}
    <div className="photo-top">
      <div><strong>Photo mode</strong><span>{name} · {box.width} × {box.height}</span></div>
      <button type="button" ref={closeButton} onClick={close} aria-label="Exit photo mode">Done</button>
    </div>
    <div className="photo-dock">
      <div className="photo-row">
        <select aria-label="Photo aspect ratio" value={shape} disabled={saving} onChange={e=>{setShape(e.target.value);setStatus('');}}>
          {['Full','16:9','1:1','4:5','9:16'].map(r=><option key={r}>{r}</option>)}
        </select>
        <button type="button" aria-pressed={grid} onClick={()=>setGrid(!grid)}>Grid</button>
        <button type="button" aria-pressed={paths} onClick={()=>onPaths(!paths)} disabled={saving}>Paths</button>
      </div>
      <div className="photo-row">
        <label>EV <input type="range" aria-label="Exposure compensation" min="-2" max="2" step=".25" value={ev}
          onChange={e=>{motion.current.ev=+e.target.value;setEv(+e.target.value);}}/>
          <output>{ev>0?'+':''}{ev}</output>
        </label>
        <button type="button" className="photo-shutter" onClick={capture} disabled={saving || !w}>{saving?'Saving…':'Save PNG'}</button>
      </div>
      <span className="photo-status" role="status">{status}</span>
    </div>
  </section>;
}
