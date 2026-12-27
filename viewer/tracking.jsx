import React,{useEffect,useMemo,useState,useRef} from 'react';
import {au,day,distancesAt,measureDistance} from './ephemeris.mjs';

const labels=['Deep Space Network','Signal animation','Close approaches','Lagrange points','Orbital events'];
const stamp=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const clock=t=>stamp.format(t)+' IST';
const km=n=>Math.round(n).toLocaleString('en-US')+' km';
const jpl='https://ssd.jpl.nasa.gov/horizons/';
function source(href,text){return <a href={href} target="_blank" rel="noreferrer">{text}</a>}
function Read({name,children}){return <div><small>{name}</small><strong>{children}</strong></div>}
function useFeed(url,convert,interval){
  const [data,set]=useState(null),[failed,fail]=useState(false),[rev,retry]=useState(0);
  useEffect(()=>{
    let live=true,busy=false,controller;
    async function load(){
      if(busy||document.hidden)return;
      busy=true;
      controller=new AbortController();
      const abort=setTimeout(()=>controller.abort(),14000);
      try{
        const r=await fetch(url,{signal:controller.signal});
        if(!r.ok)throw Error();
        const value=convert(await r.json());
        if(live){set(value);fail(false)}
      }catch{if(live)fail(true)}
      finally{clearTimeout(abort);busy=false}
    }
    load();
    const timer=interval&&setInterval(load,interval);
    document.addEventListener('visibilitychange',load);
    return ()=>{live=false;controller?.abort();clearInterval(timer);document.removeEventListener('visibilitychange',load)};
  },[rev,url]);
  const message=failed?<p role="status">{data?'Refresh failed · showing last response':'Source unavailable'} <button onClick={()=>retry(x=>x+1)}>Retry</button></p>:!data?<p role="status">Loading observations…</p>:null;
  return {data,message,refresh:()=>retry(x=>x+1)};
}

function stations({xml}){
  const root=new DOMParser().parseFromString(xml,'application/xml').documentElement;
  const groups=[];
  for(const item of root.children){
    const a=k=>item.getAttribute(k);
    if(item.tagName==='station')groups.push({name:a('friendlyName'),time:+a('timeUTC'),dishes:[]});
    if(item.tagName!=='dish'||!groups.length)continue;
    const links=[...item.querySelectorAll('upSignal[active="true"],downSignal[active="true"]')].map(node=>({
      name:node.getAttribute('spacecraft'),up:node.tagName==='upSignal',rate:+node.getAttribute('dataRate'),band:node.getAttribute('band')
    }));
    groups.at(-1).dishes.push({name:a('name'),az:a('azimuthAngle'),el:a('elevationAngle'),activity:a('activity'),links});
  }
  if(!groups.length||groups.some(x=>!x.time))throw Error();
  return groups;
}
const codes={VGR1:'Voyager 1',VGR2:'Voyager 2',NHPC:'New Horizons',NH:'New Horizons',JWST:'James Webb',MRO:'Mars Reconnaissance Orbiter',STA:'STEREO A',SPP:'Parker Solar Probe',LRO:'Lunar Reconnaissance Orbiter',ORX:'OSIRIS-APEX',JNO:'Juno'};
function Network({signal}){
  const {data,message,refresh}=useFeed('/api/dsn',stations,30000);
  const [chosen,choose]=useState('');
  if(!data)return message;
  const group=data.find(g=>g.name===chosen)||data[0];
  return <>{message}
    <div className="td-grid">{data.map(g=><button key={g.name} aria-pressed={group===g} onClick={()=>choose(g.name)}>
      {g.name}<small>{g.dishes.filter(d=>d.links.length).length} / {g.dishes.length} dishes linked</small>
    </button>)}</div>
    <div className="td-row"><span>{Date.now()-group.time>120000?'Older snapshot':'Snapshot'} · {clock(group.time)}</span><button onClick={refresh}>Refresh</button></div>
    {group.dishes.map(d=><article key={d.name}>
      <div className="td-row"><strong>{d.name}</strong><span>{d.az!=null&&d.el!=null?'Az '+d.az+'° · El '+d.el+'°':''}</span></div>
      <small>{d.activity||'No activity reported'}</small>
      {!d.links.length&&<p>No active link reported</p>}
      {d.links.map((l,i)=><div key={i} className="td-row">
        <b>{l.up?'↑ Uplink':'↓ Downlink'} · {codes[l.name]||l.name}</b>
        <span>{l.band||'—'} band · {l.rate>0?l.rate.toLocaleString('en-US')+' bit/s':'rate unavailable'}</span>
      </div>)}
      {[...new Set(d.links.map(l=>codes[l.name]))].filter(n=>['James Webb','Voyager 1','Voyager 2','New Horizons'].includes(n)).map(n=><button key={n} onClick={()=>signal(n)}>Model signal · {n}</button>)}
    </article>)}
    <p>{source('https://eyes.nasa.gov/dsn/dsn.html','NASA DSN Now')} · Checks every 30 seconds while visible. Activity and data rates are reported by NASA. No commands are sent.</p>
  </>;
}
const duration=seconds=>{
  const s=Math.round(seconds*10)/10;
  return [s>=3600?Math.floor(s/3600)+'h':'',s>=60?Math.floor(s/60)%60+'m':'',(s%60).toFixed(1)+'s'].filter(Boolean).join(' ');
};
const first=Date.UTC(2025,0,1);
function Signal({initial,date}){
  const {data,message}=useFeed('assets/signal-ranges.json',x=>x);
  const [name,setName]=useState(initial),[time,setTime]=useState(date);
  const [progress,move]=useState(0),[playing,play]=useState(false),[real,switchMode]=useState(false);
  const rows=data?.[name],dayIndex=(time-first)/day,low=Math.floor(dayIndex);
  const range=rows&&dayIndex>=0&&dayIndex<=rows.length-1?rows[low]+((rows[low+1]??rows[low])-rows[low])*(dayIndex-low):0;
  const seconds=range/299792.458;
  const period=real?seconds*2000:12000;
  useEffect(()=>{
    if(!playing||!period)return;
    let frame;
    const start=performance.now()-progress*period;
    function tick(now){
      const p=Math.min(1,(now-start)/period);
      move(p);
      if(p===1)play(false);else frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[playing,period,real]);
  function reset(){play(false);move(0)}
  if(!data)return message;
  const x=50+320*(1-Math.abs(2*progress-1));
  return <>{message}
    <div className="td-row"><select aria-label="Signal destination" value={name} onChange={e=>{reset();setName(e.target.value)}}>{Object.keys(data).map(n=><option key={n}>{n}</option>)}</select>
      <button onClick={()=>{reset();setTime(Date.now())}}>Use now</button>
      <button onClick={()=>{reset();setTime(first)}}>2025 sample</button></div>
    <p>Send time · {clock(time)}</p>
    {!range?<p>Choose a time within the January 2025 – January 2030 sample window.</p>:<>
      <svg viewBox="0 0 420 118" role="img" aria-label={'Radio pulse between Earth and '+name}>
        <path d="M50 50H370" stroke="#597588" strokeDasharray="4 4"/>
        <path d={'M'+(progress<.5?50:370)+' 50H'+x} stroke="#74efff" strokeWidth="2"/>
        <circle cx="50" cy="50" r="17" fill="#2783cc"/><circle cx="370" cy="50" r="11" fill="#fbb777"/>
        <circle cx={x} cy="50" r="9" fill="#81efff44"/><circle cx={x} cy="50" r="4" fill="#fff"/>
        <text x="50" y="90">Earth</text><text x="370" y="90">{name}</text>
        <text x="210" y="34">{progress===1?'Reply received':progress<.5?'Outbound →':'← Return'}</text>
        <text x="210" y="83">{duration(progress*2*seconds)}</text>
      </svg>
      <div className="td-row"><button onClick={()=>{if(progress>=1)move(0);play(!playing)}}>{playing?'Pause':progress?'Resume / replay':'Send pulse'}</button>
        <button onClick={reset}>Reset</button><button aria-pressed={real} onClick={()=>switchMode(!real)}>{real?'Real time':'12 s demo'}</button></div>
      <input type="range" aria-label="Pulse travel" min="0" max="1" step=".001" value={progress} onChange={e=>{play(false);move(+e.target.value)}}/>
      <div className="td-grid"><Read name="Range">{km(range)}</Read><Read name="One way">{duration(seconds)}</Read><Read name="Round trip">{duration(2*seconds)}</Read></div>
      <p>Arrival ≈ {clock(time+seconds*1000)} · Immediate reply ≈ {clock(time+seconds*2000)}</p>
      <p>{source(jpl,'JPL Horizons')} · Interpolated daily geocentric range at send time ÷ 299,792.458 km/s. Fixed distance illustration, no processing delay or antenna scheduling.</p>
    </>}
  </>;
}

const ld=384400;
function Approaches(){
  const {data,message,refresh}=useFeed('/api/encounters',x=>{
    if(!Array.isArray(x.passes))throw Error();
    // The shared API carries CAD's Julian ephemeris time converted to milliseconds.
    // TDB - UTC is approximately 69.184 seconds at the current leap-second count.
    return {...x,passes:x.passes.map(a=>({...a,time:a.time-69184}))};
  },900000);
  const [search,type]=useState(''),[days,span]=useState(91),[sort,order]=useState('Soonest');
  const [max,limit]=useState(20),[count,more]=useState(8);
  if(!data)return message;
  const now=Date.now();
  const list=data.passes.filter(a=>a.time>=now&&a.time<now+days*day&&a.km<=max*ld&&a.des.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a,b)=>sort==='Nearest'?a.km-b.km:sort==='Fastest'?b.speed-a.speed:a.time-b.time);
  return <>{message}
    <div className="td-row">
      <input type="search" placeholder="Find designation" aria-label="Asteroid designation" value={search} onChange={e=>type(e.target.value)}/>
      <select aria-label="Forecast window" value={days} onChange={e=>span(+e.target.value)}>{[7,30,91].map(n=><option key={n} value={n}>{n} days</option>)}</select>
      <select aria-label="Maximum distance" value={max} onChange={e=>limit(+e.target.value)}>{[1,5,10,20].map(n=><option key={n} value={n}>{n===20?'All distances':'≤ '+n+' LD'}</option>)}</select>
      <select aria-label="Approach order" value={sort} onChange={e=>order(e.target.value)}>{['Soonest','Nearest','Fastest'].map(k=><option key={k}>{k}</option>)}</select>
    </div>
    <div className="td-row"><small>{list.length} passes · Checked {clock(data.checked)}</small><button onClick={refresh}>Refresh</button></div>
    <p>{source('https://ssd-api.jpl.nasa.gov/doc/cad.html','JPL close approaches')} · Earth-centred, within 0.05 AU. 1 LD = 384,400 km. Bars run from Earth (left) to 0.05 AU (right). A close approach alone does not imply impact risk.</p>
    {!list.length&&<p>No matching passes in the current feed. Try a wider filter.</p>}
    {list.slice(0,count).map(a=><article key={a.des+a.time}>
      <div className="td-row"><strong>{a.des}</strong><span>{clock(a.time)}</span></div>
      <div className="td-row"><b>{km(a.km)} · {(a.km/ld).toFixed(2)} LD</b><span>{a.speed.toFixed(2)} km/s</span></div>
      <div className="td-distance" title="Linear distance from Earth to 0.05 AU"><i style={{left:100*a.km/(.05*au)+'%'}}/></div>
      <details><summary>Approach details</summary>
        <p>Diameter · {+a.diameter>0?Math.round(a.diameter*1000)+' m':'not reported'} · Timing uncertainty (3σ, days_hours:minutes) · {a.sigma||'unknown'}.</p>
        {source('https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr='+encodeURIComponent(a.des),'JPL orbit record')}
      </details>
    </article>)}
    {list.length>count&&<button onClick={()=>more(count+12)}>Show more</button>}
  </>;
}

// Circular restricted three-body problem. Coordinates measured from the primary.
function equilibria(mu){
  function root(lo,hi){
    for(let i=0;i<55;i++){
      const x=(lo+hi)/2;
      const f=x-mu-(1-mu)*x/Math.abs(x)**3-mu*(x-1)/Math.abs(x-1)**3;
      if(f>0)hi=x;else lo=x;
    }
    return (hi+lo)/2;
  }
  return [[root(0,1),0],[root(1,2),0],[root(-2,0),0],[.5,Math.sqrt(.75)],[.5,-Math.sqrt(.75)]];
}
const explanations=[
 'Between the two bodies. SOHO uses the Sun–Earth L1 region for solar observations.',
 'Beyond the smaller body. Webb follows a halo orbit around Sun–Earth L2, with its sunshield facing the Sun.',
 'Across the primary, opposite the smaller body. The primary can obstruct a direct line of sight.',
 'Leads the smaller body by 60°. Objects can librate around this triangular point.',
 'Trails the smaller body by 60°. Like L4, it is a possible home for Trojan objects.'
];
function Balance({date}){
  const [moon,change]=useState(false),[id,select]=useState(1);
  const primary=moon?'Earth':'Sun',secondary=moon?'Moon':'Earth';
  const distances=useMemo(()=>distancesAt(new Date(date)),[date]);
  const distance=measureDistance(distances,primary,secondary).distanceKm;
  const m=moon?4902.800118:398600.435507,M=moon?398600.435507:132712440041.28;
  const points=equilibria(m/(M+m)),[x,y]=points[id];
  const sx=[245,353,32,210,210],sy=[108,108,108,28,188];
  return <>
    <div className="td-row">{[false,true].map(v=><button key={String(v)} aria-pressed={v===moon} onClick={()=>change(v)}>{v?'Earth – Moon':'Sun – Earth'}</button>)}</div>
    <svg viewBox="0 0 396 220" aria-label="Rotating reference frame, schematic">
      <circle cx="157" cy="108" r="125" fill="none" stroke="#52697a" strokeDasharray="3 6"/>
      <path d="M32 108H353 M157 108L210 28L282 108L210 188Z" stroke="#678397" strokeDasharray="4 4" fill="none"/>
      <circle cx="157" cy="108" r="15" fill={moon?'#439ada':'#ffbc68'}/><text x="157" y="140">{primary}</text>
      <circle cx="282" cy="108" r="9" fill={moon?'#bbc2c9':'#439ada'}/><text x="282" y="137">{secondary}</text>
      {sx.map((u,i)=><g key={i} style={{cursor:'pointer'}} onClick={()=>select(i)}>
        <circle cx={u} cy={sy[i]} r="15" fill={id===i?'#196079':'#101d27'} stroke={id===i?'#88efff':'#516075'}/>
        <text x={u} y={sy[i]+4}>L{i+1}</text></g>)}
    </svg>
    <div className="td-row">{points.map((_,i)=><button key={i} aria-pressed={i===id} onClick={()=>select(i)}>L{i+1}</button>)}</div>
    <div className="td-grid"><Read name={'From '+primary}>{km(distance*Math.hypot(x,y))}</Read>
      <Read name={'From '+secondary}>{km(distance*Math.hypot(x-1,y))}</Read>
      <Read name="Linear stability">{id<3?'Unstable':'Stable in model'}</Read></div>
    <p>{explanations[id]}</p>
    <p>Diagram not to scale. Approximate equilibrium in a rotating circular model using {source('https://ssd.jpl.nasa.gov/astro_par.html','JPL gravitational parameters')} and the viewer’s separation at {clock(date)}. Actual orbits are perturbed. {source('https://science.nasa.gov/solar-system/what-is-a-lagrange-point/','NASA guide')}</p>
  </>;
}
const descriptions={
  'Perihelion':'Nearest orbital distance to the Sun.',
  'Aphelion':'Farthest orbital distance from the Sun.',
  'Opposition':'180° from the Sun in apparent ecliptic longitude, as seen from Earth.',
  'Conjunction':'Aligned in longitude with the Sun, as seen from Earth.',
  'Superior conjunction':'Beyond the Sun, aligned in apparent longitude.',
  'Inferior conjunction':'Between Earth and the Sun in longitude. Only some alignments produce a transit.'
};
function Calendar({date,jump}){
  const {data,message}=useFeed('assets/orbital-events.json',x=>x);
  const [planet,setPlanet]=useState('All planets'),[kind,filter]=useState('All events');
  const [year,select]=useState(date>=first&&date<Date.UTC(2035,0,1)?'Upcoming':'All years'),[n,more]=useState(10);
  if(!data)return message;
  const list=data.filter(([t,name,k])=>(planet==='All planets'||planet===name)&&(kind==='All events'||kind===k)&&
    (year==='All years'||(year==='Upcoming'?t*1000>=date:new Date(t*1000+19800000).getUTCFullYear()===+year)));
  return <>{message}
    <div className="td-row">
      <select aria-label="Planet" value={planet} onChange={e=>setPlanet(e.target.value)}>{['All planets','Mercury','Venus','Earth','Mars','Jupiter','Saturn','Uranus','Neptune'].map(v=><option key={v}>{v}</option>)}</select>
      <select aria-label="Event type" value={kind} onChange={e=>filter(e.target.value)}>{['All events',...Object.keys(descriptions)].map(v=><option key={v}>{v}</option>)}</select>
      <select aria-label="Event year" value={year} onChange={e=>select(e.target.value)}>{['Upcoming','All years',...Array.from({length:10},(_,i)=>2025+i)].map(v=><option key={v}>{v}</option>)}</select>
    </div>
    <p>{list.length} results · Viewer time {clock(date)}. Open an event to pause the 3D viewer at its estimated time.</p>
    <details><summary>Data &amp; accuracy · 2025–2034</summary>
      <p>{source(jpl,'NASA JPL Horizons')} · Daily geocentric apparent longitudes for alignments and heliocentric radial velocities for apsides, interpolated across crossings. Giant planet apsides use system barycentres. Approximate times, independent of viewer ephemeris.</p>
    </details>
    {!list.length&&<p>No matches in this interval. Try All years or another planet.</p>}
    {list.slice(0,n).map(([t,name,k,r])=><article key={name+t}>
      <div className="td-row"><strong>{name} · {k}</strong><button onClick={()=>jump(name,t*1000)}>Open in 3D</button></div>
      <b>≈ {clock(t*1000).replace(/:\d\d IST$/,' IST')}</b>
      <p>{descriptions[k]} {r.toFixed(4)} AU from {k.endsWith('helion')?'the Sun':'Earth'}.</p>
    </article>)}
    {list.length>n&&<button onClick={()=>more(n+12)}>Show more</button>}
  </>;
}

export function Tracking({date,jump,close}){
  const ref=useRef(),body=useRef();
  const [tab,set]=useState(0),[target,setTarget]=useState('Voyager 1');
  useEffect(()=>{
    const d=ref.current;
    d.showModal();
    return ()=>d.close();
  },[]);
  useEffect(()=>{body.current.scrollTop=0},[tab]);
  return <dialog className="orbit-tracking" ref={ref} onCancel={close} aria-label="Tracking and events">
    <style>{style}</style>
    <header className="td-row"><strong>Tracking &amp; events</strong><button aria-label="Close tracking" onClick={close}>✕</button></header>
    <nav>{labels.map((v,i)=><button key={v} aria-pressed={tab===i} onClick={()=>set(i)}>{v}</button>)}</nav>
    <section ref={body}>
      {tab===0&&<Network signal={name=>{setTarget(name);set(1)}}/>}
      {tab===1&&<Signal initial={target} date={date}/>}
      {tab===2&&<Approaches/>}
      {tab===3&&<Balance date={date}/>}
      {tab===4&&<Calendar date={date} jump={jump}/>}
    </section>
  </dialog>;
}
const style=`
dialog.orbit-tracking{position:fixed;inset:0;margin:auto;width:min(800px,96vw);max-width:96vw;max-height:94dvh;box-sizing:border-box;padding:16px;overflow:hidden;border:1px solid #ffffff29;border-radius:20px;background:linear-gradient(155deg,#151b20,#07090c 65%);color:#ecf4ff;font:14px/1.45 system-ui;color-scheme:dark}
dialog.orbit-tracking[open]{display:flex;flex-direction:column;gap:12px}
.orbit-tracking::backdrop{background:#000c}
.orbit-tracking section{min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:3px}
.orbit-tracking .td-row,.orbit-tracking nav{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px}
.orbit-tracking nav button{flex:1 0 auto;white-space:normal;padding-inline:8px}
.orbit-tracking header strong{font-size:20px}
.orbit-tracking :is(button,input,select){min-width:0;max-width:100%;padding:8px 10px;font:500 13px system-ui;color:#eef7ff;background:#ffffff0a;border-radius:10px;border:1px solid #ffffff24;cursor:pointer}
.orbit-tracking input[type=search]{width:160px}
.orbit-tracking input[type=range]{width:100%;padding:0;accent-color:#6bdbef}
.orbit-tracking option{background:#101318}
.orbit-tracking button:is(:hover,[aria-pressed=true]){background:#13363e;border-color:#55d2df9c;color:#b0f5ff}
.orbit-tracking .td-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin:10px 0}
.orbit-tracking :is(.td-grid>div,article,details){border:1px solid #ffffff1c;border-radius:13px;padding:12px;background:#ffffff05;overflow-wrap:anywhere}
.orbit-tracking article{margin:9px 0}
.orbit-tracking article .td-row{margin:5px 0}
.orbit-tracking :is(small,p,span){color:#b4c6d3;font:12px/1.55 system-ui;margin:4px 0}
.orbit-tracking small{display:block}
.orbit-tracking :is(summary,a,b){color:#9be3ec;font:500 13px/1.4 system-ui}
.orbit-tracking summary{cursor:pointer}
.orbit-tracking article details{border:0;background:none;padding:3px}
.orbit-tracking svg{display:block;margin:12px auto;width:100%;max-height:32dvh}
.orbit-tracking svg text{font:12px system-ui;text-anchor:middle;fill:#eee}
.orbit-tracking .td-distance{height:3px;background:#334556;margin:12px 6px;position:relative}
.orbit-tracking .td-distance i{position:absolute;top:-3px;width:9px;height:9px;border-radius:100%;background:#ffc48b;transform:translateX(-50%)}
@media(max-width:735px){
 dialog.orbit-tracking{padding:10px}
 .orbit-tracking :is(button,input,select){font-size:12px;padding:7px}
 dialog.orbit-tracking nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
 .orbit-tracking nav button:last-child{grid-column:1/-1}
 .orbit-tracking .td-grid{grid-template-columns:repeat(3,minmax(0,1fr));font-size:12px}
 .orbit-tracking .td-grid>*{padding:6px!important;overflow-wrap:anywhere}
 .orbit-tracking .td-grid small{font-size:11px}
}
`;
