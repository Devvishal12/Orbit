import React, {useEffect, useRef, useState, useMemo} from 'react';
import {Vector3} from 'three';
import {observerAxes, au} from './ephemeris.mjs';

// NASA/JPL Horizons VECTORS, geometric, ECLIPJ2000, UT, km and km/s.
// -31/-32 relative to Sun (cruise) or 599 (fly); 599 relative to Sun;
// Sun and 301 relative to 399 for eclipses. First column is Unix seconds.
const V = (x,y,z) => new Vector3(x,y,z);
const vec = row => V(row[1],row[2],row[3]);
const stamp = s => Date.parse(s+'Z')/1000;
const fmt = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const clock = t => fmt.format(t*1000)+' IST';
const km = x => Math.round(x).toLocaleString('en-US')+' km';
const speed = v => v.length().toFixed(2)+' km/s';
const voyage = 'https://science.nasa.gov/mission/voyager/';
const eclipse = 'https://science.nasa.gov/eclipses/';
const events = [
 ['v1','Voyager 1','1979-03-05T12:05',[['Jupiter','1979-03-05T12:05'],['Saturn','1980-11-12T23:46']]],
 ['v2','Voyager 2','1979-07-09T22:29',[['Jupiter','1979-07-09T22:29'],['Saturn','1981-08-26T03:24'],['Uranus','1986-01-24T17:59'],['Neptune','1989-08-25T03:56']]],
 ['solar','Total solar · 2024','2024-04-08T18:17'],
 ['ring','Annular solar · 2023','2023-10-14T18:00'],
 ['lunar','Total lunar · 2025','2025-03-14T06:59'],
 ['red','Total lunar · 2022','2022-11-08T10:59']
];
const modes=['Mission replay','Gravity assist','Spacecraft POV','Eclipses'];
// Cubic Hermite interpolation preserves the measured velocity at each knot.
function state(rows,t){
  let lo=0,hi=rows.length-1;
  while(hi-lo>1){
    const i=(lo+hi)>>1;
    if(rows[i][0]<=t)lo=i;else hi=i;
  }
  const a=rows[lo], b=rows[hi], h=b[0]-a[0], u=Math.min(1,Math.max(0,(t-a[0])/h));
  const delta=vec(b).sub(vec(a)), va=V(...a.slice(4)), vb=V(...b.slice(4));
  return {
    p:vec(a).addScaledVector(delta,u*u*(3-2*u)).addScaledVector(va,h*u*(1-u)**2).addScaledVector(vb,h*u*u*(u-1)),
    v:delta.multiplyScalar(6*u*(1-u)/h).addScaledVector(va,1-4*u+3*u*u).addScaledVector(vb,3*u*u-2*u)
  };
}
// Global solar contacts and lunar contacts on spherical bodies, not local circumstances.
function phase(rows,solar,t,lunar){
  const moon=state(rows,t).p, sun=state(solar,t).p;
  const shadow=lunar?sun.negate():moon.clone().sub(sun);
  const d=shadow.length(),axis=shadow.normalize();
  const target=lunar?moon:moon.negate();
  const h=target.dot(axis),r=target.addScaledVector(axis,-h).length();
  const occ=lunar?6371:1737.4,body=lunar?1737.4:6371;
  const pen=occ+(695700+occ)*h/d,umb=occ-(695700-occ)*h/d;
  if(h<=0||r>pen+body)return 0;
  if(!lunar)return r<body?3:1;
  return r>umb+body?1:r>umb-body?2:3;
}
function contacts(rows,solar,mid,lunar){
  const marks=[['Maximum',mid]];
  for(const sign of [-1,1]){
    let previous=3;
    for(let step=30;step<=14400;step+=30){
      const t=mid+sign*step;
      const next=phase(rows,solar,t,lunar);
      if(next!==previous){
        const name=previous===3?(lunar?'Total':'Central'):previous===2?'Umbral':lunar?'Penumbral':'Partial';
        marks.push([name+(sign<0?' start':' end'),sign<0?t+30:t]);
        previous=next;
        if(!next)break;
      }
    }
  }
  return marks.sort((a,b)=>a[1]-b[1]);
}
function segment(data,index,mode){
  const [id,title,peak,stops]=events[index], mid=stamp(peak);
  const rows=data[id+(mode===0?'':mode===3?'moon':'fly')];
  const span=mode===3?14400:mode?172800:0;
  const start=span?mid-span:rows[0][0],end=span?mid+span:rows.at(-1)[0];
  const marks=mode===0?[['Departure',start],...stops.map(([s,t])=>[s,stamp(t)])]:
    mode===3?contacts(rows,data[id+'sun'],mid,index>=4):
      [['Inbound',start],['Closest',mid],['Outbound',end]];
  return {id,title,rows,start,end,mid,marks,solar:data[id+'sun'],mode,index};
}
function Track({clip,t}){
  const {rows,start,end,marks,mode}=clip;
  const {p,v}=state(rows,t);
  const assist=mode===1;
  const span=end-start;
  const chart=useMemo(()=>{
    const points=Array.from({length:401},(_,i)=>state(rows,start+span*i/400).p);
    const xs=points.map(a=>a.x),ys=points.map(a=>a.y);
    const left=Math.min(0,...xs),right=Math.max(0,...xs),bottom=Math.min(0,...ys),top=Math.max(0,...ys);
    const scale=Math.min(294/(right-left),252/(top-bottom));
    const xy=a=>[(a.x-(left+right)/2)*scale,((top+bottom)/2-a.y)*scale];
    return {scale,xy,points:points.map(a=>xy(a).join(',')).join(' ')};
  },[clip]);
  const {xy,scale,points}=chart;
  const [x,y]=xy(p),[cx,cy]=xy(V(0,0,0));
  const heliocentric=a=>state(rows,a).v.add(state(clip.solar,a).v);
  const dv=assist?heliocentric(end).length()-heliocentric(start).length():0;
  return <>
    <svg viewBox="-192 -165 384 330" role="img" aria-label={assist?'Path relative to Jupiter':'Path relative to Sun'}>
      <defs><radialGradient id="rp-light"><stop stopColor="#fff"/><stop offset=".24" stopColor={assist?'#ffc9a2':'#ffbf52'}/><stop offset="1" stopColor="#ff9c31" stopOpacity="0"/></radialGradient></defs>
      <g transform={'translate('+cx+' '+cy+')'}>
      {[45,90,135,180,225,270].map(r=><circle key={r} r={r} fill="none" stroke="#ffffff1c" strokeDasharray="3 4"/>)}
      <circle r="16" fill="url(#rp-light)"/>
      <text x={cx>105?-10:10} textAnchor={cx>105?'end':'start'} y="17">{assist?'Jupiter':'Sun'}</text>
      </g>
      <polyline points={points} stroke="#dae7ff55" fill="none" strokeWidth="1.3"/>
      <polyline points={points.split(' ').slice(0,1+Math.floor((t-start)/span*400)).join(' ')+' '+x+','+y} stroke="#71e7fc" strokeWidth="1.6" fill="none"/>
      {marks.map(([name,time],i)=>{
        const [a,b]=xy(state(rows,time).p);
        return <g key={name} transform={'translate('+a+' '+b+')'}>
          <circle r="2.6" fill="#ffbc79"/>
          <text textAnchor={a>105?'end':'start'} x={a>105?-5:5} y={name==='Closest'||name==='Departure'?-12:i%2?14:-6}>{name}</text>
        </g>;
      })}
      <circle cx={x} cy={y} r="8" fill="#71e7fc33" stroke="#71e7fc"/>
      <circle cx={x} cy={y} r="3" fill="white"/>
    </svg>
    <div className="rp-stats">
      <b>{assist?km(p.length()):(p.length()/au).toFixed(3)+' AU'} <small>from {assist?'Jupiter':'Sun'} centre</small></b>
      <b>{speed(v)} <small>{assist?'Jupiter':'Sun'} relative</small></b>
      {assist&&<b>{speed(heliocentric(t))} <small>Sun relative</small></b>}
    </div>
    <p>{assist?'Sun-relative speed changes by '+(dv>=0?'+':'')+dv.toFixed(2)+' km/s across these 96 hours. Jupiter turns the trajectory as it moves around the Sun.':'Cruise from the day after launch through the final planetary encounter. Open Jupiter flyby to see the turn.'} Ecliptic projection · rings every {assist?km(45/scale):(45/scale/au).toFixed(1)+' AU'} · symbols enlarged.</p>
  </>;
}

// Orthographic surface samples. Geometry in km, camera pointed at the target.
const size=300;
function normals(){
  const list=[];
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=(i+.5)*2/size-1,y=1-(j+.5)*2/size,z=1-x*x-y*y;
    if(z>=0)list.push(4*(j*size+i),x,y,Math.sqrt(z));
  }
  return new Float32Array(list);
}
const ecliptic=([x,y,z])=>V(x,-z,y);
function paint(ctx,pixels,map,grid,body,t,eye,light,block){
  const axes=observerAxes(body,new Date(t*1000));
  const north=ecliptic(axes.north),zero=ecliptic(axes.greenwich),east=north.clone().cross(zero);
  const front=eye.clone().normalize(),right=north.clone().cross(front).normalize(),up=front.clone().cross(right);
  const radius=body==='Earth'?6371:body==='Moon'?1737.4:69911;
  const sun=light.clone().normalize(),out=pixels.data;
  // Project the penumbra and umbra along the Sun–occulter axis.
  const axis=block&&block.clone().sub(light),d=axis?.length();
  axis?.normalize();
  const occ=body==='Earth'?1737.4:6371;
  for(let i=0;i<grid.length;i+=4){
    const k=grid[i],a=grid[i+1],b=grid[i+2],c=grid[i+3];
    const x=right.x*a+up.x*b+front.x*c,y=right.y*a+up.y*b+front.y*c,z=right.z*a+up.z*b+front.z*c;
    const lon=Math.atan2(x*east.x+y*east.y+z*east.z,x*zero.x+y*zero.y+z*zero.z);
    const lat=Math.asin(Math.min(1,Math.max(-1,x*north.x+y*north.y+z*north.z)));
    const off=4*((Math.floor((.5+lon/(2*Math.PI))*1024)&1023)+1024*Math.min(511,Math.floor((.5-lat/Math.PI)*512)));
    const shade=.055+.945*Math.sqrt(Math.max(0,x*sun.x+y*sun.y+z*sun.z));
    let dark=0;
    if(block){
      const X=x*radius-block.x,Y=y*radius-block.y,Z=z*radius-block.z;
      const h=X*axis.x+Y*axis.y+Z*axis.z;
      if(h>0){
        const r=Math.sqrt(Math.max(0,X*X+Y*Y+Z*Z-h*h));
        const pen=occ+(695700+occ)*h/d,umb=occ-(695700-occ)*h/d;
        dark=Math.max(0,Math.min(1,(pen-r)/(pen-umb)));
        dark=dark*dark*(3-2*dark);
      }
    }
    const red=body==='Moon'?dark**3:0;
    out[k]=map[off]*shade*(1-.96*dark+.48*red);
    out[k+1]=map[off+1]*shade*(1-.96*dark+.105*red);
    out[k+2]=map[off+2]*shade*(1-.96*dark+.028*red);
    out[k+3]=255;
  }
  ctx.putImageData(pixels,0,0);
}
function Globe({clip,t}){
  const {rows,mode,solar,id}=clip;
  const pov=mode===2,lunar=id==='lunar'||id==='red';
  const body=pov?'Jupiter':lunar?'Moon':'Earth';
  const canvas=useRef(),grid=useMemo(normals,[]);
  const [texture,setTexture]=useState(null);
  const [wide,setWide]=useState(false);
  const {p,v}=state(rows,t),sun=state(solar,t).p;
  const eye=lunar?p.clone().negate():p;
  const light=pov?sun.negate():lunar?sun.sub(p):sun;
  const angle=pov?2*Math.asin(69911/p.length())*180/Math.PI:0;
  const stage=pov?'':(lunar?['Outside','Penumbral','Partial','Total']:['Outside','Partial','',id==='ring'?'Annular':'Total'])[phase(rows,solar,t,lunar)];
  useEffect(()=>{
    const image=new Image();
    image.onload=()=>{
      const temp=document.createElement('canvas');
      temp.width=1024;temp.height=512;
      const ctx=temp.getContext('2d');
      ctx.drawImage(image,0,0,1024,512);
      setTexture({body,map:ctx.getImageData(0,0,1024,512).data,pixels:ctx.createImageData(size,size)});
    };
    image.onerror=()=>setTexture({body,error:true});
    image.src=body==='Moon'?'lunar-map.webp':'assets/planet-textures/'+body.toLowerCase()+'.webp';
    return ()=>{image.onload=image.onerror=null};
  },[body]);
  useEffect(()=>{
    if(texture?.body===body&&texture.map)paint(canvas.current.getContext('2d'),texture.pixels,texture.map,grid,body,t,eye,light,pov?null:eye);
  },[texture,clip,t]);
  return <>
    <div className="rp-sphere">
      <canvas ref={canvas} aria-label={body+' seen from '+(pov?clip.title:lunar?'Earth':'the Moon')} width={size} height={size}
       style={{width:pov&&wide?100*Math.tan(angle*Math.PI/360)/Math.tan(Math.PI/12)+'%':'98%'}}/>
      {texture?.body!==body?'Loading surface…':texture.error?'Surface unavailable':''}
    </div>
    <div className="rp-stats">
      {!pov&&<b>{stage}<small>eclipse phase</small></b>}
      <b>{km(p.length())} <small>{pov?'to Jupiter centre':'Earth to Moon'}</small></b>
      {pov?<><b>{angle.toFixed(2)}° <small>apparent diameter</small></b>
        <button aria-pressed={wide} onClick={()=>setWide(!wide)}>{wide?'Fit Jupiter':'30° field'}</button></>:
        <b>{(v.length()).toFixed(3)} km/s <small>Moon relative to Earth</small></b>}
    </div>
    <p>{pov?'Looking toward Jupiter from '+clip.title+'. North up, orthographic globe. Camera pointing and cloud bands are illustrative.':
      lunar?'View from Earth. Earth blocks direct sunlight. The copper tint illustrates light filtered by our atmosphere.':
      'View from the Moon. The outer shadow is the penumbra. '+(id==='ring'?'The Moon is too distant to cover the entire Sun.':'Inside the small central umbra the Sun is fully covered.')}</p>
  </>;
}

function Player({data,close}){
  const [choice,choose]=useState([0,0]);
  const [index,mode]=choice;
  const clip=useMemo(()=>segment(data,index,mode),[data,choice]);
  const {start,end,mid,marks,title}=clip;
  const [t,seek]=useState(start),[running,play]=useState(false),[rate,setRate]=useState(1);

  function jump(time){
    play(false);seek(Math.min(end,Math.max(start,time)));
  }
  function change(i,m){
    const next=segment(data,i,m);
    choose([i,m]);play(false);
    seek(i===index&&[1,2].includes(mode)&&[1,2].includes(m)?t:m?next.mid:next.start);
  }
  useEffect(()=>{
    if(!running)return;
    const origin=performance.now(),base=t;
    let frame,last=-100;
    function tick(now){
      if(now-last>=40){
        last=now;
        const time=base+(now-origin)*(end-start)/45000*rate;
        seek(Math.min(end,time));
        if(time>=end){play(false);return}
      }
      frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[running,rate,clip]);
  return <>
    <header><strong>Event timeline</strong><button onClick={close} aria-label="Close replay">✕</button></header>
    <nav aria-label="Replay modes">{modes.map((name,m)=><button key={name} aria-pressed={mode===m}
      onClick={()=>change(m===3?Math.max(2,index):index>1?0:index,m)}>{name}</button>)}</nav>
    <div className="rp-select">
      <select aria-label="Historical event" value={index} onChange={e=>change(+e.target.value,mode)}>
        {events.map((e,i)=>(mode===3)===(i>1)&&<option key={e[0]} value={i}>{e[1]}{mode===0?' · '+(i?'1977–89':'1977–80'):mode===3?'':' · Jupiter'}</option>)}
      </select>
      <time>{clock(t)}</time>
    </div>
    <div className="rp-stage">
      {mode<2?<Track clip={clip} t={t}/>:<Globe clip={clip} t={t}/>}
    </div>
    <section className="rp-bar" aria-label="Replay timeline">
      <div className="rp-track">
        {marks.map(([label,time])=><i key={label} style={{left:100*(time-start)/(end-start)+'%'}}/>)}
        <input type="range" aria-label="Replay time" aria-valuetext={clock(t)} min={start} max={end} step="1" value={t} onChange={e=>jump(+e.target.value)}/>
      </div>
      <div className="rp-marks">{marks.map(([name,time])=><button key={name} title={clock(time)} aria-pressed={Math.abs(time-t)<1} onClick={()=>jump(time)}>{name}</button>)}</div>
      <div className="rp-row">
        <button aria-label="Restart replay" onClick={()=>jump(start)}>↺</button>
        <button className="rp-start" onClick={()=>{if(t>=end)seek(start);play(!running)}}>{running?'Pause':t>=end?'Replay':'Play'}</button>
        <select value={rate} aria-label="Replay speed" onChange={e=>setRate(+e.target.value)}>{[.25,.5,1,2,4].map(n=><option value={n} key={n}>{n}×</option>)}</select>
        {mode===0&&<button onClick={()=>change(index,1)}>Jupiter flyby</button>}
        {mode===1&&<button onClick={()=>change(index,2)}>View from probe</button>}
        {mode===2&&<button onClick={()=>change(index,1)}>Trajectory</button>}
      </div>
    </section>
    <details><summary>NASA / JPL · Sources &amp; accuracy</summary>
      <p><a href="https://ssd.jpl.nasa.gov/horizons/" target="_blank" rel="noreferrer">JPL Horizons</a> · <a href={mode===3?eclipse:voyage} target="_blank" rel="noreferrer">{mode===3?'NASA eclipses':title}</a></p>
      <p>Historical reconstruction, not live imagery. Geometric J2000 ecliptic vectors interpolated from position and velocity. {mode===3?'Geocentric Moon every 10 min and Sun every 30 min. Spherical shadow cones, approximate shading and times. Contacts sampled every 30 s; central means the shadow axis intersects Earth. No atmospheric or terrain correction. Not a local visibility forecast.':mode===0?'Sun-centred samples every 2–8 days, refined to hourly around encounters. Encounter markers are approximate. Use Gravity assist for higher resolution at Jupiter.':'Probe relative to Jupiter every 30 min and Jupiter relative to Sun every 6 h. Closest approach around '+clock(mid)+'.'} 1× covers this interval in 45 seconds.</p>
    </details>
  </>;
}
export function Replay({close}){
  const ref=useRef();
  const [data,setData]=useState(null),[attempt,retry]=useState(0);
  useEffect(()=>{
    const dialog=ref.current;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  useEffect(()=>{
    const controller=new AbortController();
    fetch('assets/replay-vectors.json',{signal:controller.signal}).then(r=>{
      if(!r.ok)throw Error();return r.json();
    }).then(setData).catch(()=>{if(!controller.signal.aborted)setData(false)});
    return ()=>controller.abort();
  },[attempt]);
  return <dialog ref={ref} aria-label="Mission and eclipse replay" onCancel={close} className="orbit-replay">
    <style>{styles}</style>
    {data?<Player data={data} close={close}/>:<header>{data===false?<button onClick={()=>{setData(null);retry(attempt+1)}}>Data unavailable · Retry</button>:'Loading NASA vectors…'}<button onClick={close}>Close</button></header>}
  </dialog>;
}
const styles=`
dialog.orbit-replay{position:fixed;inset:0;margin:auto;width:min(740px,96vw);max-width:96vw;max-height:95dvh;overflow:auto;overscroll-behavior:contain;box-sizing:border-box;padding:16px;border:1px solid #ffffff30;border-radius:20px;color:#f4f7fc;background:radial-gradient(ellipse at 50% 40%,#11171e,#050607 68%);font:14px/1.4 system-ui;color-scheme:dark}
.orbit-replay::backdrop{background:#000c}
.orbit-replay :is(header,nav,.rp-row,.rp-select,.rp-stats,.rp-marks){display:flex;align-items:center;justify-content:center;gap:6px;flex-wrap:wrap}
.orbit-replay :is(header,.rp-select){justify-content:space-between;margin-bottom:8px}
.orbit-replay header strong{font-size:19px}
.orbit-replay :is(button,select){cursor:pointer;background:#ffffff09;color:#e5edf5;border:1px solid #ffffff21;border-radius:12px;padding:7px 11px;font:500 13px system-ui;min-height:33px}
.orbit-replay option{background:#101419;color:white}
.orbit-replay :is(button:hover,button[aria-pressed=true],.rp-start){background:#173841;color:#a5f4ff;border-color:#63d8eb60}
.orbit-replay nav button{flex:1;white-space:nowrap}
.orbit-replay .rp-select{margin-top:10px}
.orbit-replay time{color:#cdd7df;font:12px monospace}
.orbit-replay :is(svg,.rp-sphere){display:grid;place-items:center;margin:auto;height:clamp(180px,38dvh,430px);width:100%}
.orbit-replay .rp-sphere{width:min(76vw,clamp(180px,38dvh,430px));position:relative}
.rp-sphere canvas{height:auto;position:absolute;filter:drop-shadow(0 0 9px #548fff29)}
.orbit-replay svg text{font:11px system-ui;fill:white;paint-order:stroke;stroke:black;stroke-width:3px}
.orbit-replay .rp-stats{gap:8px 22px;text-align:center;font-variant-numeric:tabular-nums}
.rp-stats small{display:block;font-weight:400;color:#a7bccb}
.orbit-replay p{color:#b4c0cb;font:12px/1.5 system-ui;margin:8px auto;text-align:center;max-width:600px}
.rp-bar{border-radius:16px;border:1px solid #ffffff20;padding:8px;background:#ffffff06}
.rp-track{position:relative;margin:0 10px}
.rp-track i{position:absolute;top:-3px;height:7px;width:2px;background:#ffc589;pointer-events:none}
.rp-track input{width:100%;margin:0;accent-color:#82e5f4;cursor:pointer;height:22px}
.orbit-replay .rp-marks button{font-size:12px;padding:4px 8px;min-height:28px;color:#ffd1a0}
.orbit-replay .rp-row{margin-top:6px}
.orbit-replay :is(summary,a){color:#92cdd8;font-size:12px;cursor:pointer}
.orbit-replay details{margin-top:9px;text-align:center}
@media(max-width:570px){
 dialog.orbit-replay{padding:10px}
 .orbit-replay :is(svg,.rp-sphere){height:min(30dvh,72vw)}
 .orbit-replay .rp-sphere{width:min(30dvh,72vw)}
 .orbit-replay .rp-marks{gap:3px}
 .orbit-replay nav{display:grid;grid-template-columns:1fr 1fr}
 .orbit-replay :is(button,select){font-size:12px;padding:5px 7px}
 .orbit-replay .rp-select{justify-content:center}
 .orbit-replay .rp-stats{font-size:12px;gap:6px 10px}
 .orbit-replay .rp-marks button{padding:3px 5px}
}
`;
