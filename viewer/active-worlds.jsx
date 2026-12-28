import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';

// The magnetic tilts and oval sizes are representative. The curtains are
// false colour on the giants, where much of the emission is ultraviolet.
const ovals = {
  Earth:   [9.4, 22, .09, '#47ffae', '#ef539f'],
  Jupiter: [10, 16, .056, '#48caff', '#a56cff'],
  Saturn:  [.01, 14, .062, '#59e7ff', '#b684ff'],
};
export const highlights = {
  Earth: ['aurora','Aurora view','Oxygen and nitrogen emit light when energetic particles strike the upper atmosphere. Look for green curtains and reddish upper edges on the night side.','sun/auroras'],
  Jupiter: ['aurora','Aurora view','Jupiter’s rotating magnetic field channels particles toward two polar ovals. Some of the plasma comes from Io. Ultraviolet light is shown in false colour.','jupiter/jupiter-facts'],
  Saturn: ['aurora','Aurora view','Saturn’s magnetic and rotation axes nearly coincide. Its polar emissions are shown in false colour above the rings.','saturn/facts'],
  Io: ['plumes','Volcanic plumes','Tidal heating drives volcanism. Gas and fine material rise in plumes, with slower particles arcing back to the surface. Look for the warm glow at the vents.','jupiter/jupiter-moons/io'],
  Enceladus: ['plumes','South polar jets','Ice grains and water vapour escape along fractures called tiger stripes. Some particles supply Saturn’s E ring. Look below the south pole.','saturn/moons/enceladus'],
  Moon: ['shine','Earthshine','Sunlight reflected from Earth lights the dark lunar hemisphere. The effect is strongest near new Moon. This example pauses on 12 April 2024. Choose Live to return to today.','moon/moon-phases'],
};

export function highlightView(id, relative, pole, aspect) {
  const sun = relative.Sun.clone().normalize();
  const fit = Math.min(1,aspect);
  if (id === 'Moon') return relative.Earth.clone().setLength(4.35/fit);
  if (id === 'Io') {
    // See the large plume broadside against space, from the brighter side.
    const side = new THREE.Vector3(.52,.045,Math.sign(sun.z) || 1);
    return side.setLength(4.35/fit);
  }
  if (id === 'Enceladus') {
    sun.y = 0;
    return sun.normalize().setY(-.32).setLength(6.25/fit);
  }
  const axis = pole.clone();
  if (axis.dot(sun) > 0) axis.negate();
  const dusk = sun.projectOnPlane(axis).normalize();
  return axis.addScaledVector(dusk,id === 'Earth' ? -.52 : .58)
    .setLength((id === 'Saturn' ? 6.75 : 4.05)/fit);
}

function curtains(segments) {
  // Both poles share a single indexed draw. Two neighbouring folds per pole.
  const xyz=[], index=[];
  for (const sign of [-1,1]) for (let band=1;band<=2;band++) {
    for (let i=0;i<=segments;i++) {
      const start=xyz.length/3;
      const a=i*2*Math.PI/segments;
      xyz.push(a,0,sign*band,a,1,sign*band);
      if(i) index.push(start-2,start-1,start,start,start-1,start+1);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setIndex(index);
  return g;
}

const curtainVertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform float clock, oval, height;
  uniform vec3 sunPosition;
  varying vec4 ribbon;
  void main(){
    float a=position.x, h=position.y, pole=sign(position.z), sheet=abs(position.z)-1.;
    float f=a + pole*1.71 + sheet*.064;
    float w=.013*sin(3.*f+clock*.36)+.009*sin(8.*f-clock*.29)
            +.005*sin(19.*f+clock*.7)+.002*sin(46.*f-clock*.5);
    float angle=oval + w + sheet*.021 - h*.027;
    vec3 n=vec3(cos(a)*sin(angle),pole*cos(angle),sin(a)*sin(angle));
    vec3 center=modelMatrix[3].xyz;
    vec3 normal=normalize(mat3(modelMatrix)*n);
    float light=dot(normal,normalize(sunPosition-center));
    float amplitude=.76+.16*sin(7.*f+clock*.44)+.08*sin(16.*f-clock);
    vec3 p=n*(1.011+height*h*amplitude);
    ribbon=vec4(f,h,sheet,light);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    #include <logdepthbuf_vertex>
  }
`;
const curtainFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  varying vec4 ribbon;
  uniform vec3 lowTint, highTint;
  uniform float clock, daylight, strength;
  void main(){
    #include <logdepthbuf_fragment>
    float a=ribbon.x,h=ribbon.y;
    float streak=sin(81.*a+clock*1.1+2.*sin(23.*a-clock*.72));
    float sector=.58+.23*sin(5.*a-clock*.47)+.15*sin(11.*a+clock*.8);
    float column=smoothstep(0.,.13,h)*pow(max(0.,1.-h),1.24);
    float dark=mix(1.,daylight,smoothstep(-.25,.09,ribbon.w));
    float alpha=column*dark*sector*(1.14+.26*streak)*(1.-.48*ribbon.z);
    vec3 tint=mix(lowTint,highTint,smoothstep(.28,.91,h));
    gl_FragColor=vec4(tint,1.42*strength*alpha);
    #include <colorspace_fragment>
  }
`;

// Reproducible launch vectors. No frame-by-frame CPU particle simulation.
function vents(ice,count) {
  let seed = 7123;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const xyz=[], lateral=[], params=[];
  for(let i=0;i<count;i++){
    const vent=i%7;
    const n=ice ? new THREE.Vector3((vent-3)*.047,-1,.08*Math.sin(vent*4)) :
      new THREE.Vector3(...(vent<4 ? [1,-.30,.04] : vent<6 ? [-.87,.55,-.10] : [.09,.91,.38]));
    n.normalize();
    const u=new THREE.Vector3().crossVectors(n,new THREE.Vector3(0,0,1)).normalize();
    const v=new THREE.Vector3().crossVectors(n,u);
    const a=random()*Math.PI*2, spread=random()**1.4;
    const speed=ice ? .4+random()*.58 : (.84+random()*.16)*(vent<4 ? 1 : .74);
    const side=ice ? .14*spread : (.10+.33*Math.sqrt(spread))*speed;
    u.multiplyScalar(side*Math.cos(a)+(ice?(vent-3)*.058:0));
    u.addScaledVector(v,side*Math.sin(a));
    xyz.push(n.x,n.y,n.z);
    lateral.push(u.x,u.y,u.z);
    params.push(random(),speed,!ice && i%9===0 ? -random() : random());
  }
  const g=new THREE.BufferGeometry();
  for(const [name,data] of [['position',xyz],['lateral',lateral],['params',params]])
    g.setAttribute(name,new THREE.Float32BufferAttribute(data,3));
  return g;
}

const ventVertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec3 lateral,params;
  uniform float clock, pixels, strength;
  uniform bool ice;
  varying vec4 plume;
  void main(){
    bool incandescent=params.z<0.;
    float speed=params.y;
    float t=fract(params.x+clock*(ice ? .18 : .145)/speed);
    // Gas and ice escaping the small moon expand in fans. On Io the
    // dust follows a ballistic envelope with a maximum height ~300 km.
    float rise=ice ? t*speed*(1.-t*.15) : .66*speed*speed*t*(1.-t);
    vec3 p=position*(1.001+rise)+lateral*t;
    float haze=mix(.5,1.,abs(params.z));
    float fade=1.-smoothstep(ice ? .23 : .35,1.,t);
    float core=1.-smoothstep(0.,.23,t);
    vec3 color=ice ? vec3(.67,.85,1.) : mix(vec3(.59,.71,.94),vec3(1.,.29,.05),core);
    if(incandescent){
      // Warm, low ejecta around the vent, below the pale canopy.
      p=position*(1.004+.026*t*(1.-t)) + lateral*(.04+.13*t);
      color=vec3(1.,.22,.014);
      fade=(1.-t)*1.8;
    }
    plume=vec4(color,fade*haze*strength*(ice ? .19 : .086));
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    float scale=incandescent ? .073 : .014+.033*t+.017*params.z;
    gl_PointSize=clamp(scale*pixels,1.,12.);
    #include <logdepthbuf_vertex>
  }
`;
const ventFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  varying vec4 plume;
  void main(){
    #include <logdepthbuf_fragment>
    vec2 p=2.*gl_PointCoord-1.;
    float falloff=max(0.,1.-dot(p,p));
    gl_FragColor=vec4(plume.rgb,plume.a*falloff*falloff);
  }
`;

const noHit=()=>null;
export function WorldActivity({id, motion, radius, tier, sunPosition, anchor}) {
  const mesh=useRef();
  const oval=ovals[id], ice=id==='Enceladus';
  const low=tier==='Low';
  const geometry=useMemo(()=>oval?curtains(low?104:224):vents(ice,low?960:2600),[oval,ice,low]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  const uniforms=useMemo(()=>({
    sunPosition:{value:sunPosition}, clock:{value:0}, strength:{value:0}, pixels:{value:0}, ice:{value:ice},
    ...(oval && {
      oval:{value:oval[1]*Math.PI/180}, height:{value:oval[2]},
      lowTint:{value:new THREE.Color(oval[3])}, highTint:{value:new THREE.Color(oval[4])},
      daylight:{value:id==='Earth' ? .015 : .24},
    }),
  }),[sunPosition,id,ice,oval]);

  useFrame(({camera,size,gl},delta)=>{
    if(!mesh.current || !anchor.current) return;
    const obj=mesh.current, state=motion.current;
    const distance=camera.position.distanceTo(anchor.current.position);
    const pixels=.5*size.height*camera.projectionMatrix.elements[5]*radius/Math.max(distance,1e-16);
    obj.visible=pixels>10 && !state.studioPositions;
    if(!obj.visible)return;
    const u = obj.material.uniforms;
    u.pixels.value=pixels*gl.getPixelRatio();
    u.strength.value=THREE.MathUtils.smoothstep(pixels,10,65)*(low&&!oval?1.85:1);
    if(!state.reducedMotion && state.playing)u.clock.value+=Math.min(.1,delta);
  });
  const props={ref:mesh,geometry,raycast:noHit,frustumCulled:false};
  const material=<shaderMaterial uniforms={uniforms} vertexShader={oval?curtainVertex:ventVertex}
    fragmentShader={oval?curtainFragment:ventFragment} depthWrite={false} transparent
    blending={THREE.AdditiveBlending} side={THREE.DoubleSide} forceSinglePass/>;
  return oval ? <mesh {...props} rotation={[0,0,oval[0]*Math.PI/180]}>{material}</mesh>
    : <points {...props}>{material}</points>;
}
