import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { smallBodyEpochs } from '../ORBIT/ephemeris-elements.js';

// The orbits come from JPL. Lengths, widths and activity are illustrative,
// not observations or a model of the local solar wind.
export const encounters = {
  Halley: { date:'1986-02-09T12:00Z', extent:.19, label:'Halley · Feb 1986' },
  '67P': { date:'2015-08-13T02:00Z', extent:.064, label:'67P · Aug 2015' },
};

export function orbitPole(id) {
  const [, , , inc, node] = smallBodyEpochs[id.toLowerCase()];
  const i = THREE.MathUtils.degToRad(inc), n = THREE.MathUtils.degToRad(node);
  // Rotate the normal to the ecliptic orbit into the viewer's X, Z, -Y frame.
  return new THREE.Vector3(Math.sin(i)*Math.sin(n), Math.cos(i), Math.sin(i)*Math.cos(n));
}

// Two thin ribbons projected along real 3D axes. Pack vertices towards
// the nucleus so the same geometry spans kilometres to millions of km.
const vertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform vec3 antiSun, lag;
  uniform float reach, width, phase, coma;
  varying vec2 v;
  void main(){
    vec3 p = modelViewMatrix[3].xyz;
    float x = 2.*uv.x-1., t = pow(uv.y,5.);
    #ifdef HALO
      v=uv*2.-1.;
      p.xy+=v*coma;
    #else
      v=vec2(x,t);
      vec3 axis=mat3(viewMatrix)*antiSun, drift=mat3(viewMatrix)*lag;
      #ifdef DUST
        float bend=.53*t, spread=.21, span=.76;
      #else
        float bend=.004*sin(13.*t-phase), spread=.052, span=1.;
      #endif
      vec2 along=axis.xy+drift.xy*2.*bend;
      vec2 side=vec2(-along.y,along.x)/max(length(along),.00001);
      p+=reach*span*t*(axis+drift*bend);
      p.xy+=side*x*(width+reach*spread*t*(1.42-.62*t));
    #endif
    gl_Position = projectionMatrix*vec4(p,1.);
    #include <logdepthbuf_vertex>
  }
`;
const fragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform float strength, phase;
  varying vec2 v;
  void main(){
    #include <logdepthbuf_fragment>
    float x=v.x, t=v.y;
    #ifdef HALO
      float r=length(v);
      float alpha=.45*exp(-6.*r*r)+.52*exp(-60.*r*r);
      vec3 tint=vec3(.57,.97,.91);
    #else
      float fade=pow(max(0.,1.-t),1.6)*(1.-smoothstep(.72,1.,abs(x)));
      #ifdef DUST
        float w=x+.05*sin(5.*t-phase*.26);
        float alpha=fade*(.5*exp(-3.*w*w)+.32*exp(-14.*w*w));
        alpha*=.94+.06*sin(35.*x+4.*t-phase*.2);
        vec3 tint=mix(vec3(1.,.94,.80),vec3(1.,.65,.35),t);
      #else
        float w=x+.1*sin(26.*t-phase);
        float alpha=fade*(.47*exp(-4.*x*x)+.58*exp(-21.*w*w));
        alpha*=.85+.15*sin(26.*w+11.*t-phase);
        vec3 tint=vec3(.29,.64,1.);
      #endif
    #endif
    gl_FragColor=vec4(tint,alpha*strength);
  }
`;

const layers = [{ION:1},{DUST:1},{HALO:1}];
const ignore = () => null;
export function CometPlumes({ id, radius, motion }) {
  const root = useRef();
  const pole = useMemo(() => orbitPole(id),[id]);
  const u = useMemo(() => ({
    antiSun:{ value:new THREE.Vector3() }, lag:{ value:new THREE.Vector3() },
    phase:{value:0}, reach:{value:0}, strength:{value:0}, width:{value:0}, coma:{value:0},
  }),[]);
  // Pass shared uniforms to the constructors. Fiber copies scalar values on prop assignment.
  const args = useMemo(() => [{ uniforms:u }],[u]);
  useFrame(({camera,size},delta) => {
    const group = root.current;
    const state = motion.current;
    const vector = state.telemetryVectors?.[id];
    group.visible = false;
    if (!vector || !group.parent.visible || state.studioPositions) return;
    const radial = u.antiSun.value.set(vector[0],vector[2],-vector[1]);
    const distance = radial.length();
    if (!distance || distance >= 4.8) return;
    const activity = (1-THREE.MathUtils.smoothstep(distance,1.3,4.8))/Math.max(1,distance/1.3);
    const length = encounters[id].extent * activity;
    const range = camera.position.distanceTo(group.parent.position);
    // Resolve the nucleus instead of slicing through it with a translucent quad.
    const fade = THREE.MathUtils.smoothstep(range/radius,9,50);
    if (!fade) return;
    const pixel = 2*range*Math.tan(camera.fov*Math.PI/360)/Math.max(1,size.height);
    const strength = Math.sqrt(activity)*THREE.MathUtils.smoothstep(length/pixel,3,40);
    if (strength < .01) return;
    group.visible = true;
    radial.normalize();
    // Anti-velocity transverse component, including retrograde Halley.
    u.lag.value.crossVectors(radial,pole).normalize();
    u.reach.value = length;
    u.strength.value = strength * fade;
    u.width.value = Math.max(radius*1.45, pixel*2.5);
    u.coma.value = Math.max(radius*4.8, pixel*15);
    if (!state.reducedMotion && state.playing) u.phase.value += Math.min(delta,.08)*1.5;
  });
  return <group ref={root} visible={false}>
    {layers.map((defines,i) => <mesh key={i} raycast={ignore} frustumCulled={false}>
      <planeGeometry args={[1,1,1,defines.HALO ? 1 : 64]}/>
      <shaderMaterial defines={defines} args={args} transparent forceSinglePass side={THREE.DoubleSide}
        blending={THREE.AdditiveBlending} depthWrite={false} vertexShader={vertex} fragmentShader={fragment}/>
    </mesh>)}
  </group>;
}
