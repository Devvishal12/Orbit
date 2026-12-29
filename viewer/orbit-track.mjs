import { AdditiveBlending, NormalBlending, MathUtils, BufferAttribute, BufferGeometry, DynamicDrawUsage, Vector3, Vector2, DoubleSide, Color, Mesh, ShaderMaterial } from 'three';

export function orbitTrackGeometry(samples, tail = false, planet = false) {
  const count = (tail ? Math.ceil(samples.length / (planet ? 3 : 5)) : samples.length) + 1;
  return trackBuffer(count, samples, tail, planet);
}

function trackBuffer(count, samples, tail, planet) {
  const geometry = new BufferGeometry();
  if (tail && count > 1) {
    const colors = new Float32Array(count * 4).fill(1);
    for (let i = 0; i < count; i++) {
      const remaining = 1 - i / (count - 1);
      colors[4 * i + 3] = remaining ** (planet ? .58 : .83);
    }
    geometry.setAttribute('color', new BufferAttribute(colors, 4));
  }
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3)
    .setUsage(DynamicDrawUsage));
  geometry.userData.orbit = { samples, tail, previous: new Vector3(Infinity, Infinity, Infinity) };
  geometry.setDrawRange(0, 0);
  return geometry;
}

// Insert the current position between its nearest pair of samples. Store
// offsets from the body before converting to float32 so close-ups retain precision.
export function alignOrbitTrack(line, localPosition, scenePosition, jd) {
  line.position.copy(scenePosition);
  const { geometry } = line;
  const { samples, tail, previous } = geometry.userData.orbit;
  const orbit = geometry.userData.orbit;
  if (orbit.sampleAt) {
    if (!Number.isFinite(jd) || (orbit.jd === jd && previous.equals(localPosition))) return;
    previous.copy(localPosition);
    orbit.jd = jd;
    return history(geometry, localPosition, jd);
  }
  if (samples.length < 2 || previous.equals(localPosition)) return;
  previous.copy(localPosition);
  let next = 0;
  let nearest = Infinity;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const x = localPosition.x - a.x, y = localPosition.y - a.y, z = localPosition.z - a.z;
    const lengthSquared = dx * dx + dy * dy + dz * dz;
    const fraction = lengthSquared ? Math.min(1, Math.max(0, (x * dx + y * dy + z * dz) / lengthSquared)) : 0;
    const distance = (x - dx * fraction) ** 2 + (y - dy * fraction) ** 2 + (z - dz * fraction) ** 2;
    if (distance < nearest) {
      nearest = distance;
      next = (i + 1) % samples.length;
    }
  }

  const attribute = geometry.getAttribute('position');
  attribute.setXYZ(0, 0, 0, 0);
  for (let i = 0; i < attribute.count - 1; i++) {
    const index = tail ? next + samples.length - 1 - i : next + i;
    const sample = samples[index % samples.length];
    attribute.setXYZ(i + 1, sample.x - localPosition.x, sample.y - localPosition.y, sample.z - localPosition.z);
  }
  geometry.setDrawRange(0, attribute.count);
  attribute.needsUpdate = true;
}

// Time-ordered ephemeris samples in the same reference frame as the body.
// Each slot is keyed by epoch, so a seek, reverse or skipped frame is safe.
// Never connect the end of one approximate orbital period to its start.
export function historyGeometry(period, planet, sampleAt) {
  const n = planet ? 84 : 40;
  const g = trackBuffer(n+1, null, true, planet);
  Object.assign(g.userData.orbit, {
    step: Math.abs(period) / (planet ? 252 : 200), sampleAt,
    slots: Array.from({length:n}, () => ({key:NaN, point:null}))
  });
  return g;
}

function history(g, local, jd) {
  const {step, sampleAt, slots} = g.userData.orbit;
  const a = g.attributes.position;
  // Skip a near-duplicate head even when the time lands on a bin edge.
  const head = Math.ceil(jd / step - 1e-8) - 1;
  a.setXYZ(0,0,0,0);
  for (let i=0; i<slots.length; i++) {
    const k = head - i;
    const slot = slots[(k % slots.length + slots.length) % slots.length];
    if (slot.key !== k) {
      slot.point = sampleAt(k * step);
      slot.key = k;
    }
    const p = slot.point;
    a.setXYZ(i+1, p.x-local.x, p.y-local.y, p.z-local.z);
  }
  g.setDrawRange(0, a.count);
  a.needsUpdate = true;
}

// Background tracks can look like another connector through the spacecraft.
export function orbitContextOpacity(radii, inspectingCraft, measuringCraft) {
  const opacity = inspectingCraft ? MathUtils.smoothstep(radii, 12, 40)
    : .65 + .35 * MathUtils.smoothstep(radii, 5, 12);
  return measuringCraft ? opacity * .28 : opacity;
}

export const wakeReachPixels = 185;

// Use physical model radii rather than an AU threshold, so a tiny probe and
// a large orbital station both have a clear view at the same apparent size.
export function craftTrailOpacity(id, distance, radius, measured) {
  if (measured.includes(id)) return 0;
  return MathUtils.smoothstep(distance / radius, 40, 180);
}

// Keep the original line for picking. Replace its 1-device-pixel rasterization
// with a single antialiased strip. No offscreen framebuffer or bloom pass.
function stroke(line, wake) {
  const source = line.geometry;
  const n = source.attributes.position.count;
  const geometry = new BufferGeometry();
  const indices = [];
  const attributes = {};
  for (const name of ['position','tangent','edge']) {
    const size = name === 'edge' ? 2 : 3;
    const a = new BufferAttribute(new Float32Array(n*2*size),size).setUsage(DynamicDrawUsage);
    geometry.setAttribute(name,a);
    attributes[name] = a;
  }
  for (let i=0; i<n; i++) {
    const j=i*2, weight=source.attributes.color.getW(i);
    attributes.edge.setXY(j,-1,weight);
    attributes.edge.setXY(j+1,1,weight);
    if(i) indices.push(j-2,j-1,j, j,j-1,j+1);
  }
  geometry.setIndex(indices);
  const uniforms = {
    tint:{value:new Color()}, strength:{value:1}, halfWidth:{value:1}, pixels:{value:1}
  };
  if (wake) {
    uniforms.flowTime = {value:0};
    uniforms.headPx = {value:new Vector2()};
    uniforms.pixelRatio = {value:1};
  }
  const material = new ShaderMaterial({
    defines: wake ? { CRAFT_WAKE: 1 } : {},
    blending: wake ? AdditiveBlending : NormalBlending,
    uniforms, transparent:true, side:DoubleSide, forceSinglePass:true, depthWrite:false,
    toneMapped:false,
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 tangent;
      attribute vec2 edge;
      uniform float halfWidth, pixels;
      varying vec2 band;
      void main(){
        vec4 clip = projectionMatrix * modelViewMatrix * vec4(position,1.);
        vec4 along = projectionMatrix * modelViewMatrix * vec4(tangent,0.);
        vec2 aspect = vec2(projectionMatrix[0][0]/projectionMatrix[1][1],1.);
        vec2 d = (along.xy * clip.w - clip.xy * along.w) / aspect;
        d /= max(max(abs(d.x),abs(d.y)),1e-35);
        vec2 normal = vec2(-d.y,d.x) * inversesqrt(max(dot(d,d),1e-12));
        float width = halfWidth;
        #ifndef CRAFT_WAKE
          width *= .48+.52*edge.y;
        #endif
        clip.xy += normal * aspect * edge.x * pixels * clip.w * width;
        gl_Position = clip;
        band=edge;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 tint;
      uniform float strength;
      #ifdef CRAFT_WAKE
        uniform float flowTime, pixelRatio;
        uniform vec2 headPx;
      #endif
      varying vec2 band;
      void main(){
        #include <logdepthbuf_fragment>
        #ifdef CRAFT_WAKE
          // Fade by both sample age and screen distance. A single sample
          // can span the viewport during the approach to an outbound probe.
          float px = length(gl_FragCoord.xy / pixelRatio - headPx);
          float age = max(1. - band.y, min(px / ${wakeReachPixels.toFixed(1)}, 1.));
          float fade = (1. - smoothstep(.02, 1., age)) * (1. - .57*age);
          float spread = .24 + .76 * smoothstep(0., .66, age);
          float u = band.x / spread;
          float flow = 12.*age - flowTime*1.2;
          float wisp = u - .35*sin(flow)*smoothstep(0., .4, age);
          float mist = exp(-3.7*u*u);
          float light = exp(-13.*wisp*wisp);
          float feather = 1. - smoothstep(.6, 1., abs(band.x));
          vec3 glow = mix(tint, vec3(.84,.96,1.), .5*light*(1.-age));
          gl_FragColor = vec4(glow, strength * fade * feather * (.56*mist + .44*light));
        #else
          float r=abs(band.x);
          float core=1.-smoothstep(.12,.58,r);
          float feather=1.-smoothstep(.16,1.,r);
          gl_FragColor=vec4(tint*(.94+.27*core), strength*band.y*(.79*core+.21*feather));
        #endif
        #include <colorspace_fragment>
      }`
  });
  const mesh = new Mesh(geometry,material);
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  mesh.name = wake ? 'Spacecraft wake' : 'Trajectory ribbon';
  line.add(mesh);
  const size = new Vector2();
  const head = new Vector3();
  mesh.onBeforeRender = (renderer, scene, camera) => {
    renderer.getSize(size);
    uniforms.pixels.value = 2 / Math.max(1,size.y);
    if (wake) {
      head.setFromMatrixPosition(mesh.matrixWorld).project(camera);
      uniforms.headPx.value.set((1+head.x)*size.x/2, (1+head.y)*size.y/2);
      uniforms.pixelRatio.value = renderer.getPixelRatio();
    }
  };
  const dispose = () => {
    line.remove(mesh);
    geometry.dispose();
    material.dispose();
    line.material.visible = true;
    delete line.userData.ribbon;
    source.removeEventListener('dispose',dispose);
  };
  source.addEventListener('dispose',dispose);
  return {source, mesh, attributes, uniforms, dispose, wake, version:-1};
}

// Zero is a valid paused wake. Only ordinary orbital strokes omit the clock.
export function syncTrail(line, width, wakeTime = null) {
  const wake = wakeTime !== null;
  let strip = line.userData.ribbon;
  if (strip && (strip.source !== line.geometry || strip.wake !== wake)) {
    strip.dispose();
    strip=null;
  }
  const {position:p} = line.geometry.attributes;
  if (!p?.count || p.count<2 || !line.geometry.drawRange.count) return;
  if (!strip) strip=line.userData.ribbon=stroke(line, wake);
  line.material.visible=false;
  const {uniforms,mesh,attributes} = strip;
  mesh.visible=line.material.opacity>.003;
  if (!mesh.visible) return;
  if (wake) uniforms.flowTime.value = wakeTime;
  uniforms.strength.value=line.material.opacity;
  uniforms.halfWidth.value=width;
  uniforms.tint.value.copy(line.material.color);
  if (strip.version === p.version) return;
  strip.version=p.version;
  const {position,tangent}=attributes;
  for (let i=0;i<p.count;i++) {
    const a=Math.max(0,i-1), b=Math.min(p.count-1,i+1);
    for (let j=2*i;j<2*i+2;j++) {
      position.setXYZ(j,p.getX(i),p.getY(i),p.getZ(i));
      tangent.setXYZ(j,p.getX(b)-p.getX(a),p.getY(b)-p.getY(a),p.getZ(b)-p.getZ(a));
    }
  }
  position.needsUpdate=tangent.needsUpdate=true;
}
