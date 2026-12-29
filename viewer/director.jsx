import React, {useEffect, useMemo, useRef, useState} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';

const {clamp,smootherstep:smooth,lerp} = T.MathUtils;
const Y = new T.Vector3(0,1,0);
const X = new T.Vector3(1,0,0);
const Z = new T.Vector3(0,0,1);
const shots = {
  flyby: ['Cinematic flyby',16,'The camera tracks this object through approach, closest view and departure.'],
  entry: ['Atmospheric entry',18,'An enlarged capsule follows an illustrative descent. Heating peaks before the capsule slows.'],
  flare: ['Solar flare & CME',16,'The flare brightens first. In this example an expanding cloud of plasma follows. Many flares have no ejection.'],
  burn: ['Thruster pulse',9,'Illustrative propulsion test. No burn is applied to the mission trajectory.'],
};
// Approximate interface, peak heating, and end heights in km. These are
// illustrative flight profiles, not solutions for a particular vehicle.
const entries = {
  Earth:[122,67,32,'#86cfff'], Mars:[125,42,14,'#ffae73'], Venus:[180,96,55,'#ffda98'],
  Titan:[1100,300,78,'#ffba77']
};

function altitude(run) {
  const [a,b,c] = entries[run.id];
  const x = smooth(run.t,.15,.84);
  return x<.56 ? lerp(a,b,x/.56) : lerp(b,c,(x-.56)/.44);
}

function label(run) {
  const t=run.t;
  if (run.done) return 'Complete';
  if (!run.origin) return 'Framing target';
  switch(run.kind) {
    case 'entry':return (t<.18?'Approach':t<.43?'Entry interface':t<.61?'Peak heating':t<.84?'Deceleration':'Exit view')+
      ' · ~'+Math.round(altitude(run))+' km';
    case 'flare':return t<.2?'Active region':t<.34?'Flare brightening':t<.73?'Expanding plasma':'Dispersal';
    case 'burn':return t<.26?'Acquire spacecraft':t<.75?(run.ion?'Electric propulsion':'Correction pulses'):'Coast';
    default:return t<.37?'Approach':t<.63?'Closest view':'Departure';
  }
}

export function newShot(id,kind,reduced) {
  return {
    id,kind,duration:shots[kind][1],paused:reduced,t:reduced ? .5 : 0,
    ion:id==='Psyche spacecraft'||id==='BepiColombo',
    orientation:new T.Quaternion(), start:new T.Quaternion(), rotation:new T.Quaternion(),
    capsule:new T.Vector3(), aim:new T.Vector3(), direction:new T.Vector3(),
    eye:new T.Vector3(), axis:new T.Vector3(), right:new T.Vector3()
  };
}

export function DirectorPanel({id, powered, ready, run, play, stop}) {
  const [,redraw]=useState(0);
  const time=useRef(), status=useRef();
  useEffect(()=>{
    if(!run) return;
    const update=()=>{
      if(!time.current) return;
      time.current.value=Math.round(run.t*1000);
      const note=label(run);
      if(status.current.textContent!==note) status.current.textContent=note;
    };
    run.draw=update;
    run.complete=()=>redraw(v=>v+1);
    update();
    return ()=>{run.draw=run.complete=null;};
  },[run]);
  if(!ready) return null;
  const special=id==='Sun'?'flare':entries[id]?'entry':powered?'burn':null;
  if(!run) return <div className="object-feature" aria-label="Camera director">
    <button type="button" onClick={()=>play('flyby')}>Cinematic flyby</button>
    {special && <button type="button" onClick={()=>play(special)}>{shots[special][0]}</button>}
  </div>;
  const toggle=()=>{
    if(run.done) {run.t=0;run.done=false;}
    run.paused=!run.paused;
    redraw(v=>v+1);
  };
  return <section aria-label="Camera director" style={{border:'1px solid #ffbd8736',borderRadius:8,background:'#e9904c0a',padding:'10px 12px',marginBottom:12}}>
    <div style={{display:'flex',alignItems:'center',gap:8,justifyContent:'space-between'}}>
      <b style={{fontSize:14}}>{shots[run.kind][0]}</b>
      <button type="button" aria-label="End simulation" onClick={stop}>×</button>
    </div>
    <div style={{fontSize:12,color:'#ffcb9e',marginBlock:5,fontVariantNumeric:'tabular-nums'}} ref={status}>{label(run)}</div>
    <input aria-label="Simulation progress" type="range" ref={time} min="0" max="1000" defaultValue={run.t*1000}
      style={{display:'block',width:'100%',margin:'7px 0 10px',accentColor:'#ffba86'}}
      onInput={e=>{run.paused=true;run.t=Number(e.currentTarget.value)/1000;run.done=run.t===1;run.draw?.();redraw(v=>v+1);}}/>
    <div className="object-feature">
      <button type="button" onClick={toggle}>{run.done?'Replay':run.paused?'Play shot':'Pause shot'}</button>
      {!run.done && <button type="button" onClick={()=>{run.t=0;run.paused=false;redraw(v=>v+1);}}>Restart</button>}
      <select aria-label="Shot speed" defaultValue={run.speed||1} onChange={e=>{run.speed=+e.target.value;}} style={{width:'auto',marginLeft:'auto'}}>
        {[.5,1,2].map(x=><option key={x} value={x}>{x}×</option>)}
      </select>
    </div>
    <div style={{color:'#b8c5d4',fontSize:12,lineHeight:1.5}}>
      {run.kind!=='flyby' && <strong>Simulation · </strong>}{shots[run.kind][2]} Drag or zoom for manual control.
    </div>
  </section>;
}

// All coordinates here are relative to the selected object. Move only the
// camera. Never feed camera offsets, capsule positions or thrust into the ephemeris.
export function directShot(run,camera,radius,sun,ring,dt,craft) {
  if(!run.origin){
    run.origin=camera.position.clone();
    run.craft=!!craft;
    const forward=run.direction.copy(camera.position).normalize();
    run.initial=forward.clone();
    if (sun.lengthSq()>0 && run.kind!=='burn') {
      const light=run.axis.copy(sun).normalize();
      // Approach from a three-quarter lit aspect. Retain the viewer's side.
      const side=run.right.copy(forward).projectOnPlane(light);
      if(side.lengthSq()<.0001) side.crossVectors(Math.abs(light.y)>.96?X:Y,light);
      forward.copy(light).addScaledVector(side.normalize(),.47).normalize();
    }
    if(run.kind==='entry') forward.y=clamp(forward.y,-.56,.56);
    if(run.kind==='burn' && craft) {
      // Avoid sightlines directly up or down the exhaust axis.
      const axis=run.axis.copy(Z).applyQuaternion(craft.quaternion);
      if(Math.abs(forward.dot(axis))>.72) {
        forward.set(1,.24,.33).normalize().applyQuaternion(craft.quaternion);
      }
    }
    forward.normalize();
    run.right.crossVectors(Math.abs(forward.y)>.995?X:Y,forward).normalize();
    run.axis.crossVectors(forward,run.right);
    run.orientation.setFromRotationMatrix(new T.Matrix4().makeBasis(run.right,run.axis,forward));
    // Use only direction for the transition, independent of local roll.
    run.end=new T.Quaternion().setFromUnitVectors(run.initial,forward);
  }
  if(!run.paused) run.t=Math.min(1,run.t+Math.min(dt,.1)*(run.speed||1)/run.duration);
  const t=run.t, fit=1/Math.min(camera.aspect,1);
  const enter=smooth(t,0,.21), exit=smooth(t,.79,1);
  const weight=enter*(1-exit);
  const dist=run.origin.length()/radius;
  const {direction,eye,aim,rotation,orientation}=run;
  aim.set(0,0,0);
  let range;
  if (run.kind==='flyby') {
    // A tangent pass in a sunlit plane. Blend the approach in log radius
    // so the same controller works from metres to astronomical units.
    const u=2*smooth(t,.06,.94)-1;
    const near=Math.max(run.craft ? 2.84 : 2.16,ring*1.37)*Math.sqrt(fit);
    const along=7.6*u;
    range=Math.hypot(near,along);
    eye.set(along,.18*Math.cos(u*Math.PI),near).normalize().applyQuaternion(orientation);
    rotation.setFromUnitVectors(run.initial,eye);
    direction.copy(run.initial).applyQuaternion(rotation.slerp(run.start,1-weight));
  } else {
    range=(run.kind==='burn'?3.4:run.kind==='flare'?4.92:3.6)*fit;
    direction.copy(run.initial).applyQuaternion(rotation.copy(run.start).slerp(run.end,weight));
    if(run.kind==='entry') {
      const u=smooth(t,.12,.86);
      const phi=lerp(-.33,.32,u);
      const h=altitude(run)/run.km;
      const tight=smooth(t,.05,.36)*(1-smooth(t,.70,.98));
      run.capsule.set(Math.sin(phi),0,Math.cos(phi)).multiplyScalar(1+h);
      run.angle=phi;
      // Offset behind and above the vehicle to frame the atmospheric limb.
      eye.set(-.19*fit,.042*fit,.063*fit).applyAxisAngle(Y,phi).add(run.capsule).applyQuaternion(orientation);
      range=lerp(range,eye.length(),tight);
      direction.lerp(eye.normalize(),tight).normalize();
      aim.copy(run.capsule).applyQuaternion(orientation).multiplyScalar(radius*tight);
    }
    if (run.kind==='flare') aim.copy(run.right).multiplyScalar(.68*radius*weight);
  }
  const r=Math.exp(lerp(Math.log(dist),Math.log(range),weight));
  camera.position.copy(direction).multiplyScalar(radius*r);
  camera.lookAt(aim);
  if(t>=1&&!run.done){run.paused=run.done=true;run.complete?.();}
  if(run.rendered!==t || !run.drawn) {run.rendered=t;run.drawn=true;run.draw?.();}
}

// Exposure of the survey background responds to illuminated solid angle.
// The Sun's own visibility (including eclipses) is handled by solarMeter.
export function skyAdaptation() {
  const eye=new T.Vector3(), light=new T.Vector3();
  let gain=1;
  return (camera,center,sun,radius,glare,dt,instant)=>{
    let reflected=0;
    if(center && center!==sun && radius>0) {
      eye.subVectors(camera.position,center);
      const fraction=radius*camera.projectionMatrix.elements[5]/Math.max(radius,eye.length());
      light.subVectors(sun,center);
      const phase=(1+light.normalize().dot(eye.normalize()))*.5;
      reflected=smooth(fraction,.055,.94)*Math.sqrt(clamp(phase,0,1));
    }
    const target=1/(1+8*reflected+22*glare);
    gain=instant ? target : T.MathUtils.damp(gain,target,target<gain?5:1.2,Math.min(.1,dt));
    return gain;
  };
}

const noPick=()=>{};
const emission={transparent:true,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true};

// A compact, optically thin plume with a hot core and a soft edge.
// Cone geometry tapers toward +Y in local space.
function Plume({tint,length,width,opacity=1}) {
  const uniforms=useMemo(()=>({tint:{value:new T.Color(tint)},strength:{value:opacity}}),[tint,opacity]);
  return <mesh position={[0,length/2,0]} raycast={noPick}>
    <coneGeometry args={[width,length,14,5,true]}/>
    <shaderMaterial {...emission} uniforms={uniforms} vertexShader={`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying float v, facing;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        facing=abs(dot(normalize(normalMatrix*normal),normalize(-p.xyz)));
        v=uv.y;
        gl_Position=projectionMatrix*p;
        #include <logdepthbuf_vertex>
      }`} fragmentShader={`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 tint;
      uniform float strength;
      varying float v, facing;
      void main(){
        #include <logdepthbuf_fragment>
        float intensity=pow(max(0.,1.-v),1.38)*smoothstep(.0,.58,facing);
        gl_FragColor=vec4(mix(tint,vec3(1.),.56*intensity),intensity*strength);
        #include <colorspace_fragment>
      }`}/>
  </mesh>;
}

export function Thrusters({run}) {
  const jets=useRef();
  const previous=useRef();
  useFrame(()=>{
    const node=jets.current;
    // NASA assets are framed by a bounding sphere which includes antennas
    // and long solar arrays. Anchor the illustrative jets to the dense bus
    // instead of the often empty centre of that sphere. Sample only on load.
    const model=node.parent.children.find(c=>c!==node)?.children[0];
    if(model && model!==previous.current) {
      previous.current=model;
      model.updateWorldMatrix(true,true);
      const local=new T.Matrix4().copy(node.parent.matrixWorld).invert();
      const point=new T.Vector3(), transform=new T.Matrix4();
      const axes=[[],[],[]];
      model.traverse(part=>{
        const a=part.geometry?.attributes?.position;
        if(!a || !part.isMesh) return;
        transform.multiplyMatrices(local,part.matrixWorld);
        const stride=Math.max(1,Math.ceil(a.count/128));
        for(let i=0;i<a.count;i+=stride){
          point.fromBufferAttribute(a,i).applyMatrix4(transform);
          axes[0].push(point.x);axes[1].push(point.y);axes[2].push(point.z);
        }
      });
      if(axes[0].length) node.position.fromArray(axes.map(a=>a.sort((a,b)=>a-b)[a.length>>1]));
    }
    const t=run.t;
    jets.current.visible=!!run.origin && t>.26 && t<.75;
    const pulse=run.ion ? 1 : Math.max(0,Math.cos((t-.5)*Math.PI*10))**.6;
    const power=pulse*smooth(t,.26,.32)*(1-smooth(t,.68,.75));
    jets.current.scale.set(1,1,Math.max(.001,power*(1+.045*Math.cos(t*185))));
    if(power<.04) jets.current.visible=false;
  });
  return <group ref={jets} visible={false}>
    {[-1,1].map(side=><group key={side} position={[.042*side,0,0]} rotation={[Math.PI/2,0,-side*.065]}>
      <Plume length={run.ion?1.32:1.08} width={.064} tint={run.ion?'#4b87ff':'#ffa165'} opacity={.46}/>
      <Plume length={.72} width={.034} tint="#ccefff" opacity={.88}/>
    </group>)}
  </group>;
}

function Entry({run}) {
  const ship=useRef(), heat=useRef(), shock=useRef(), shell=useRef();
  useFrame(()=>{
    const t=run.t;
    const power=smooth(t,.19,.48)*(1-smooth(t,.55,.84));
    ship.current.position.copy(run.capsule);
    ship.current.rotation.y=run.angle||0;
    heat.current.visible=power>.005;
    heat.current.scale.set(.75+.25*power,.75+.25*power,1);
    heat.current.scale.y=Math.max(.001,power*(1+.06*Math.sin(t*133)));
    shock.current.material.opacity=power*.85;
    shell.current.material.emissiveIntensity=power*2.2;
  });
  return <group ref={ship} scale={.004}>
    <group rotation={[0,0,Math.PI/2+.07]}>
      <mesh ref={shell} raycast={noPick}>
        <cylinderGeometry args={[.38,1,.84,22]}/>
        <meshStandardMaterial color="#d5c3a4" emissive="#d14512" emissiveIntensity={0} roughness={.6}/>
      </mesh>
      <mesh position={[0,-.42,0]} scale={[1,.29,1]} raycast={noPick}>
        <sphereGeometry args={[1,20,10]}/><meshBasicMaterial color="#45332d"/>
      </mesh>
      <mesh ref={shock} position={[0,-.45,0]} scale={[1,.52,1]} raycast={noPick}>
        <sphereGeometry args={[1.18,22,12,0,Math.PI*2,Math.PI/2,Math.PI/2]}/>
        <meshBasicMaterial {...emission} color="#ffd8aa"/>
      </mesh>
      <group ref={heat} position={[0,-.32,0]}>
        <Plume tint={entries[run.id][3]} width={1.09} length={7.2} opacity={.52}/>
        <Plume tint="#ff742b" width={1.34} length={14} opacity={.37}/>
        <Plume tint="#ff4917" width={1.78} length={23} opacity={.14}/>
      </group>
    </group>
  </group>;
}

// A bright loop arcade, then a broader expanding front. The shell is
// limb-brightened by the view-normal angle rather than a screen-space sprite.
function Eruption({run,low}) {
  const jet=useRef(), front=useRef(), patch=useRef();
  const loops=useMemo(()=>{
    const arcs=[];
    for(let i=0;i<(low?6:12);i++){
      const a=i*2.39996, width=.09+.033*Math.sin(a);
      const curve=new T.CatmullRomCurve3(Array.from({length:19},(_,j)=>{
        const v=Math.PI*j/18, h=Math.sin(v);
        return new T.Vector3(width*Math.cos(v)*(1+.63*h),.045*Math.sin(a+v),.38*h*(.76+.24*Math.cos(a)));
      }));
      arcs.push(curve);
    }
    return arcs;
  },[low]);
  const uniforms=useMemo(()=>({energy:{value:0},phase:{value:0}}),[]);
  useFrame(()=>{
    const t=run.t;
    const flash=smooth(t,.12,.24)*(1-smooth(t,.24,.5));
    const rise=smooth(t,.19,.96);
    const power=smooth(t,.17,.32)*(1-smooth(t,.62,.94));
    patch.current.scale.setScalar(.025+.105*flash);
    patch.current.material.opacity=.84*flash;
    jet.current.scale.z=.16+.58*flash+rise*.72;
    jet.current.visible=t>.08&&t<.96;
    for (const arc of jet.current.children) arc.material.opacity=(.16+.64*flash+.23*power)*smooth(t,.08,.2)*(1-smooth(t,.65,.96));
    front.current.visible=power>.001;
    front.current.position.z=0;
    front.current.scale.set(.055+.59*rise,.105+.72*rise,.15+1.78*rise);
    front.current.material.uniforms.energy.value=power;
    front.current.material.uniforms.phase.value=rise;
  });
  return <group rotation={[-.46,1.17,1.25]}>
    <group position={[0,0,1.006]}>
      <mesh ref={patch} raycast={noPick}>
        <sphereGeometry args={[1,16,12]}/><meshBasicMaterial {...emission} color="#fff8db"/>
      </mesh>
      <group ref={jet}>
        {loops.map((curve,i)=><mesh key={i} raycast={noPick}>
          <tubeGeometry args={[curve,24,.0028+(i%3)*.0016,5,false]}/>
          <meshBasicMaterial {...emission} color={i%3?'#ff6522':'#ffde94'}/>
        </mesh>)}
      </group>
      <mesh ref={front} raycast={noPick}>
        <sphereGeometry args={[1,low?32:56,low?18:32]}/>
        <shaderMaterial {...emission} uniforms={uniforms} vertexShader={`
          #include <common>
          #include <logdepthbuf_pars_vertex>
          varying vec3 n;
          varying float limb;
          uniform float phase;
          void main(){
            n=normal;
            float along=.5+.5*n.z;
            float swell=sin(15.*n.y+8.*phase)*sin(9.*n.x-3.*phase);
            // Taper the flanks toward the active region, leaving an
            // open, ray-filled cavity behind a rounded leading front.
            vec3 shell=vec3(position.xy*(.13+.96*along),along);
            shell.y+=.085*sin(along*4.-phase*3.)*along;
            vec4 p=modelViewMatrix*vec4(shell*(1.+.025*swell),1.);
            vec3 normalCone=vec3(n.xy,n.z*(.25+along)-.33);
            limb=1.-abs(dot(normalize(normalMatrix*normalCone),normalize(-p.xyz)));
            gl_Position=projectionMatrix*p;
            #include <logdepthbuf_vertex>
          }`} fragmentShader={`
          #include <common>
          #include <logdepthbuf_pars_fragment>
          varying vec3 n;
          varying float limb;
          uniform float energy,phase;
          void main(){
            #include <logdepthbuf_fragment>
            float az=atan(n.y,n.x);
            float striae=.56+.24*sin(33.*az+n.z*5.-phase*9.)+.19*sin(84.*az+n.z*9.);
            float wisps=.62+.18*sin(36.*n.z+az*4.-phase*6.)+.2*sin(92.*n.z+az*3.);
            float rim=pow(max(0.,limb),1.7);
            float front=smoothstep(.6,.99,n.z);
            float density=.29*striae+.75*rim*wisps+front*.29*wisps;
            gl_FragColor=vec4(mix(vec3(1.,.1,.012),vec3(1.,.48,.13),rim),energy*density);
            #include <colorspace_fragment>
          }`}/>
      </mesh>
    </group>
  </group>;
}

export function ShotEffects({run,low}) {
  const anchor=useRef();
  useFrame(()=>{
    anchor.current.visible=!!run.origin;
    anchor.current.quaternion.copy(run.orientation);
    anchor.current.scale.setScalar(run.radius||1);
  });
  return <group ref={anchor} visible={false}>
    {run.kind==='entry'?<Entry run={run}/>:<Eruption run={run} low={low}/>}
  </group>;
}
