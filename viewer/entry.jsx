import React,{useMemo,useRef} from 'react';
import {createPortal,useFrame} from '@react-three/fiber';
import * as T from 'three';

const {clamp,lerp,smootherstep:smooth} = T.MathUtils;

// Generic ballistic capsules, not historical spacecraft. Density anchors
// [altitude km, kg/m³] approximate quiet, mean atmospheres. Interpolate log
// density so scale heights vary along the path. SI units in the integrator.
// These are approximate profiles, not mission telemetry. Winds, lift,
// ablation mass loss and active steering are outside this entry model.
export const entries = {
  Earth: {radius:6371, g:9.81, start:122, speed:7800, angle:3.6, beta:330, terminal:800,
    air:[[0,1.225],[20,.089],[30,.0184],[40,.003996],[50,.00103],[60,3.1e-4],[70,8.3e-5],[80,1.85e-5],[90,3.4e-6],[100,5.6e-7],[122,1.9e-8]],
    limb:'#59bcff', edge:'#8bf1ff', wake:'#ec5225'},
  Mars: {radius:3389.5, g:3.71, start:125, speed:5750, angle:14, beta:56, terminal:575,
    air:[[0,.020],[20,.0027],[40,3.1e-4],[60,3.2e-5],[80,2.7e-6],[100,1.7e-7],[125,7e-9]],
    limb:'#ff995e', edge:'#fff0c7', wake:'#ff5827'},
  Venus: {radius:6052, g:8.87, start:180, speed:11450, angle:29, beta:185, terminal:780,
    air:[[0,65],[40,4.4],[55,.94],[65,.21],[75,.034],[85,.0044],[95,4.5e-4],[105,5.8e-5],[120,2.4e-6],[150,1.5e-9],[180,1.2e-11]],
    limb:'#ffcc77', edge:'#fff7ce', wake:'#ff8a2c'},
  Titan: {radius:2575, g:1.352, start:1100, speed:6000, angle:65, beta:40, terminal:510,
    air:[[0,5.3],[50,.64],[100,.12],[150,.029],[200,.0068],[300,2.8e-4],[400,1.7e-5],[500,1.3e-6],[700,1.9e-8],[900,7e-10],[1100,4e-11]],
    limb:'#f6ae4c', edge:'#c4a2ff', wake:'#fd6748'}
};

function densityAt(p,h) {
  const upper=p.air.findIndex(a=>a[0]*1000>=h);
  const i=upper<0?p.air.length-1:Math.max(1,upper);
  const [h0,d0]=p.air[i-1], [h1,d1]=p.air[i];
  return d0*(d1/d0)**clamp((h*.001-h0)/(h1-h0),0,1);
}

function rates(p,h,v,gamma) {
  const R=p.radius*1000, r=R+h, density=densityAt(p,h);
  const gravity=p.g*(R/r)**2;
  const drag=density*v*v/(2*p.beta);
  return {dh:v*Math.sin(gamma), dv:-drag-gravity*Math.sin(gamma),
    dg:(v/r-gravity/v)*Math.cos(gamma), da:v*Math.cos(gamma)/r,
    // Relative convective heating index, not a heat shield temperature.
    heat:Math.sqrt(density)*v**3, drag};
}

// Integrate once per shot, not once per rendered frame. Midpoint steps
// with radial gravity, drag and a moving local horizontal on a sphere.
export function trajectory(id) {
  const p=entries[id], states=[];
  let h=p.start*1000, v=p.speed, gamma=-p.angle*Math.PI/180, angle=0, peak=0, brake=0;
  const dt=.2;
  for(let i=0;i<3000 && h>0;i++){
    const a=rates(p,h,v,gamma);
    states.push({height:h/1000,speed:v/1000,angle,gamma,heat:a.heat,drag:a.drag});
    if(a.heat>states[peak].heat)peak=i;
    if(a.drag>states[brake].drag)brake=i;
    if(v<=p.terminal)break;
    const b=rates(p,h+a.dh*dt/2,v+a.dv*dt/2,gamma+a.dg*dt/2);
    h+=dt*b.dh; v+=dt*b.dv; gamma+=dt*b.dg; angle+=dt*b.da;
  }
  const max=states[peak].heat;
  for (const s of states) s.heat/=max;
  return {states,peak,brake,dt};
}

// Terminal flight uses metres, seconds and projected CdA/m (m²/kg).
// Earth staging follows the NASA Orion Reference Guide, p. 110 (25,000
// and 9,000 ft). Mars follows the InSight sequence: chute, shield,
// landing gear, backshell release, powered descent. Generic vehicles.
const HANDOFF=.35, CONTACT=.915;
function descent(id,last) {
  const mars=id==='Mars', p=entries[id], dt=.1;
  let h=last.height*1000, x=0, vx=last.speed*1000*Math.cos(last.gamma),
    down=-last.speed*1000*Math.sin(last.gamma), deploy, second, brake;
  const samples=[];
  for(let i=0;i<9000;i++){
    const time=i*dt, speed=Math.hypot(vx,down);
    if(deploy==null && (mars?speed<=395:h<=7620))deploy=time;
    if(second==null && h<=(mars?1050:2743))second=time;
    samples.push({h,x,speed,time,down,vx});
    if(h<=0)break;
    const g=p.g/(1+h/(p.radius*1000))**2;
    const first=deploy==null?0:smooth(time-deploy,.2,mars?1.9:3);
    const age=second==null?0:time-second;
    const mains=.32*smooth(age,.5,3)+.31*smooth(age,3.5,6)+.37*smooth(age,6.5,10);
    const area=1/p.beta+(mars ? .145*first*first:
      .00345*first*first*(1-smooth(age,0,.42))+.228*mains*mains);
    const drag=.5*densityAt(p,h)*area*speed;
    let ax=-drag*vx, ay=g-drag*down;
    if(mars && second!=null){
      // Discard the chute. Guide to a 10 m/s gate, then flare to 2.3 m/s.
      // Limit available thrust and remove lateral velocity before touchdown.
      const flare=h<=55;
      if(flare || brake==null)brake=(down*down-(flare?2.3:10)**2)/(2*Math.max(.01,h-(flare?0:55)));
      ay=Math.max(-brake,g-14);
      ax=-Math.min(3,vx/1.8);
    }
    const step=Math.min(dt,h/Math.max(.001,down));
    x+=step*(vx+.5*ax*step);
    h-=step*(down+.5*ay*step);
    vx+=step*ax; down+=step*ay;
    if(h<.002)h=0;
  }
  const end=samples.length-1, atHeight=m=>samples.findIndex(s=>s.h<=m);
  // Match shot time to physical time, slowing down at deployments and
  // contact. Monotone cubic interpolation keeps the scrubber reversible.
  const keys=[[HANDOFF,0],[.432,deploy/dt],[.503,(deploy+(mars?3:5))/dt],
    ...(mars?[[.56,(deploy+10)/dt],[.69,second/dt],[.73,(second+2)/dt]]:
      [[.592,second/dt],[.686,(second+11)/dt],[.73,atHeight(800)]]),
    [.808,atHeight(mars?74:64)],[.863,atHeight(mars?13:16)],[CONTACT,end]];
  const rates=keys.slice(1).map(([t,i],j)=>(i-keys[j][1])/(t-keys[j][0]));
  const slopes=keys.map((_,j)=>j===0?rates[0]:j===rates.length?rates[j-1]:
    2*rates[j-1]*rates[j]/(rates[j-1]+rates[j]));
  return {mars,samples,keys,slopes,deploy,second,impact:samples[end].speed};
}

function landingState(d,t,out){
  const {keys,slopes,samples,mars}=d;
  let j=0;
  for(let k=1;k<keys.length-1 && t>keys[k][0];k++)j=k;
  const [t0,i0]=keys[j],[t1,i1]=keys[j+1],u=clamp((t-t0)/(t1-t0),0,1);
  const index=i0+u*u*(3-2*u)*(i1-i0)+u*(1-u)*(t1-t0)*((1-u)*slopes[j]-u*slopes[j+1]);
  const i=Math.min(samples.length-2,Math.floor(index)), f=index-i;
  const a=samples[i], b=samples[i+1];
  out.height=lerp(a.h,b.h,f)/1000;
  out.speed=t>=CONTACT?0:lerp(a.speed,b.speed,f)/1000;
  out.time=lerp(a.time,b.time,f);
  out.x=lerp(a.x,b.x,f);
  out.gamma=-Math.atan2(lerp(a.down,b.down,f),lerp(a.vx,b.vx,f));
  out.heat=0;
  out.phase=t<.432?'Free fall':mars?
    t<.5?'Chute opening':t<.519?'Under canopy':t<.56?'Shield release':t<.61?'Legs unfolding':
    t<.69?'Chute descent':t<.729?'Backshell release':t<.82?'Rocket braking':t<CONTACT?'Final descent':'Touchdown':
    t<.505?'Drogue chutes':t<.592?'Stabilized':t<.686?'Mains opening':t<.83?'Under canopy':
    t<CONTACT?'Final descent':t<.957?'Splashdown':'Afloat';
  return out;
}

const X=new T.Vector3(1,0,0), Y=new T.Vector3(0,1,0), Z=new T.Vector3(0,0,1);
export function prepareEntry(id) {
  const data=trajectory(id);
  const last=data.states.at(-1);
  const landing=id==='Earth'||id==='Mars'?descent(id,last):null;
  return {...data, landing, sample:{}, camera:'Track', view:0, q:new T.Quaternion(), pose:new T.Quaternion(),
    path:new T.Quaternion(), offset:new T.Vector3(),
    // Enlarge the demonstration craft but keep its hull clear of the ground.
    size:Math.min(.006,last.height*.75/entries[id].radius)};
}

// Warp presentation time around the heating maximum. Interpolate the
// integrated states, including the same flight path angle used by the shield.
function stateAt(data,t,out) {
  if(data.landing){
    if(t>=HANDOFF)return landingState(data.landing,t,out);
    t*=.92/HANDOFF;
  }
  const last=data.states.length-1;
  const x=clamp((t-.06)/.86,0,1);
  // Monotonic rational map through start, peak and end, without a rate jump.
  const k=data.peak/(last-data.peak);
  const index=Math.min(last,last*k*x/(1+(k-1)*x));
  const i=Math.min(last-1,Math.floor(index)), f=index-i;
  const a=data.states[i],b=data.states[i+1];
  out.height=lerp(a.height,b.height,f);
  out.speed=lerp(a.speed,b.speed,f);
  out.heat=lerp(a.heat,b.heat,f);
  out.gamma=lerp(a.gamma,b.gamma,f);
  out.angle=lerp(a.angle,b.angle,f)-data.states[data.peak].angle;
  out.time=index*data.dt;
  out.phase=t<.09?'Approach':t>.92?'Exit view':out.heat>.9?'Peak heating':
    index>=data.brake?'Slowing down':index>data.peak?'Braking':out.heat>.06?'Plasma forming':'Entry interface';
  return out;
}

export function entryLabel(run){
  const s=stateAt(run.entry,run.t,run.entry.sample);
  if(run.entry.landing && run.t>=HANDOFF){
    if(run.t>=CONTACT)return s.phase+' · '+run.entry.landing.impact.toFixed(1)+' m/s at contact';
    return s.phase+' · '+(s.height>=1?s.height.toFixed(1)+' km':Math.ceil(s.height*1000)+' m')+' · '+(s.speed*1000).toFixed(s.speed<.02?1:0)+' m/s';
  }
  return (run.done?'Complete':s.phase)+' · '+Math.round(s.height)+' km · '+s.speed.toFixed(2)+' km/s';
}

export function entryCamera(run,camera,radius,dt) {
  const {entry:e,orientation}=run;
  const t=e.landing?Math.min(.74,run.t*.92/HANDOFF):run.t;
  const {q,pose,path,offset}=e;
  const s=stateAt(e,run.t,e.sample);
  const local=e.landing && run.t>=HANDOFF;
  const h=s.height/run.km;
  const close=smooth(t,.055,.29)*(1-smooth(t,.76,.99));
  const join=smooth(t,0,.14)*(1-smooth(t,.87,1));
  const desired=e.camera==='Chase' ? -1 : e.camera==='Wide' ? 1 : 0;
  e.view=run.reduced ? desired : T.MathUtils.damp(e.view,desired,4.5,Math.min(dt,.1));
  if(local){
    // The metre-scale lens owns the shot. Leave the orbital camera ready
    // for End simulation, manual orbit and replay at the original zoom.
    camera.position.copy(run.origin);
    camera.lookAt(0,0,0);
    return;
  }
  const wide=Math.max(0,e.view), chase=Math.max(0,-e.view);
  const fit=1/Math.min(1,camera.aspect**.72);
  const yaw=lerp(-.62+.99*smooth(t,.14,.52)-.67*smooth(t,.56,.84),-1.13,chase);
  const elevation=clamp(Math.acos(1/(1+h))-.104+.042*wide+.055*chase,-.062,.76);
  const range=e.size*(11.6+4.2*(1-s.heat)+16*wide+2*chase)*fit;
  const distance=Math.exp(lerp(Math.log(.84*fit),Math.log(range),close));
  e.close=close;
  path.setFromAxisAngle(Y,s.angle);
  run.capsule.copy(Z).applyQuaternion(path).multiplyScalar(1+h);
  // Stay in the capsule's local vertical frame even near the world poles.
  pose.copy(orientation).multiply(path)
    .multiply(q.setFromAxisAngle(Z,yaw*close))
    .multiply(q.setFromAxisAngle(X,(Math.PI/2-elevation)*close))
    .multiply(q.setFromAxisAngle(Z,(-.13+.22*smooth(t,.24,.76))*close));
  offset.copy(Z).applyQuaternion(pose).multiplyScalar(distance);
  offset.add(run.aim.copy(run.capsule).applyQuaternion(orientation));
  // Interpolate directions separately so a distant starting view can never
  // cut a straight chord through the world on a transition.
  const r=lerp(run.origin.length()/radius,offset.length(),join);
  q.setFromUnitVectors(run.initial,offset.normalize()).slerp(run.start,1-join);
  camera.position.copy(run.initial).applyQuaternion(q).multiplyScalar(radius*r);
  camera.lookAt(0,0,0);
  if(join===1)camera.quaternion.copy(pose);
  else camera.quaternion.slerp(pose,join);
  // Keep space for the wake behind the shield.
  camera.rotateY(.065*close*(1-chase)*Math.min(1,camera.aspect));
  camera.rotateX(-.022*close);
}

export function EntryControls({run}) {
  const e=run.entry, heat=useRef(), cursor=useRef(), controls=useRef();
  const [view,setView]=React.useState(e.camera);
  const graph=useMemo(()=>{
    const s={};
    return Array.from({length:101},(_,i)=>i+','+(23-20*stateAt(e,i/100,s).heat).toFixed(2)).join(' ');
  },[e]);
  React.useEffect(()=>{
    const draw=()=>{
      const a=stateAt(e,run.t,e.sample);
      if(!cursor.current)return;
      cursor.current.setAttribute('transform','translate('+(run.t*100)+',0)');
      const percent=Math.round(a.heat*100)+'%';
      if(heat.current.textContent!==percent)heat.current.textContent=percent;
    };
    // Keep the scrubber, playback and camera controls together in the
    // existing mobile inspector without scrolling the entire page.
    const panel=controls.current.closest('.fly-inspector');
    if(panel && panel.clientHeight<330){
      const block=controls.current.closest('section');
      panel.scrollTop+=block.getBoundingClientRect().top-panel.getBoundingClientRect().top-7;
    }
    e.draw=draw;
    draw();
    return ()=>{e.draw=null;};
  },[e,run]);
  return <>
    <div ref={controls} className="object-feature" role="group" aria-label="Entry camera" style={{gap:4,marginBottom:6}}>
      {['Track','Chase','Wide'].map(name=><button type="button" key={name} aria-pressed={view===name}
        style={{flex:1,transition:'none',justifyContent:'center',fontSize:12,padding:'6px 4px',color:view===name?'#141315':'#e1e6ef',background:view===name?'#ffc08f':'#171d26'}}
        onClick={()=>{e.camera=name;setView(name);}}><span style={{color:view===name?'#141315':'#e1e6ef'}}>{name}</span></button>)}
    </div>
    {e.landing && <div role="group" aria-label="Jump to stage" style={{display:'flex',gap:5,marginBottom:6}}>
      {[[0,'Entry'],[.423,'Parachute'],[e.landing.mars ? .68:.79,e.landing.mars?'Thrusters':'Splashdown']].map(([t,name])=>
        <button type="button" key={name} style={{flex:1,fontSize:12,padding:'5px 3px',color:'#ffcca5'}}
          onClick={()=>{run.t=t;run.done=false;run.paused=run.reduced;run.complete?.();run.draw?.();}}>{name}</button>)}
    </div>}
    <div style={{display:'flex',alignItems:'center',gap:8,fontSize:12,marginBottom:7}}>
      <span>Heating</span>
      <svg viewBox="0 0 100 24" height="30" preserveAspectRatio="none" style={{width:'auto',flex:1,minWidth:0,height:30}} aria-hidden="true">
        <polygon points={'0,24 '+graph+' 100,24'} fill="#f5743336"/>
        <polyline points={graph} fill="none" stroke="#ff9966" strokeWidth="1.5" vectorEffect="non-scaling-stroke"/>
        <path ref={cursor} stroke="#fff1d8" strokeWidth="1.6" vectorEffect="non-scaling-stroke" d="M0 0V24"/>
      </svg>
      <span ref={heat} style={{width:40,textAlign:'right',fontVariantNumeric:'tabular-nums',color:'#ffcaa0'}}/>
    </div>
  </>;
}

const ignore=()=>{};
const surfaceVertex=`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 p,n,v;
  void main(){
    p=position;
    n=normal;
    v=normalize((inverse(modelViewMatrix)*vec4(0.,0.,0.,1.)).xyz-p);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    #include <logdepthbuf_vertex>
  }`;
const flightNoise=`
  float hash(vec2 x){
    vec3 a=fract(x.xyx*vec3(.1031,.1030,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  float noise(vec2 x){
    vec2 f=fract(x), i=floor(x);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
`;
const common=`
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec3 p,n,v;
  uniform float heat, phase;
  uniform vec3 edge,wake;
${flightNoise}
  float seam(float x,float w){
    return 1.-smoothstep(w,w+max(.001,fwidth(x)),abs(fract(x+.5)-.5));
  }
`;

// The blunt shield faces the velocity vector. Positive Y is aft in the
// capsule's own frame, and the wake shares this frame.
const hull=common+`
  void main(){
    #include <logdepthbuf_fragment>
    vec3 N=normalize(n);
    float phi=atan(p.z,p.x)/6.2831853+.5;
    #ifdef TERMINAL
      vec3 lightDir=normalize(vec3(-.99,.39,.09));
    #else
      vec3 lightDir=normalize(vec3(-.48,-.27,.8));
    #endif
    float l=max(0.,dot(N,lightDir));
    float rim=pow(1.-clamp(dot(N,normalize(v)),0.,1.),3.);
    vec3 paint=vec3(.51,.54,.56);
    float tiles=max(seam(phi*24.,.018),seam(p.y*7.,.014));
    paint*=1.-tiles*.34;
    if(p.y<-.36||p.y>.64)paint=vec3(.095,.11,.14);
    if(p.y<-.46)paint=vec3(.32,.21,.15);
    if(p.y>-.33&&p.y<-.27)paint=vec3(.83,.28,.07);
    if(p.y>.51&&p.y<.55)paint=vec3(.22,.28,.34);
    vec2 windowUV=vec2(fract(phi*6.+.5)-.5,(p.y-.255)*1.12);
    float port=length(windowUV);
    if(port<.193)paint=vec3(.34,.37,.39);
    if(port<.163)paint=vec3(.012,.027,.046)+vec3(.04,.16,.25)*smoothstep(.0,.14,windowUV.y);
    float band=exp(-3.*max(0.,p.y+.36));
    vec3 light=paint*(.21+.86*l)+vec3(.3,.46,.64)*rim*.55;
    #ifdef TERMINAL
      vec3 eye=normalize(v);
      float shine=pow(max(0.,dot(reflect(-lightDir,N),eye)),26.);
      light*=.915+.114*noise(vec2(phi*89.,p.y*1.3))+.13*p.y;
      light+=vec3(.95,.84,.66)*shine*(port<.193 ? .72:.31);
      if(p.y<-.055)light*=.76+.24*noise(vec2(phi*147.,p.y*8.));
      if(p.y>.545 && p.y<.58)light=vec3(.12,.14,.15)+.25*l;
      if(p.y<-.364 && p.y>-.406)light+=vec3(.18,.14,.107)*l;
    #endif
    light+=vec3(1.,.16,.028)*heat*band*(.43+.12*sin(phi*89.));
    gl_FragColor=vec4(light,1.);
    #include <colorspace_fragment>
  }`;
const shield=common+`
  void main(){
    #include <logdepthbuf_fragment>
    float r=length(p.xz);
    float grout=max(seam(p.x*13.,.035),seam(p.z*13.,.035));
    float g=hash(floor(p.xz*13.));
    float hot=heat*(.46+.42*r*r+.06*g);
    vec3 c=vec3(.047,.026,.017)+hot*hot*vec3(.72,.058,.006);
    c+=smoothstep(.66,1.,hot)*vec3(.68,.29,.055);
    c*=1.-grout*.21;
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }`;
const plasma=common+`
  void main(){
    #include <logdepthbuf_fragment>
    float a=atan(p.z,p.x);
    float d=max(0.,p.y+.49);
    float upstream=1.-smoothstep(-.77,.26,p.y);
    float edgeOn=1.-abs(dot(normalize(n),normalize(v)));
    float wave=noise(vec2(a*3.+d*.55,1.8*d-phase));
    float stream=noise(vec2(a*13.+1.4*wave+d*.31,d*.93-phase*1.45));
    float fine=noise(vec2(a*37.+wave*2.,3.*d-phase*3.));
    float streak=pow(.43*wave+.37*stream+.2*fine,2.);
    float endFade=1.-smoothstep(3.,11.4,d+wave*1.36);
    float trail=exp(-d*.25)*(.055+2.28*streak)*endFade;
    float side=clamp(abs(dot(normalize(n),normalize(v))),0.,1.);
    float shock=pow(clamp(edgeOn,0.,1.),2.)*upstream;
    float line=exp(-abs(p.y+.51)*8.);
    float power=heat*(.047*upstream+.74*shock+.46*line+
      .71*trail*(.2+.8*smoothstep(.0,.25,side))*(1.-.85*upstream));
    power*=smoothstep(.0,.15,side)+.34*upstream;
    vec3 tint=mix(wake,mix(edge,vec3(1.),.4),min(1.,.66*upstream+.6*line));
    tint=mix(tint,vec3(1.,.5,.08),.63*exp(-abs(d-.76)*1.7));
    gl_FragColor=vec4(tint,clamp(power,0.,.94));
    #include <colorspace_fragment>
  }`;

// Seeded particles travel downstream. Positions depend on shot time only,
// so pausing, scrubbing or replaying always yields the same image.
function Tracers({uniforms,low,material}) {
  const seeds=useMemo(()=>{
    const a=new Float32Array(3*(low?84:184));
    for(let i=0;i<a.length;i++)a[i]=((i+1)*.61803398875+i*i*.11319)%1;
    return a;
  },[low]);
  return <points renderOrder={6} frustumCulled={false} raycast={ignore}>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[seeds,3]}/></bufferGeometry>
    <shaderMaterial ref={material} uniforms={uniforms} transparent depthWrite={false} blending={T.AdditiveBlending}
      vertexShader={`
        #include <common>
        #include <logdepthbuf_pars_vertex>
        uniform float phase, heat, span;
        varying float alpha;
        void main(){
          float u=fract(position.x+phase*(.157+.061*position.z));
          float phi=position.y*6.2832;
          float r=1.05+u*(.1+1.55*position.z);
          vec3 xyz=vec3(r*cos(phi),-.45+u*span*11.,r*sin(phi));
          gl_Position=projectionMatrix*modelViewMatrix*vec4(xyz,1.);
          gl_PointSize=1.+position.z*1.95;
          alpha=heat*(1.-u)*(.22+.72*position.z);
          #include <logdepthbuf_vertex>
        }`} fragmentShader={`
        #include <logdepthbuf_pars_fragment>
        varying float alpha;
        void main(){
          #include <logdepthbuf_fragment>
          gl_FragColor=vec4(1.,.62,.24,alpha*(1.-smoothstep(.04,.5,length(gl_PointCoord-.5))));
        }`}/>
  </points>;
}

function profile(points) {
  return points.map(([r,y])=>new T.Vector2(r,y));
}
const shell=profile([[1,-.52],[1.01,-.48],[1.01,-.39],[.965,-.36],[.95,-.345],[.48,.61],[.45,.65],[.405,.67],[.405,.76],[.33,.79],[.31,.83],[0,.83]]);
const face=profile([[0,-.806],[.23,-.798],[.53,-.756],[.8,-.68],[.94,-.612],[1,-.52]]);
const bow=profile([[0,-.94],[.34,-.92],[.74,-.83],[.96,-.72],[1.073,-.58],[1.135,-.37],[1.16,-.12],[1.19,.4],[1.17,.91],[1.14,1.3],[1.1,1.7],[1.07,2.3],[.99,3.1],[.88,4.1],[.79,5.2],[.68,6.4],[.57,7.8],[.41,9.6],[.24,11.3]]);

export function Entry({run,low}) {
  const ship=useRef(),pivot=useRef(),flow=useRef(), cloud=useRef();
  const config=entries[run.id];
  const shaders=useMemo(()=>Array.from({length:4},()=>React.createRef()),[]);
  const uniforms=useMemo(()=>({heat:{value:0},span:{value:1},phase:{value:0},
    edge:{value:new T.Color(config.edge)},wake:{value:new T.Color(config.wake)}}),[config]);
  const segments=low?32:56;
  useFrame(()=>{
    const {sample:s}=run.entry;
    if(!run.origin || s.height==null || (run.entry.landing && run.t>=HANDOFF))return;
    pivot.current.position.copy(run.capsule);
    pivot.current.quaternion.copy(run.entry.path);
    ship.current.rotation.y=-s.gamma;
    const power=s.heat**.68;
    const span=.23+.77*power;
    // Fiber keeps a separate uniforms object on each live material.
    for(const ref of shaders) {
      const u=ref.current.uniforms;
      u.heat.value=power;
      u.phase.value=run.t*run.duration*2.45;
      u.span.value=span;
    }
    flow.current.visible=power>.007;
    cloud.current.scale.y=span;
    cloud.current.position.y=-.52*(1-span);
  });
  return <>
    <Limb run={run} low={low}/>
    {run.entry.landing && <><Handoff run={run}/><Landing run={run} low={low}/></>}
    <group ref={pivot} scale={run.entry.size}>
      <group ref={ship}>
        <group rotation={[0,0,Math.PI/2]}>
          <mesh raycast={ignore} renderOrder={3}>
            <latheGeometry args={[shell,segments]}/>
            <shaderMaterial ref={shaders[0]} transparent blending={T.NoBlending} vertexShader={surfaceVertex} fragmentShader={hull} uniforms={uniforms}/>
          </mesh>
          <mesh raycast={ignore} renderOrder={3}>
            <latheGeometry args={[face,segments]}/>
            <shaderMaterial ref={shaders[1]} transparent blending={T.NoBlending} vertexShader={surfaceVertex} fragmentShader={shield} uniforms={uniforms}/>
          </mesh>
          <group ref={flow}>
            <mesh ref={cloud} raycast={ignore} renderOrder={5}>
              <latheGeometry args={[bow,segments]}/>
              <shaderMaterial ref={shaders[2]} vertexShader={surfaceVertex} fragmentShader={plasma} uniforms={uniforms}
                side={T.DoubleSide} forceSinglePass transparent depthWrite={false}/>
            </mesh>
            <Tracers material={shaders[3]} uniforms={uniforms} low={low}/>
          </group>
        </group>
      </group>
    </group>
  </>;
}

// Evaluate the true spherical horizon per ray. At this zoom the finite
// triangle count in the globe would otherwise show through the haze.
// Draw the layer after the terrain and before the depth-tested capsule.
// A depth-tested plane here would cut a hard line across the distant ground.
function Limb({run,low}) {
  const mat=useRef();
  const uniforms=useMemo(()=>({tint:{value:new T.Color(entries[run.id].limb)},
    intensity:{value:0}}),[run.id]);
  useFrame(()=>{
    const u=mat.current.uniforms;
    u.intensity.value=run.entry.close||0;
  });
  return <mesh raycast={ignore} frustumCulled={false} renderOrder={2}>
    <planeGeometry args={[2,2]}/>
    <shaderMaterial ref={mat} uniforms={uniforms} transparent depthWrite={false} depthTest={false}
      vertexShader={`
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 direction,center,observer,localRay;
        void main(){
          float radius=length(modelViewMatrix[0].xyz);
          vec2 slope=(position.xy+projectionMatrix[2].xy)/vec2(projectionMatrix[0].x,projectionMatrix[1].y);
          direction=vec3(slope,-1.);
          center=modelViewMatrix[3].xyz/radius;
          observer=-center*mat3(modelViewMatrix)/radius;
          localRay=direction*mat3(modelViewMatrix)/radius;
          gl_Position=vec4(position.xy,0.,1.);
          #include <logdepthbuf_vertex>
        }`}
      fragmentShader={`
        ${common}
        varying vec3 direction,center,observer,localRay;
        uniform vec3 tint;
        uniform float intensity;
        void main(){
          #include <logdepthbuf_fragment>
          vec3 ray=normalize(direction);
          float limb=dot(ray,center)-sqrt(max(0.,dot(center,center)-1.));
          if(limb<-.28||intensity<.001)discard;
          float shell=exp(-max(0.,-limb)*24.);
          float t=dot(ray,center);
          float hit=t-sqrt(max(0.,t*t+1.-dot(center,center)));
          float mist=exp(-max(0.,limb)*10.);
          float band=exp(-abs(limb)*78.);
          vec3 c=mix(tint*.18,tint,shell);
          c=mix(c,vec3(.92,.91,.89),.35*band+.39*smoothstep(.0,.08,limb));
          float alpha=min(.97,(.84*shell+.31*band)*mist);
          // Replace the coarser globe halo along the tangent, then fade
          // back to the existing sky outside the atmosphere.
          float sky=smoothstep(-.27,-.16,limb)*(1.-smoothstep(0.,.025,limb));
          // Preserve emitted radiance as the background is masked.
          float cover=mix(alpha,1.,sky);
          c*=pow(alpha/max(cover,.00001),2.2);
          alpha=cover;
          ${low?'':`
          if(limb>.006){
            // Project wind streaks onto the sphere so they move with the
            // ground rather than sliding across the camera during a bank.
            vec2 uv=(observer+normalize(localRay)*hit).xy*vec2(112.,184.);
            float a=noise(uv);
            float b=noise(uv*2.46+vec2(a,-a)*2.3);
            float clouds=.51*a+.34*b+.15*noise(uv*7.8+vec2(b));
            float amount=smoothstep(.008,.08,limb);
            c=mix(c,mix(tint*.17,tint*.26+vec3(.65),smoothstep(.2,.8,clouds)),amount);
            alpha=mix(alpha,.34,amount);
          }`}
          gl_FragColor=vec4(c,alpha*intensity);
          #include <colorspace_fragment>
        }`}/>
  </mesh>;
}

// Local flight coordinates in metres. The solar system is in AU, so a
// separate scene on the same renderer keeps metre-scale details stable.

const flightLight=`
  uniform float clockTime, altitude, travel, impactTime;
  uniform bool mars;
  const vec3 sun=vec3(.557,.208,-.804);
  const vec3 sand=vec3(.91,.63,.435);
  const vec3 haze=vec3(.78,.878,.94);
  ${flightNoise}
  float terrain(vec2 p){
    float a=noise(p);
    a+=.49*noise(p*2.1+7.);
    return .57*(a+.25*noise(p*4.65-3.));
  }
`;
const backdrop=flightLight+`
  varying vec3 ray;
  void main(){
    vec3 r=normalize(ray);
    float d=clamp(dot(r,sun),0.,1.);
    float up=max(0.,r.y);
    float high=smoothstep(3300.,23600.,altitude);
    vec3 atHorizon=mars?sand:haze;
    vec3 zenith=mars?vec3(.46,.285,.245):mix(vec3(.075,.353,.65),vec3(.01,.034,.092),high);
    vec3 c=mix(atHorizon,zenith,1.-exp(-up*(2.4+high*11.)));
    vec2 p=r.xz/(.11+up)+vec2(clockTime*.019+travel*.00003,0.);
    if(!mars){
      float w=terrain(p*1.35);
      float cloud=smoothstep(.40,.67,w+.12*noise(p*8.));
      c=mix(c,mix(vec3(.69,.78,.87),vec3(1.,.98,.96),smoothstep(.3,.72,w)),
        cloud*smoothstep(.01,.16,up)*(.84-.73*high));
      c=mix(c,haze,smoothstep(.0,.026,-r.y));
    }else{
      float az=atan(r.x,-r.z);
      float hill=.091*terrain(vec2(10.*az,1.))+.015*terrain(vec2(67.*az,1.8))+.006*noise(vec2(235.*az,1.));
      float foothills=smoothstep(-.005,.014,r.y)*(1.-smoothstep(1200.,6400.,altitude));
      c+=.042*(terrain(p*vec2(.41,2.1))-.5);
      c=mix(c,vec3(.59,.344,.246),.56*foothills*(1.-smoothstep(hill-.005,hill,r.y)));
      c=mix(c,vec3(.64,.365,.23),.61*foothills*(1.-smoothstep(hill*.6-.003,hill*.6,r.y)));
    }
    c=mix(c,atHorizon,smoothstep(.0,.01,-r.y));
    c+=vec3(1.,.77,.46)*(.19*pow(d,10.)+.4*pow(d,180.)+.86*smoothstep(.99984,.99991,d));
    gl_FragColor=vec4(c,1.);
  }`;

const groundVertex=flightLight+`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 point;
  varying vec2 uvGround;
  void main(){
    // Concentrate the mesh near the landing site, extending to the horizon.
    vec2 q=position.xy;
    float r2=dot(q,q);
    vec2 xz=q*(20.+altitude*3.+94.*r2+55000.*r2*r2*r2*r2);
    vec2 st=xz+vec2(travel,0.);
    float h;
    if(mars){
      float mask=smoothstep(2.3,26.,length(xz));
      h=(terrain(st*.115)-.52)*.47*mask+(noise(st*.67)-.5)*.09*mask;
      h+=(terrain(st*.007)-.5)*13.*smoothstep(46.,200.,length(xz));
    }else{
      h=.13*sin(dot(st,vec2(.62,.28))+.99*clockTime)+.085*sin(st.y*1.3-.72*clockTime)
        +.055*sin(dot(st,vec2(1.2,1.7))+1.6*clockTime);
      h*=smoothstep(.0,3.,length(xz));
      float front=length(xz)-2.-impactTime*4.;
      h+=.44*exp(-front*front*1.8-abs(impactTime)*.74)*smoothstep(.0,.32,impactTime);
    }
    point=vec3(xz.x,h,xz.y);
    uvGround=st;
    gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
    #include <logdepthbuf_vertex>
  }`;
const groundFragment=flightLight+`
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec3 point;
  varying vec2 uvGround;
  void main(){
    #include <logdepthbuf_fragment>
    vec3 v=normalize(cameraPosition-point);
    vec3 n=normalize(cross(dFdx(point),dFdy(point)));
    if(n.y<0.)n=-n;
    float r=length(point.xz);
    float dist=length(cameraPosition-point);
    vec2 p=uvGround;
    float shadow=exp(-dot(point.xz,point.xz)/((mars?3.:7.)+altitude*.33)-altitude*.108);
    vec3 c;
    float footprint=length(fwidth(p));
    float detail=1.-smoothstep(.08,.61,footprint);
    if(mars){
      float grain=.71*terrain(p*.24)+.29*terrain(p*.034)+.18;
      grain+=detail*(.21*(noise(p*3.3)-.5)+.19*(noise(p*18.)-.5));
      float strata=sin(dot(p,vec2(1.2,2.7))+7.*noise(p*.18)+.65*noise(p*.83));
      c=mix(vec3(.35,.148,.087),vec3(.94,.60,.35),grain*.95+.036*strata);
      c*=.93+.3*dot(n,sun)+.16*detail*(hash(floor(p*145.))-.5);
      float wind=terrain(p*vec2(.24,.61)-clockTime*vec2(.0,.52));
      float dust=exp(-abs(r-2.-max(0.,impactTime)*2.)*.24)*(1.-smoothstep(1.,18.,altitude));
      c=mix(c,vec3(1.,.734,.48),wind*dust*.77*(1.-smoothstep(0.,2.6,impactTime)));
      c*=1.-.69*shadow;
      c=mix(c,sand,1.-exp(-dist*.0012/(1.+altitude*.00038)));
      c*=1.-.154*smoothstep(.015,.38,v.y)*terrain(uvGround*.001)*(1.-smoothstep(27000.,50000.,dist));
    }else{
      float t=clockTime;
      vec2 w=p*vec2(1.8,4.);
      vec2 ripple=vec2(noise(w+vec2(-t,t)),noise(w*1.9+vec2(t,t*.9)))-.5;
      n=normalize(mix(vec3(0.,1.,0.),n,.34+.66*detail)+
        vec3(ripple.x,0.,ripple.y)*(.07+.225*detail+.086*noise(p*2.)));
      float fres=pow(1.-clamp(dot(n,v),0.,1.),3.);
      float glint=max(0.,dot(reflect(-v,n),sun));
      c=mix(vec3(.018,.138,.208),vec3(.047,.445,.502),clamp(.3+point.y*(.26+.98*detail)+.43*n.z,0.,1.));
      c=mix(c,vec3(.42,.68,.82),fres*.82);
      c+=vec3(1.,.91,.7)*(.27*pow(glint,24.)+1.1*pow(glint,280.));
      c*=1.-.6*shadow;
      float age=max(0.,impactTime);
      float front=r+1.18*noise(p*3.5+vec2(t*.65))-2.6-age*4.;
      float foam=(exp(-front*front*.75)+.65*exp(-r*.18))*exp(-age*.45)*smoothstep(.0,.13,age);
      foam+=smoothstep(.16,.38,point.y)*.37*detail;
      foam+=smoothstep(.0,.85,age)*.35*exp(-abs(r-2.35)*2.2);
      c=mix(c,vec3(.86,.98,1.),clamp(foam*(.65+noise(w*2.)),0.,1.));
      c=mix(c,haze,1.-exp(-dist*.002/(1.+altitude*.00046)));
      float layer=terrain(p*.00052+travel*.00014);
      c=mix(c,mix(vec3(.23,.45,.61),vec3(.94,.96,.99),smoothstep(.38,.61,layer)),
        smoothstep(.012,.42,v.y)*smoothstep(900.,5300.,altitude)*(1.-smoothstep(27000.,50000.,dist)));
    }
    gl_FragColor=vec4(c,1.);
  }`;

// A single batch of stones placed around the flat landing footprint.
function Rocks({low}) {
  const ref=useRef(),count=low?95:230;
  React.useLayoutEffect(()=>{
    const o=new T.Object3D(), color=new T.Color();
    for(let i=0;i<count;i++){
      const az=i*2.39996, r=2.75+Math.pow(i/count,1.44)*39;
      const size=.058+.49*((i*.28945+.25)%1)**3*(.52+r*.060);
      o.position.set(Math.cos(az)*r,-.038,Math.sin(az)*r);
      o.scale.set(size*1.3,size*(.68+.15*Math.sin(i)),size*.86);
      o.rotation.set(.16*Math.sin(i),az+.7,.26);
      o.updateMatrix();
      ref.current.setMatrixAt(i,o.matrix);
      ref.current.setColorAt(i,color.setHSL(.045+.018*Math.sin(i),.36,.14+.16*((i*.456)%1)));
    }
    ref.current.instanceMatrix.needsUpdate=ref.current.instanceColor.needsUpdate=true;
  },[count]);
  return <instancedMesh ref={ref} args={[null,null,count]} frustumCulled={false}>
    <dodecahedronGeometry args={[1,0]}/><meshStandardMaterial flatShading/>
  </instancedMesh>;
}


// Lines and lobed fabric share the same rim radius during inflation.
// The vent and the Martian disk-gap-band opening are real gaps.
const canopyVertex=`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 pos;
  varying vec2 tex;
  void main(){
    tex=uv;
    pos=position;
    pos.xz*=1.-.023*cos(uv.x*150.796);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
    #include <logdepthbuf_vertex>
  }`;
const canopyFragment=`
  #include <common>
  #include <logdepthbuf_pars_fragment>
  uniform bool mars;
  varying vec3 pos;
  varying vec2 tex;
  void main(){
    #include <logdepthbuf_fragment>
    float f=tex.x*24.;
    float y=pos.y;
    if(mars && y>.14 && y<.242)discard;
    float red=step(.5,fract(f*.25));
    if(mars)red=y<.14||y>.955||mod(f,8.)<2.?1.:0.;
    if(y>.985)red=1.;
    vec3 cloth=mix(vec3(1.,.975,.896),vec3(.99,.276,.055),red);
    float seam=abs(fract(f+.5)-.5);
    float fold=.88-.13*cos(f*6.2832)+.075*sin(f*12.566+.38*sin(y*19.));
    float lit=dot(normalize(pos),vec3(-.81,.56,.16));
    cloth*=fold*(.85+.38*lit)+.10;
    if(!gl_FrontFacing)cloth*=.66;
    cloth*=.74+.26*smoothstep(.012,.035+fwidth(f)*.5,seam);
    if(y<.025||abs(y-.63)<.005)cloth*=.72;
    gl_FragColor=vec4(cloth,1.);
  }`;

function Parachute({run,main=false,index=0}) {
  const {mars}=run.entry.landing, rig=useRef(), lines=useRef(), cloth=useRef();
  const width=mars?5.5:main?13.5:3.18, length=mars?17:main?46:19;
  const cords=useMemo(()=>{
    const out=[];
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12;
      out.push(0,0,0,.977*Math.cos(a),1,.977*Math.sin(a));
    }
    return new Float32Array(out);
  },[]);
  const uniforms=useMemo(()=>({mars:{value:mars}}),[mars]);
  useFrame(()=>{
    const t=run.t, d=run.entry.landing, s=run.entry.sample;
    const age=s.time-(main?d.second:d.deploy);
    const dt=age-index*(main ? .19:.048);
    const release=main?CONTACT:mars?1.1:.592;
    const away=smooth(t,release,release+(main ? .083:.048));
    const g=rig.current;
    g.visible=t>=HANDOFF && dt>0 && away<1;
    if(!g.visible)return;
    const a=smooth(dt,0,main?1.45:.52);
    const b=main ? .32*smooth(dt,.5,3)+.31*smooth(dt,3.5,6)+.37*smooth(dt,6.5,10):
      smooth(dt,.2,mars?1.9:3);
    const r=width*(.035+.965*b)*(1-.63*away);
    const lift=length*a;
    const side=mars?0:main?index-1:index-.5;
    const sway=Math.sin(116*t+index*2.5);
    g.rotation.z=-side*(main ? .37:.48)*(.48+.52*b)+.022*sway;
    g.rotation.x=(main&&index===1?-.46:(main ? .19:.07))+.021*Math.cos(122*t+index);
    g.position.set(away*(main?28:-12),away*(main?-36:25),0);
    lines.current.visible=t<release;
    lines.current.scale.set(r,lift,r);
    cloth.current.position.y=lift;
    cloth.current.scale.set(r,width*(.2+.58*b+.44*(1-b)*a)*(1+.036*sway)*(1-.8*away),r);
  });
  return <group ref={rig} visible={false}>
    <lineSegments ref={lines} frustumCulled={false}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[cords,3]}/></bufferGeometry>
      <lineBasicMaterial transparent color={mars?"#e1ddd4":"#9b9387"} opacity={.66} depthWrite={false}/>
    </lineSegments>
    <mesh ref={cloth} frustumCulled={false}>
      <sphereGeometry args={[1,96,18,0,Math.PI*2,.083,Math.PI/2-.083]}/>
      <shaderMaterial side={T.DoubleSide} uniforms={uniforms} vertexShader={canopyVertex} fragmentShader={canopyFragment}/>
    </mesh>
  </group>;
}

const thermalBlanket=common+`
  void main(){
    #include <logdepthbuf_fragment>
    float a=atan(p.z,p.x)/6.2831853+.5;
    vec2 q=vec2(a*46.,p.y*5.);
    float ridges=noise(q*vec2(2.,1.)+noise(q*4.));
    float crumple=.42*noise(q*9.)+.58*ridges;
    float sunlit=.6+.4*dot(normalize(n),vec3(-.81,.2,.55));
    float edge=max(seam(a*12.,.032),smoothstep(.18,.22,abs(p.y)));
    vec3 gold=mix(vec3(.19,.058,.01),vec3(1.,.58,.105),smoothstep(.18,.75,crumple));
    gold+=vec3(.98,.84,.48)*smoothstep(.68,.91,crumple);
    gold=mix(gold,vec3(.22,.174,.14),.92*edge);
    gl_FragColor=vec4(gold*sunlit,1.);
    #include <colorspace_fragment>
  }`;

// Low, ragged sheet lifted first by the shield. The individual drops
// outlast this sheet and the foam travels further along the surface.
function WaterCrown({run}) {
  const ref=useRef(), uniforms=useMemo(()=>({age:{value:0}}),[]);
  useFrame(()=>{
    const age=(run.t-CONTACT)*run.duration;
    ref.current.visible=age>0 && age<1.21;
    ref.current.material.uniforms.age.value=age;
  });
  return <mesh ref={ref} frustumCulled={false} renderOrder={3}>
    <planeGeometry args={[1,1,120,8]}/>
    <shaderMaterial side={T.DoubleSide} transparent depthWrite={false} forceSinglePass uniforms={uniforms}
      vertexShader={`
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec2 tex;
        uniform float age;
        void main(){
          float a=uv.x*6.2831853;
          float tip=uv.y;
          float crest=.59+.16*sin(a*7.)+.16*cos(a*12.)+.11*cos(a*37.)+.069*sin(a*52.);
          float h=tip*crest*max(0.,8.4*age-7.*age*age)-.13;
          float r=1.94+age*(2.1+tip*(1.52+crest))+.15*sin(a*17.);
          tex=uv;
          gl_Position=projectionMatrix*viewMatrix*vec4(vec3(r*cos(a),h,r*sin(a)),1.);
          #include <logdepthbuf_vertex>
        }`}
      fragmentShader={`
        #include <common>
        #include <logdepthbuf_pars_fragment>
        ${flightNoise}
        varying vec2 tex;
        uniform float age;
        void main(){
          #include <logdepthbuf_fragment>
          float water=noise(tex*vec2(210.,6.)-age*3.);
          float foam=noise(tex*vec2(386.,32.)+age*2.);
          float alpha=(1.-smoothstep(.28,1.15,age))*(1.-smoothstep(.68,1.,tex.y));
          gl_FragColor=vec4(mix(vec3(.22,.62,.75),vec3(.96,.995,1.),.33+.64*water+.27*tex.y),
            alpha*clamp(water+.58*foam,.0,1.));
        }`}/>
  </mesh>;
}

function MarsHardware({run}){
  const legs=useRef(),jets=useRef();
  useFrame(()=>{
    const t=run.t, extension=smooth(t,.551,.604);
    legs.current.visible=t>.526;
    const compression=.14*Math.exp(-Math.max(0,t-CONTACT)*89)*Math.sin(Math.max(0,t-CONTACT)*167);
    legs.current.scale.set(.41+.59*extension,.08+.92*extension-compression, .41+.59*extension);
    jets.current.visible=t>.69 && t<CONTACT;
    jets.current.scale.y=(1.14+.16*Math.sin(t*951)+.13*Math.sin(t*534))*smooth(t,.69,.698)*(1-.6*smooth(t,.86,CONTACT));
  });
  return <>
    <mesh><cylinderGeometry args={[1.11,1.16,.49,12]}/><shaderMaterial vertexShader={surfaceVertex} fragmentShader={thermalBlanket}/></mesh>
    <mesh position-y={.26}><cylinderGeometry args={[1.2,1.2,.079,24]}/><meshStandardMaterial color="#414952"/></mesh>
    <mesh position-y={.34}><boxGeometry args={[1.25,.16,.83]}/><meshStandardMaterial color="#eee3cb"/></mesh>
    <mesh position={[.22,.57,0]}><cylinderGeometry args={[.19,.235,.38,12]}/><meshStandardMaterial color="#8c6948"/></mesh>
    <mesh position={[.22,.78,0]}><cylinderGeometry args={[.265,.25,.06,20]}/><meshStandardMaterial color="#dad9d4"/></mesh>
    {/* Deck-mounted instruments, antenna, foil-wrapped avionics and lenses. */}
    <mesh position={[0,.32,0]}><cylinderGeometry args={[1.145,1.14,.048,24]}/><meshStandardMaterial color="#b8ac95"/></mesh>
    <mesh position={[-.51,.465,.37]}><boxGeometry args={[.54,.24,.39]}/><meshStandardMaterial color="#55596b" metalness={.4}/></mesh>
    <mesh position={[-.52,.475,.574]}><boxGeometry args={[.34,.137,.03]}/><meshStandardMaterial color="#171921"/></mesh>
    <mesh position={[.7,.51,.45]}><cylinderGeometry args={[.135,.17,.33,12]}/><meshStandardMaterial color="#413832"/></mesh>
    <mesh position={[.7,.68,.45]}><cylinderGeometry args={[.14,.15,.045,12]}/><meshStandardMaterial color="#e4d9c9"/></mesh>
    <mesh position={[-.36,.64,-.39]}><cylinderGeometry args={[.024,.043,.61,8]}/><meshStandardMaterial color="#ebe5d7"/></mesh>
    <mesh position={[-.36,.96,-.39]}><boxGeometry args={[.22,.063,.081]}/><meshStandardMaterial color="#444755"/></mesh>
    <mesh position={[.22,.67,0]}><cylinderGeometry args={[.203,.209,.084,16]}/><meshStandardMaterial color="#262c31"/></mesh>
    <group ref={legs} position-y={-.04}>
      {[0,1,2].map(i=><group key={i} rotation-y={i*Math.PI*2/3+.28}>
        <mesh position={[0,-.57,1.46]} rotation-x={-.77}>
          <cylinderGeometry args={[.078,.055,1.61,9]}/><meshStandardMaterial color="#ece2c9" metalness={.35}/>
        </mesh>
        {[-1,1].map(k=><mesh key={k} position={[k*.289,-.55,1.31]} rotation={[-.79,0,k*-.61]}>
          <cylinderGeometry args={[.034,.035,1.17,7]}/><meshStandardMaterial color="#b1a893"/>
        </mesh>)}
        <mesh position={[0,-1.16,2.02]}>
          <cylinderGeometry args={[.15,.31,.14,12]}/><meshStandardMaterial color="#4c4442"/>
        </mesh>
      </group>)}
    </group>
    {Array.from({length:6},(_,i)=><group key={i} rotation-y={i*Math.PI/3}>
      <mesh position={[0,-.31,.89]}>
        <cylinderGeometry args={[.079,.149,.22,10]}/><meshStandardMaterial color="#393837"/>
      </mesh>
      <mesh position={[0,.085,1.17]}><boxGeometry args={[.241,.198,.05]}/><meshStandardMaterial color="#242d38"/></mesh>
      <mesh position={[0,.07,1.21]} rotation-x={Math.PI/2}><cylinderGeometry args={[.061,.061,.08,10]}/><meshStandardMaterial color="#467c92" metalness={.4}/></mesh>
      <mesh position={[0,.045,1.109]}><boxGeometry args={[.36,.28,.1]}/><meshStandardMaterial color="#eee7de"/></mesh>
    </group>)}
    <group ref={jets} position-y={-.4}>
      {Array.from({length:6},(_,i)=><group key={i} rotation-y={i*Math.PI/3}>
        <mesh position={[0,-.59,.94]} rotation-x={-.12}>
          <cylinderGeometry args={[.123,.008,1.22,10]}/>
          <shaderMaterial transparent depthWrite={false} blending={T.AdditiveBlending} vertexShader={surfaceVertex} fragmentShader={common+`
            void main(){
              #include <logdepthbuf_fragment>
              float k=smoothstep(-.6,.45,p.y);
              gl_FragColor=vec4(mix(vec3(1.,.31,.07),vec3(.75,.87,1.),k),k*.86);
            }`}/>
        </mesh>
      </group>)}
    </group>
  </>;
}


// Meter-scale vehicle. The lander leaves its shield and then its
// backshell behind. The ocean capsule retains its shield and floats.
function Vehicle({run,low}){
  const {mars}=run.entry.landing, size=mars?1.45:2.5;
  const ship=useRef(), top=useRef(), base=useRef(), bridle=useRef();
  const uniforms=useMemo(()=>({heat:{value:0}}),[]);
  const segments=low?32:56;
  useFrame(()=>{
    const {t}=run;
    if(t<HANDOFF)return;
    const {sample:s}=run.entry;
    const age=Math.max(0,t-CONTACT)*run.duration;
    const legs=mars?smooth(t,.56,.615):0;
    const tilt=(Math.PI/2+s.gamma)*(1-legs);
    const sway=.047*Math.sin(97*t)*smooth(t,.443,.53)*(1-smooth(t,.68,.82));
    const wave=.104*Math.sin(3.1*age)-.78*Math.sin(5.8*age)*Math.exp(-age*2.05);
    const settle=mars?1.27-.17*Math.exp(-age*1.59)*Math.sin(age*2.98):
      2.015-1.64*(1-Math.exp(-age*4))+wave;
    ship.current.position.y=s.height*1000+settle;
    ship.current.rotation.set(.022*Math.sin(t*77)*(1-smooth(t,.65,.84)),.3+.56*smooth(t,.38,.87),
      tilt+sway+(mars?0:.098*Math.sin(2.14*age)+.21*Math.sin(5.1*age)*Math.exp(-age)), 'ZXY');
    // Compensate roll at the swivel so the three lines separate in view.
    bridle.current.rotation.y=-ship.current.rotation.y;
    if(mars){
      bridle.current.rotation.z=(Math.PI/2+s.gamma)*legs;
      const fall=clamp((t-.519)/.053,0,1), drift=clamp((t-.69)/.067,0,1);
      base.current.visible=fall<1;
      base.current.position.set(3*fall*fall,-20*fall*fall,0);
      base.current.rotation.x=fall*2.4;
      top.current.visible=drift<1;
      top.current.position.set(-12*drift*drift,38*drift*drift,0);
      top.current.rotation.z=.18*drift;
    }
  });
  return <group ref={ship}>
    <group ref={top}>
      <mesh scale={size}>
        <latheGeometry args={[shell,segments]}/>
        <shaderMaterial defines={{TERMINAL:1}} vertexShader={surfaceVertex} fragmentShader={hull} uniforms={uniforms}/>
      </mesh>
      <group ref={bridle} position-y={size*.82}>
        <Parachute run={run}/>
        {!mars && <>
          <Parachute run={run} index={1}/>
          {[0,1,2].map(i=><Parachute key={i} run={run} index={i} main/>)}
        </>}
      </group>
    </group>
    <mesh ref={base} scale={size}>
      <latheGeometry args={[face,segments]}/>
      <shaderMaterial side={T.DoubleSide} vertexShader={surfaceVertex} fragmentShader={shield} uniforms={uniforms}/>
    </mesh>
    {mars && <MarsHardware run={run}/>}
  </group>;
}

// Deterministic ballistic spray on Earth and a low radial dust sheet on
// Mars. One draw call even when hundreds of droplets are airborne.
function Plume({low,uniforms,material}) {
  const seeds=useMemo(()=>{
    const a=new Float32Array((low?410:1080)*3);
    let seed=1224;
    for(let i=0;i<a.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      a[i]=seed/4294967296;
    }
    return a;
  },[low]);
  return <points frustumCulled={false} renderOrder={4}>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[seeds,3]}/></bufferGeometry>
    <shaderMaterial ref={material} uniforms={uniforms} transparent depthWrite={false} vertexShader={`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float altitude,impactTime,pixels;
      uniform bool mars;
      varying float opacity;
      void main(){
        float a=position.x*6.2832;
        float t=impactTime-.4*position.z;
        float h=.09+(3.6+position.y*6.)*t-4.905*t*t;
        float r=1.76+(.84+position.z*5.)*t;
        float size=.059+.178*position.z;
        opacity=.85*smoothstep(.0,.23,h)*step(0.,t);
        if(mars){
          float life=fract(position.z+min(0.,impactTime)*.53)+max(0.,impactTime)*.24;
          r=.86+life*(4.+9.*position.y);
          h=.07+life*life*(.43+position.z*2.4);
          size=.56+1.72*life;
          opacity=.37*(1.-smoothstep(.26,1.,life))*(1.-smoothstep(.1,16.,altitude));
        }
        vec3 p=vec3(r*cos(a),h,r*sin(a));
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        gl_PointSize=clamp(size*pixels/max(gl_Position.w,.1),1.,116.);
        if(opacity<.001)gl_Position=vec4(3.,3.,3.,1.);
        #include <logdepthbuf_vertex>
      }`} fragmentShader={`
      #include <logdepthbuf_pars_fragment>
      uniform bool mars;
      varying float opacity;
      void main(){
        #include <logdepthbuf_fragment>
        float d=length(gl_PointCoord-.5);
        gl_FragColor=vec4(mars?vec3(.94,.61,.35):vec3(.88,.965,1.),opacity*(1.-smoothstep(.0,.5,d)));
      }`}/>
  </points>;
}


// A short moving veil bridges the change from planetary to local units.
// Evaluate it in screen space so both cameras meet on the same frame.
function Handoff({run}){
  const ref=useRef();
  const uniforms=useMemo(()=>({shift:{value:0},tint:{value:new T.Vector3(...(run.id==='Earth'?
    [.53,.69,.81]:[.79,.54,.38]))}}),[run.id]);
  useFrame(()=>{
    const shift=(run.t-HANDOFF)/.014;
    ref.current.visible=Math.abs(shift)<1;
    ref.current.material.uniforms.shift.value=shift;
  });
  return <mesh ref={ref} renderOrder={1000} visible={false} frustumCulled={false} raycast={ignore}>
    <planeGeometry args={[2,2]}/>
    <shaderMaterial uniforms={uniforms} transparent depthWrite={false} depthTest={false}
      vertexShader={`
        varying vec2 tex;
        void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}`}
      fragmentShader={`
        varying vec2 tex;
        uniform float shift;
        uniform vec3 tint;
        ${flightNoise}
        void main(){
          vec2 p=tex*vec2(4.,3.)+vec2(shift*.75,-shift*1.38);
          float w=.63*noise(p)+.27*noise(p*2.51)+.1*noise(p*7.);
          float a=1.-smoothstep(.02,.54+.46*w,abs(shift));
          gl_FragColor=vec4(tint+(w-.35)*.26,a);
        }`}/>
  </mesh>;
}

function Landing({run,low}){
  const {mars}=run.entry.landing;
  const local=useMemo(()=>new T.Scene(),[]);
  const lens=useMemo(()=>new T.PerspectiveCamera(44,1,.09,280000),[]);
  const sky=useRef(),floor=useRef(),particles=useRef(),rocks=useRef();
  const uniforms=useMemo(()=>({mars:{value:mars},altitude:{value:0},travel:{value:0},pixels:{value:0},
    clockTime:{value:0},impactTime:{value:0}}),[mars]);
  // One render per frame. The positive priority replaces Fiber's default
  // pass only while this shot is mounted. Keep the solar camera intact.
  useFrame(({gl,scene,camera,size})=>{
    const {t,entry:e}=run;
    if(!run.origin || run.cancelled || t<HANDOFF){
      gl.render(scene,camera);
      return;
    }
    const s=e.sample, h=s.height*1000;
    const view=camera.view;
    if(view?.enabled){
      const old=lens.view;
      if(!old?.enabled || old.width!==view.width || old.height!==view.height ||
        old.offsetX!==view.offsetX || old.offsetY!==view.offsetY)
        lens.setViewOffset(view.fullWidth,view.fullHeight,view.offsetX,view.offsetY,view.width,view.height);
    }
    else if(lens.view?.enabled || camera.aspect!==lens.aspect){
      lens.aspect=camera.aspect;
      lens.clearViewOffset();
    }
    const wide=Math.max(0,e.view),chase=Math.max(0,-e.view);
    const mobile=lens.aspect<.85;
    const fit=Math.max(mobile?1.35:1, .92/lens.aspect);
    const first=smooth(t,.397,.451);
    const close=smooth(t,mars ? .686:.746,mars ? .776:.88);
    const end=smooth(t,CONTACT,1);
    const main=mars?0:smooth(t,.55,.616);
    const slope=mars?Math.PI/2+s.gamma:0;
    const lift=mars?11*Math.cos(slope):11.2+16*main;
    const x=mars?-11.7*Math.sin(slope)*first*(1-close):0;
    const y=h+(mars?1.27:2)+first*lift*(1-close)-(mars ? .8:1.29)*end;
    const framing=(mobile?1:1.12)*Math.max(1,636/size.height);
    const range=mars?lerp(14,48*framing,first):lerp(22,51*framing,first)+67*main*framing;
    const near=(mars?14-5.2*smooth(t,.79,.924)+3*end:18-3*end)*Math.max(1,556/size.height);
    const distance=lerp(range,near,close)*fit*(1+.57*wide+.25*chase);
    const az=lerp(-.46+.76*smooth(t,.35,.57)-.53*main+.89*smooth(t,.697,1),-1.18,chase);
    const elevation=lerp(.035+.24*smooth(t,.355,.415)-.29*first+.37*smooth(t,.635,.82)+
      (mars?0:.23*smooth(t,.603,.692)*(1-smooth(t,.7,.78)))
      -.23*smooth(t,.82,.938)+.102*end,.39,chase)+.14*wide;
    const flat=distance*Math.cos(elevation);
    lens.position.set(x+flat*Math.sin(az),y+distance*Math.sin(elevation),flat*Math.cos(az));
    lens.lookAt(x,y,0);
    const age=(t-CONTACT)*run.duration;
    for(const material of [sky.current,floor.current,particles.current]){
      const u=material.uniforms;
      u.altitude.value=h;
      u.clockTime.value=t*run.duration;
      u.impactTime.value=age;
      u.travel.value=s.x-e.landing.samples.at(-1).x;
      u.pixels.value=size.height*gl.getPixelRatio();
    }
    particles.current.visible=mars?h<17:age>0 && age<2.5;
    if(rocks.current)rocks.current.visible=h<360;
    gl.render(local,lens);
  },1);
  return createPortal(<>
    <hemisphereLight args={[mars?'#ffecdc':'#f3faff',mars?'#ab593e':'#5786ae',1.83]}/>
    <directionalLight position={[4,6,-4]} color="#ffebc8" intensity={2.23}/>
    <mesh frustumCulled={false} renderOrder={-100}>
      <planeGeometry args={[2,2]}/>
      <shaderMaterial ref={sky} uniforms={uniforms} depthWrite={false} depthTest={false} vertexShader={`
        varying vec3 ray;
        void main(){
          vec2 slope=(position.xy+projectionMatrix[2].xy)/vec2(projectionMatrix[0].x,projectionMatrix[1].y);
          ray=vec3(slope,-1.)*mat3(viewMatrix);
          gl_Position=vec4(position.xy,0.,1.);
        }`} fragmentShader={backdrop}/>
    </mesh>
    <mesh frustumCulled={false} renderOrder={-50}>
      <planeGeometry args={[2,2,low?78:138,low?78:138]}/>
      <shaderMaterial ref={floor} uniforms={uniforms} side={T.DoubleSide} vertexShader={groundVertex} fragmentShader={groundFragment}/>
    </mesh>
    {mars && <group ref={rocks}><Rocks low={low}/></group>}
    <Vehicle run={run} low={low}/>
    {!mars && <WaterCrown run={run}/>}
    <Plume low={low} uniforms={uniforms} material={particles}/>
    <Handoff run={run}/>
  </>,local);
}
