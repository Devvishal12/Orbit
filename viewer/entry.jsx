import React,{useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';

const {clamp,lerp,smootherstep:smooth} = T.MathUtils;

// Generic ballistic capsules, not historical spacecraft. Density anchors
// [altitude km, kg/m³] approximate quiet, mean atmospheres. Interpolate log
// density so scale heights vary along the path. SI units in the integrator.
// These are approximate profiles, not mission telemetry. Winds, lift,
// ablation mass loss and parachutes are outside this entry model.
export const entries = {
  Earth: {radius:6371, g:9.81, start:122, speed:7800, angle:3.6, beta:330, terminal:800,
    air:[[0,1.225],[20,.089],[30,.0184],[40,.003996],[50,.00103],[60,3.1e-4],[70,8.3e-5],[80,1.85e-5],[90,3.4e-6],[100,5.6e-7],[122,1.9e-8]],
    limb:'#59bcff', edge:'#8bf1ff', wake:'#ec5225'},
  Mars: {radius:3389.5, g:3.71, start:125, speed:5750, angle:14, beta:116, terminal:575,
    air:[[0,.020],[20,.0027],[40,3.1e-4],[60,3.2e-5],[80,2.7e-6],[100,1.7e-7],[125,7e-9]],
    limb:'#ff995e', edge:'#fff0c7', wake:'#ff5827'},
  Venus: {radius:6052, g:8.87, start:180, speed:11450, angle:29, beta:185, terminal:780,
    air:[[0,65],[40,4.4],[55,.94],[65,.21],[75,.034],[85,.0044],[95,4.5e-4],[105,5.8e-5],[120,2.4e-6],[150,1.5e-9],[180,1.2e-11]],
    limb:'#ffcc77', edge:'#fff7ce', wake:'#ff8a2c'},
  Titan: {radius:2575, g:1.352, start:1100, speed:6000, angle:65, beta:40, terminal:510,
    air:[[0,5.3],[50,.64],[100,.12],[150,.029],[200,.0068],[300,2.8e-4],[400,1.7e-5],[500,1.3e-6],[700,1.9e-8],[900,7e-10],[1100,4e-11]],
    limb:'#f6ae4c', edge:'#c4a2ff', wake:'#fd6748'}
};

function rates(p,h,v,gamma) {
  const R=p.radius*1000, r=R+h;
  const upper=p.air.findIndex(a=>a[0]*1000>=h);
  const i=upper<0?p.air.length-1:Math.max(1,upper);
  const [h0,d0]=p.air[i-1], [h1,d1]=p.air[i];
  const density=d0*(d1/d0)**clamp((h*.001-h0)/(h1-h0),0,1);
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

const X=new T.Vector3(1,0,0), Y=new T.Vector3(0,1,0), Z=new T.Vector3(0,0,1);
export function prepareEntry(id) {
  const data=trajectory(id);
  const last=data.states.at(-1);
  return {...data, sample:{}, camera:'Track', view:0, q:new T.Quaternion(), pose:new T.Quaternion(),
    path:new T.Quaternion(), offset:new T.Vector3(),
    // Enlarge the demonstration craft but keep its hull clear of the ground.
    size:Math.min(.006,last.height*.75/entries[id].radius)};
}

// Warp presentation time around the heating maximum. Interpolate the
// integrated states, including the same flight path angle used by the shield.
function stateAt(data,t,out) {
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
  return (run.done?'Complete':s.phase)+' · '+Math.round(s.height)+' km · '+s.speed.toFixed(2)+' km/s';
}

export function entryCamera(run,camera,radius,dt) {
  const {t,entry:e,orientation}=run;
  const {q,pose,path,offset}=e;
  const s=stateAt(e,t,e.sample);
  const h=s.height/run.km;
  const close=smooth(t,.055,.29)*(1-smooth(t,.76,.99));
  const join=smooth(t,0,.14)*(1-smooth(t,.87,1));
  const desired=e.camera==='Chase' ? -1 : e.camera==='Wide' ? 1 : 0;
  e.view=run.reduced ? desired : T.MathUtils.damp(e.view,desired,4.5,Math.min(dt,.1));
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
const common=`
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec3 p,n,v;
  uniform float heat, phase;
  uniform vec3 edge,wake;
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
    float l=max(0.,dot(N,normalize(vec3(-.48,-.27,.8))));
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
    if(!run.origin || s.height==null)return;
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
