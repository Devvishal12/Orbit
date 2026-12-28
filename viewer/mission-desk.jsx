import React,{useState,useEffect,useRef} from 'react';
import {missions,positionOnMission} from './scene-overlays.jsx';
import {distancesAt,au} from './ephemeris.mjs';

const landing=[
 [0,'Entry','The heat shield leads at roughly 19,500 km/h. Atmospheric drag begins slowing the capsule over Mars.'],
 [80,'Peak heating','Compressed gas heats the shield. The ablative surface carries heat away as material erodes.'],
 [90,'Peak deceleration','Small thrusters guide the lifting capsule to reduce the landing error.'],
 [240,'Parachute','At about 11 km altitude and 1,512 km/h a 21.5 m supersonic parachute opens.'],
 [260,'Shield release','The heat shield drops away, exposing the radar and landing camera.'],
 [290,'Radar lock','Radar estimates altitude and ground-relative velocity for the descent computer.'],
 [330,'Terrain navigation','The camera matches landmarks to an onboard map to avoid hazards near Jezero.'],
 [350,'Powered descent','The backshell and parachute separate. Eight throttleable engines divert the descent stage away from them.'],
 [398,'Sky crane','About 21 m above the ground, the stage lowers the rover on roughly 6.4 m of bridles.'],
 [410,'Touchdown','Wheels take the load. The bridles are cut and the descent stage flies clear. Perseverance landed on 18 February 2021.']
];
const launch=[
 [0,'Liftoff','16 November 2022 · Kennedy Space Center, pad 39B. Two solid boosters assist four RS-25 core engines.'],
 [132,'Booster separation','The spent boosters fall away. Core engines continue accelerating Orion and the upper stage.'],
 [191,'Fairing release','Three panels protecting the European Service Module separate above the dense atmosphere.'],
 [196,'Tower release','The launch abort system jettisons, uncovering the Orion crew module. Artemis I flew without crew.'],
 [483,'Engine cutoff','Core propulsion stops. The stack coasts on a high arc above Earth.'],
 [495,'Stage separation','The core falls away. The interim cryogenic propulsion stage (ICPS) stays with Orion.'],
 [1089,'Solar arrays','Four wings begin unfolding to supply power. Two are shown in profile.'],
 [3176,'Perigee raise','The upper stage raises the low point of the orbit to keep the spacecraft above the atmosphere.'],
 [5367,'Lunar injection','The RL10 engine begins the burn to stretch the orbit toward the Moon.'],
 [7056,'Orion separation','Orion separates from the upper stage and continues toward its lunar flyby.']
];
const minmax=x=>Math.min(1,Math.max(0,x));
const stamp=t=>[Math.floor(t/3600),Math.floor(t/60)%60,Math.floor(t%60)].map(v=>String(v).padStart(2,'0')).join(':');
function Scene({mars,t}){
 const spread=minmax((t-132)/16),drop=minmax((t-495)/65),wing=minmax((t-1089)/600);
 const lower=minmax((t-398)/12),away=minmax((t-410)/5);
 return <svg viewBox="0 0 500 320" aria-label={mars?'Perseverance descent diagram':'SLS ascent diagram'}>
 <defs>
 <radialGradient id="mdPlanet" cx=".5" cy="0" r=".57"><stop stopColor={mars?'#ffb583':'#9deaff'}/><stop offset=".24" stopColor={mars?'#a34e30':'#1c5898'}/><stop offset="1" stopColor="#071120"/></radialGradient>
 <linearGradient id="mdFlame" x2="0" y2="1"><stop stopColor="#fff"/><stop offset=".35" stopColor={mars?'#80cbff':'#ffa640'}/><stop offset="1" stopColor="#ef612a" stopOpacity="0"/></linearGradient>
 </defs>
 <circle cx="250" cy={800+(mars?14+50*(1-minmax((t-350)/60)):10+Math.min(44,t*.7))} r="550" fill="url(#mdPlanet)"/>
 {mars?<g transform={'translate(250 '+(112+Math.min(t,350)*.16+lower*16)+')'}>
 {t<350?<g>
 {t>=240&&<g transform={'scale('+(.08+.92*minmax((t-240)/4))+')'}><path d="M-103 -95 Q0 -222 103 -95Z" fill="#f6f0de"/><path d="M-64 -95 Q0 -218 64 -95H26Q0 -217 -26 -95Z" fill="#e96c40"/>{[-103,-60,0,60,103].map(x=><path key={x} d={'M'+x+' -95 L0 -24'} stroke="#ddefff"/>)}</g>}
 <path d="M-58 15L-24 -25H24L58 15Z" fill="#d2dce1"/>
 {t<280&&<g transform={'translate(0 '+Math.max(0,t-260)*10+')'}><path d="M-62 15 Q0 55 62 15Z" fill="#81452e" stroke="#ffb371"/>{t<200&&<path d="M-83 -45 Q-70 120 83 -45 Q0 100 -83 -45" fill="#ff7732" opacity={.3+.7*Math.sin(t/200*Math.PI)}/>}</g>}
 {t>=290&&<path d="M0 18L-90 180H90Z" fill="#5ccaff33" stroke="#89dafa" strokeDasharray="5 6"/>}
 </g>:<>
 <g transform={'translate('+away*270+' '+(-away*170)+')'}>
 <path d="M-58 -5L-23 -22H23L58 -5Z" fill="#c69852"/>
 {[-1,1].map(s=><path key={s} transform={'scale('+s+' 1)'} d="M44 -6L73 66L56 -6" fill="url(#mdFlame)"/>)}
 {t<410&&[-22,0,22].map(x=><path key={x} d={'M'+x+' -5v'+(12+lower*48)} stroke="#fff"/>)}</g>
 <g transform={'translate(0 '+(8+lower*48)+')'}><rect x="-28" width="56" height="15" fill="#efe2ce"/><path d="M16 0V-17h-9" stroke="#fff" strokeWidth="5"/>{[-25,0,25].map(x=><circle key={x} cx={x} cy="17" r="7" fill="#19191d" stroke="#adb2bd"/>)}</g></>}
 </g>:<g transform={'translate(250 '+(161-50*minmax(t/120)+74*drop)+') rotate('+Math.min(85,t*.13)+')'}>
 {t<560&&<g transform={'translate(0 '+drop*330+')'}><rect x="-17" y="-30" width="34" height="128" rx="5" fill="#d77b36"/>{t<483&&<path d="M-16 98L0 210L16 98" fill="url(#mdFlame)"/>}</g>}
 {t<148&&[-1,1].map(s=><g key={s} transform={'translate('+s*(26+spread*135)+' '+spread*110+')'}><path d="M-8 99V1L0 -20L8 1V99" fill="#eee"/><path d="M-8 99L0 200L8 99" fill="url(#mdFlame)"/></g>)}
 <g transform={'translate(0 '+(-80*minmax((t-7056)/50))+')'}>
 <path d="M-13 -70H13L17 -30H-17Z" fill="#a9b8cb"/>
 <path d="M-14 -70V-88L0 -103L14 -88V-70Z" fill="#f5f3ef"/>
 {t<196&&<path d="M0 -100v-31" stroke="#fff" strokeWidth="6"/>}
 {t<191&&<rect x="-17" y="-83" width="34" height="21" fill="#e7e8ed"/>}
 {[-1,1].map(s=><rect key={s} x={s>0?14:-14-wing*78} y="-82" width={wing*78} height="14" fill="#3467bc" stroke="#b8deff"/>)}
 {t<7106&&<rect transform={"translate(0 "+(160*minmax((t-7056)/50))+")"} x="-16" y="-62" width="32" height="32" fill="#bdc8d4"/>}
 {((t>=3176&&t<3200)||(t>=5367&&t<6450))&&<path d="M-7 -30L0 50L7 -30" fill="url(#mdFlame)"/>}
 </g></g>}
 </svg>
}
function Sequence({mars,story}){
 const events=story?.steps??(mars?landing:launch);
 const [step,set]=useState(0),[playing,play]=useState(false),[speed,rate]=useState(1);
 const end=events.length,index=Math.min(end-1,Math.floor(step)),[time,title,text]=events[index];
 const t=story?0:time+((events[index+1]?.[0]??(mars?415:7106))-time)*(step-index);
 useEffect(()=>{
   if(!playing)return;
   let last=performance.now(),value=step;
   const timer=setInterval(()=>{
    const now=performance.now();
    if(!document.hidden)value+=Math.min(now-last,150)*speed/(story?5500:3600);
    last=now;set(Math.min(end,value));if(value>=end)play(false);
   },40);
   return ()=>clearInterval(timer);
 },[playing,speed]);
 function seek(n){play(false);set(n)}
 return <><div>
 {story?<svg viewBox="0 0 500 320" aria-label="Chronological mission chapters">
 <circle cx="250" cy="160" r="104" fill="url(#storyGlobe)"/><defs><radialGradient id="storyGlobe" cx=".25" cy=".25" r=".75"><stop stopColor="#fff1cd"/><stop offset=".5" stopColor={story.color}/><stop offset="1" stopColor="#09101e"/></radialGradient></defs>
 <g transform="rotate(-20 250 160)"><ellipse cx="250" cy="160" rx="223" ry="118" fill="none" stroke="#8fcfea" strokeDasharray="4 6"/>
 {events.map((e,i)=><circle key={i} cx={250+223*Math.cos(2*Math.PI*i/end)} cy={160+118*Math.sin(2*Math.PI*i/end)} r="6" fill={i<=index?'#ffc17a':'#567086'}/>)}
 <g transform={'translate('+(250+223*Math.cos(2*Math.PI*step/end))+' '+(160+118*Math.sin(2*Math.PI*step/end))+')'}><path d="M-22 -5H22V5H-22Z" fill="#5e97d0" stroke="#fff"/><rect x="-6" y="-9" width="12" height="18" fill="#ffc483"/></g></g>
 <text x="250" y="168" textAnchor="middle" fontSize="22" fontWeight="700" fill="white" stroke="#152134" strokeWidth="4" paintOrder="stroke">{time}</text></svg>:<Scene mars={mars} t={t}/>}
 <input aria-label="Chapter progress" type="range" min="0" max={end} step=".001" value={step} onChange={e=>seek(+e.target.value)}/>
 <div className="mdrow"><button aria-label="Previous chapter" onClick={()=>seek(Math.max(0,index-1))}>‹</button>
 <button onClick={()=>{if(step===end)set(0);play(!playing)}}>{playing?'Pause':step===end?'Replay':'Play'}</button>
 <button aria-label="Next chapter" onClick={()=>seek(Math.min(end,index+1))}>›</button>
 <select aria-label="Playback rate" value={speed} onChange={e=>rate(+e.target.value)}>{[.5,1,2,4].map(n=><option key={n} value={n}>{n}×</option>)}</select>
 <b>{story?time:(mars?'E+':'T+')+stamp(t)}</b></div></div>
 <div><small>{story?'Mission story · symbolic path':mars?'Jezero crater · nominal entry time':'Artemis I · planned time from liftoff'}</small>
 <h2>{title}</h2><p>{text}</p>
 <select aria-label="Jump to milestone" value={index} onChange={e=>seek(+e.target.value)}>{events.map(([at,n],i)=><option key={n} value={i}>{story?at:stamp(at)} · {n}</option>)}</select>
 <p>{story?'Markers represent chapters in order.': 'NASA planning milestones · animation compresses time between stages. Timing and scale are illustrative.'}</p>
 <Source url={story?.url??(mars?'https://www.jpl.nasa.gov/news/press_kits/mars_2020/launch/mission/':'https://www.nasa.gov/artemis-i-press-kit/')}/></div></>
}
function Source({url}){return <a target="_blank" rel="noreferrer" href={url}>NASA reference ↗</a>}
const stories=[
 {name:'Voyager 2',color:'#317aba',url:'https://science.nasa.gov/mission/voyager/voyager-2/',steps:[
 ['20 Aug 1977','Departure','Voyager 2 left Cape Canaveral before Voyager 1. A rare alignment enabled a tour of four giant planets.'],
 ['09 Jul 1979','Jupiter','Images revealed long cracks across Europa. Jupiter’s gravity redirected the spacecraft toward Saturn.'],
 ['25 Aug 1981','Saturn','A close pass probed the atmosphere with radio waves and set up the next gravity assist.'],
 ['24 Jan 1986','Uranus','Voyager found a strongly tilted magnetic field and photographed the enormous cliffs of Miranda.'],
 ['25 Aug 1989','Neptune','The final planetary encounter revealed a dark storm and active plumes on Triton.'],
 ['05 Nov 2018','Interstellar space','Measurements showed the solar wind giving way to interstellar plasma beyond the heliopause.']]},
 {name:'Cassini–Huygens',color:'#c28f4c',url:'https://science.nasa.gov/mission/cassini/',steps:[
 ['15 Oct 1997','Launch','Cassini carried ESA’s Huygens probe. Two Venus passes, Earth and Jupiter supplied gravity assists.'],
 ['01 Jul 2004','Saturn orbit','A long braking burn captured Cassini into orbit after it passed through a gap in the rings.'],
 ['14 Jan 2005','Titan landing','Huygens descended through methane haze and returned images of drainage channels and rounded pebbles.'],
 ['2005','Enceladus','Cassini discovered icy jets at the south pole, allowing samples of a subsurface ocean to be studied in space.'],
 ['26 Apr 2017','Grand Finale','The first of 22 passages between Saturn and the inner rings began.'],
 ['15 Sep 2017','Final transmission','Cassini transmitted atmospheric measurements until contact was lost, protecting potentially habitable moons from contamination.']]},
 {name:'Artemis I',color:'#737f9c',url:'https://www.nasa.gov/mission/artemis-i/',steps:[
 ['16 Nov 2022','First SLS flight','The uncrewed Orion launched to test deep-space systems and the heat shield for future crews.'],
 ['21 Nov 2022','Outbound flyby','A close lunar flyby and engine burn redirected Orion toward a distant retrograde orbit.'],
 ['25 Nov 2022','Retrograde orbit','Orion entered a wide orbit around the Moon in the opposite direction to the Moon’s travel around Earth.'],
 ['28 Nov 2022','Farthest point','Orion reached approximately 432,210 km from Earth. Engineers evaluated power and thermal performance.'],
 ['05 Dec 2022','Return flyby','A powered lunar pass aimed Orion back toward Earth for a high-speed reentry.'],
 ['11 Dec 2022','Splashdown','Orion used a skip entry to control range before parachutes slowed its descent into the Pacific.']]}
];
function Stories({fly}){
 const [id,set]=useState(0);
 return <><div className="mdrow wide"><button onClick={()=>fly(6)} style={{width:"100%",textAlign:"left",padding:"18px",background:"linear-gradient(95deg,#071324 35%,transparent),url(./assets/enceladus.webp) right center / 200px auto no-repeat #040912"}}><small style={{color:"#a0d8ff"}}>CINEMATIC STORY　/　CASSINI</small><br/><strong style={{fontSize:24}}>Discovery at Enceladus ↗</strong><br/>Beneath the ice · 7 chapters</button><strong>3D flybys</strong>{['Voyager 1','Voyager 2','New Horizons','Parker Solar Probe','Cassini','Juno'].map((n,i)=><button key={n} onClick={()=>fly(i)}>▶ {n}</button>)}</div><div className="mdrow wide">{stories.map((s,i)=><button key={s.name} aria-pressed={id===i} onClick={()=>set(i)}>{s.name}</button>)}</div><Sequence key={id} story={stories[id]}/></>
}
const instruments=[
 ['High-gain antenna',225,98,'3.7 m dish','A narrow radio beam links Voyager with Earth’s Deep Space Network. Precise pointing keeps the weak downlink aimed at Earth.'],
 ['Imaging system',380,185,'Wide + narrow angle','Two television cameras used filters to record full disks and fine cloud or surface structure. The cameras were switched off after the planetary tour.'],
 ['Magnetometer',42,257,'Magnetic field · nT','Sensors at different distances on a long boom distinguish planetary and interplanetary fields from magnetic disturbances on the bus.'],
 ['Plasma waves',416,287,'Electric oscillations · Hz','A pair of antennas detects plasma oscillations. Their characteristic frequency lets scientists infer local electron density.'],
 ['RTGs',104,145,'Electrical power · W','Three radioisotope generators convert heat from plutonium-238 decay into electricity. Available power falls over time.'],
 ['Cosmic rays',246,196,'Particle energy and flux','Stacked detectors distinguish energetic nuclei and electrons. Changes in particle populations helped reveal the heliopause crossing.']
];
function Instruments(){
 const [i,set]=useState(0),[name,,,metric,detail]=instruments[i];
 return <><div><svg viewBox="0 0 500 320" aria-label="Voyager systems schematic">
 <path d="M225 100V189L42 257M102 145L229 189L380 185M229 189L416 287M229 189L130 309" stroke="#afc6d7" strokeWidth="4" fill="none"/>
 <path d="M106 61Q222 246 344 61L225 20Z" fill="#b9cedb"/><path d="M106 61Q225 120 344 61Q225 0 106 61" fill="#eef5ff"/><path d="M151 67L225 9L292 67" fill="none" stroke="#738798" strokeWidth="4"/>
 <rect x="189" y="157" width="81" height="54" rx="9" fill="#c09248"/>
 {[65,89,113].map(v=><rect key={v} x={v} y="127" width="21" height="36" fill="#8998a3"/>)}
 <path d="M358 159h59v48h-59z" fill="#778897"/><circle cx="400" cy="175" r="12" fill="#001626"/>
 {instruments.map(([n,a,b],j)=><g key={n} onClick={()=>set(j)} style={{cursor:'pointer'}}><circle cx={a} cy={b} r="19" fill={j===i?'#ffbe78':'#0d2137'} stroke="#fff"/><text x={a} y={b+6} textAnchor="middle" fontSize="18" fill={j===i?'black':'white'}>{j+1}</text></g>)}</svg>
 <small>Voyager · launch configuration · schematic</small></div>
 <div><select aria-label="Instrument" value={i} onChange={e=>set(+e.target.value)}>{instruments.map(([n],j)=><option key={n} value={j}>{j+1} · {n}</option>)}</select>
 <h2>{name}</h2><b>{metric}</b><p>{detail}</p><Source url="https://science.nasa.gov/mission/voyager/instruments/"/></div></>
}
const fleet=missions.filter(m=>m.samples);
const ist=t=>new Date(t).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})+' IST';
function Control({date,jump}){
 const [id,set]=useState(0),[epoch,seek]=useState(date);
 const route=fleet[id],points=route.waypoints,start=points[0].time,end=points.at(-1).time;
 const t=Math.min(end,Math.max(epoch,start)),p=positionOnMission(route,t),earth=distancesAt(new Date(t)).Earth;
 const range=Math.hypot(...p.map((x,i)=>x-earth[i]))*au;
 const a=Math.max(start,t-60000),b=Math.min(end,t+60000),prev=positionOnMission(route,a);
 const v=positionOnMission(route,b).map((x,i)=>(x-prev[i])*au*1000/(b-a));
 const heading=(Math.atan2(v[1],v[0])*180/Math.PI+360)%360;
 const fields=[['Earth range',Math.round(range).toLocaleString('en-IN')+' km'],['Sun range',Math.hypot(...p).toFixed(4)+' AU'],['Heliocentric speed',Math.hypot(...v).toFixed(2)+' km/s'],['Velocity longitude',heading.toFixed(2)+'°'],['One-way light',stamp(range/299792.458)],['Round trip',stamp(2*range/299792.458)]];
 return <><div><small>Mission control · {fleet.length} trajectories</small>
 <select aria-label="Spacecraft" value={id} onChange={e=>{set(+e.target.value);seek(date)}}>{fleet.map((m,i)=><option key={m.name} value={i}>{m.name}</option>)}</select>
 <h2>{ist(t)}</h2>{epoch!==t&&<p>Outside coverage. Showing nearest available sample.</p>}
 <input type="range" aria-label="Trajectory time" min={start} max={end} step="any" value={t} onChange={e=>seek(+e.target.value)}/>
 <p>{ist(start)} — {ist(end)}</p>
 <div className="mdrow"><button onClick={()=>seek(date)}>Map time</button><button onClick={()=>seek(Date.now())}>Now</button><button onClick={()=>jump(route.name,t)}>Locate in 3D ↗</button></div></div>
 <div><div className="mdstats">{fields.map(([label,value])=><div key={label}>{label}<br/><b>{value}</b></div>)}</div>
 <p>JPL Horizons · interpolated heliocentric vectors, J2000 ecliptic. Light time uses instantaneous distance (hh:mm:ss). Predictions include inactive craft. No onboard telemetry.</p>
 <Source url="https://ssd.jpl.nasa.gov/horizons/"/></div></>
}
const tabs=['Mars landing','SLS launch','Stories','Instruments','Mission control'];
export function MissionDesk({date,close,jump,fly,storiesOpen}){
 const ref=useRef(null),[tab,set]=useState(storiesOpen?2:0);
 useEffect(()=>{const d=ref.current;d.showModal();return ()=>d.close()},[]);
 return <dialog ref={ref} className="mdesk" aria-label="Mission desk" onCancel={close}>
 <style>{css}</style>
 <div className="mdrow"><strong>ORBIT　/　Mission desk</strong><button style={{marginLeft:'auto'}} onClick={close}>Close ×</button></div>
 <div className="mdrow">{tabs.map((name,i)=><button aria-pressed={i===tab} key={name} onClick={()=>set(i)}>{name}</button>)}</div>
 <div className="mdgrid" key={tab}>{tab<2?<Sequence mars={tab===0}/>:tab===2?<Stories fly={fly}/>:tab===3?<Instruments/>:<Control date={date} jump={jump}/>}</div>
 </dialog>
}
const css=`
dialog.mdesk{margin:auto;position:fixed;inset:0;box-sizing:border-box;width:min(950px,96vw);max-width:96vw;max-height:92dvh;padding:clamp(12px,3vw,30px);color:#ebf4ff;background:#090f19;border:1px solid #35465b;border-radius:22px;font:15px/1.55 system-ui;color-scheme:dark;overflow:auto;overscroll-behavior:contain}
.mdesk::backdrop{background:#01050bce;backdrop-filter:blur(9px)}
.mdesk .mdrow{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-bottom:12px}
.mdesk .mdgrid{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:22px;align-items:center;border-top:1px solid #293849;padding-top:18px}
.mdesk .wide{grid-column:1/-1}
.mdesk svg{display:block;width:100%;height:auto;background:radial-gradient(ellipse at center,#1c334f,#030811 80%);border-radius:14px;overflow:hidden}
.mdesk button,.mdesk select{margin:0;border:1px solid #384962;background:#131f30;color:#e5efff;border-radius:10px;padding:9px 12px;font:500 14px system-ui;cursor:pointer;max-width:100%}
.mdesk button:hover,.mdesk button[aria-pressed=true]{background:#b4e4ff;color:#001326}
.mdesk select{margin-block:5px}
.mdesk input[type=range]{width:100%;display:block;margin:14px 0;height:22px;accent-color:#93dfff;cursor:pointer}
.mdesk h2{font:600 clamp(21px,3vw,30px)/1.15 system-ui;margin:14px 0;color:white}
.mdesk p{font:15px/1.55 system-ui;color:#b4c4d6;margin:14px 0}
.mdesk b,.mdesk a{color:#9bdfff;font-variant-numeric:tabular-nums}
.mdesk small{display:block;color:#ffbf86;letter-spacing:.06em;margin-block:9px}
.mdesk .mdstats{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
.mdesk .mdstats div{padding:12px;background:#142133;border-radius:12px;font-size:14px;overflow-wrap:anywhere}
@media(max-width:700px){.mdesk .mdgrid{grid-template-columns:minmax(0,1fr);gap:8px}.mdesk button,.mdesk select{font-size:13px;padding:8px}.mdesk svg{max-height:32dvh}.mdesk .mdrow{gap:5px}}
`;
