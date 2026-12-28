// Visual weather, never telemetry. Wall-clock seconds keep flashes independent
// of the ephemeris rate. One diffuse event at a time, no full-screen lighting.
// NASA PIA25020 (Juno), PIA02878 (Galileo latitudes), PIA14921 (Cassini).
import { MathUtils, Vector4 } from 'three';

export const lightningWorlds = new Set(['Earth', 'Jupiter', 'Saturn']);
export function weatherState() {
  return {
    weatherTime: {value:0}, detailLevel: {value:0}, flash: {value:new Vector4(0,0,0,0)},
    dustMix: {value:0}, globalMix: {value:0}, uvMix: {value:0}, radarMix: {value:0},
  };
}

function random(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function stormPulse(out, id, time, lod) {
  const slot = id === 'Saturn' ? 3.9 : id === 'Jupiter' ? 2.7 : 2.1;
  const n = Math.floor(time / slot);
  const age = time - slot * (n + .06 + .56 * random(n + 7));
  const duration = .18 + .25 * random(n + 24);
  if (age < 0 || age >= duration) return;
  const t = age / duration;
  const pulse = MathUtils.smoothstep(t,0,.13) * (1 - MathUtils.smoothstep(t,.14,1));
  // Land-rich tropical corridors on Earth, temperate belts and high latitudes
  // on Jupiter, localized outbreaks in a travelling northern storm on Saturn.
  let lon = random(n + 2) * 360 - 180;
  let lat = random(n + 4);
  if (id === 'Earth') {
    lon = [-66, 24, 106, -87, 19, 92][n % 6] + (random(n + 2) - .5) * 28;
    lat = lat * 42 - 18;
  } else if (id === 'Jupiter') {
    lat = (n % 4 === 0 ? 23.5 : n % 4 === 1 ? 34.5 : 49 + lat * 23) * (random(n+1) > .4 ? 1 : -1);
  } else {
    lon = 40 + n * 12 + lon * .17;
    lat = 31 + lat * 9;
  }
  out.set(lon / 360 + .5, lat / 180 + .5, .72 + .56 * random(n + 8),
    lod * pulse * (.58 + .42 * random(n + 3)));
}

export function updateWeather(u, id, state, seconds, distance, radarReady, tier) {
  const lod = 1 - MathUtils.smoothstep(distance, 12, 35);
  const elapsed = Math.min(seconds,.1);
  const moving = state.playing && !state.reducedMotion;
  if (moving && lod > 0) u.weatherTime.value += elapsed;
  u.detailLevel.value = lod * (tier === 'Low' ? .32 : tier === 'High' ? 1 : .68);
  const blend = state.reducedMotion ? 1 : 1 - Math.exp(-4.8 * elapsed);
  function transition(uniform, active) {
    uniform.value += (Number(active) - uniform.value) * blend;
    if (Math.abs(uniform.value-Number(active)) < .001) uniform.value = Number(active);
  }
  if (id === 'Venus') {
    transition(u.uvMix, state.venus === 'Ultraviolet');
    transition(u.radarMix, state.venus === 'Radar' && radarReady);
  } else if (id === 'Mars') {
    transition(u.dustMix, state.effects.dust);
    transition(u.globalMix, state.dust === 'Global');
  } else {
    u.flash.value.w = 0;
    if (lod && moving && state.effects.lightning) stormPulse(u.flash.value, id, u.weatherTime.value, lod);
  }
}

export const weatherGLSL = /* glsl */ `
  uniform float weatherTime, detailLevel, dustMix, globalMix, uvMix, radarMix;
  uniform vec4 flash;
  varying vec3 localPoint;
  #if defined(MARS) || defined(VENUS)
    // Continuous in 3D across both the date line and the poles.
    float hash3(vec3 p) {
      p=fract(p*.1031);
      p+=dot(p,p.yzx+33.33);
      return fract((p.x+p.y)*p.z);
    }
    float mist(vec3 p) {
      vec3 a=floor(p), f=fract(p);
      f=f*f*(3.-2.*f);
      vec3 x=vec3(1,0,0), y=x.zxy, z=x.yzx;
      return mix(mix(mix(hash3(a),hash3(a+x),f.x),mix(hash3(a+y),hash3(a+x+y),f.x),f.y),
        mix(mix(hash3(a+z),hash3(a+x+z),f.x),mix(hash3(a+y+z),hash3(a+1.),f.x),f.y),f.z);
    }
    mat2 turn(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
  #endif
  #ifdef VENUS
    // Akatsuki UVI-inspired Y and chevrons, not a reconstructed observation.
    // One accelerated cloud turn in 96 s represents ~4 Earth days. The
    // planet's spin pole already accounts for its retrograde rotation.
    vec3 venusCover(vec3 p) {
      float lat=p.y;
      p.xz=turn(weatherTime*.06545 + 1.92*abs(lat) + .16*sin(lat*11.)) * p.xz;
      float wave=mist(p*vec3(3.,6.,3.) + vec3(0.,0.,weatherTime*.014));
      p.xz=turn(.52*wave) * p.xz;
      float bands=.5+.5*sin(16.*p.x-9.*p.z+8.*wave+11.*lat*lat);
      float field=.65*wave+.35*bands;
      if(detailLevel>.1) field+=.23*(mist(p*vec3(12.,40.,12.)+wave*3.)-.5);
      if(detailLevel>.5) field+=.12*(mist(p*vec3(42.,100.,42.)+wave*6.)-.5);
      vec3 cream=mix(vec3(.70,.52,.31),vec3(1.,.91,.68),field);
      vec3 uv=mix(vec3(.085,.045,.25),vec3(.39,.37,.79),smoothstep(.16,.62,field));
      uv=mix(uv,vec3(.87,.92,1.),smoothstep(.52,.91,field));
      return mix(cream,uv,uvMix);
    }
  #endif
  #ifdef MARS
    float dustColumn(vec3 p) {
      float t=weatherTime;
      float cycle=.5+.5*cos(.145*t);
      float life=smoothstep(.025,.89,cycle);
      // Advect two fronts with mid-latitude westerlies and a return flow.
      float shear=.56*sin(p.y*6.+t*.083);
      p.xz=turn(t*.034+shear)*p.xz;
      float front=mist(p*4.+vec3(0.,t*.026,0.));
      float height=p.y+.095*sin(p.z*6.+front*4.);
      float a=dot(p,vec3(.89,-.41,.19))-.44*abs(height+.34);
      float b=dot(p,vec3(-.91,.32,-.23))-.56*abs(height-.25);
      float footprint=smoothstep(.53,1.05,max(a,b)+.44*(front-.5)+.115*life);
      float veil=.64+.29*front;
      if(detailLevel>.1) veil+=.22*(mist(p*vec3(12.,24.,12.)+front*2.)-.5);
      if(detailLevel>.5) veil+=.10*(mist(p*65.+front*4.)-.5);
      float density=mix(.74*footprint,.72+.20*footprint,globalMix*(.42+.58*life));
      return clamp(veil*density*(.18+.82*life)*dustMix*(1.-smoothstep(.88,.998,abs(p.y))),0.,.94);
    }
  #endif
  #ifdef THUNDER
    vec3 lightning(vec2 uv, float mu, float cloud, vec3 base) {
      if(flash.w<=0.) return vec3(0.);
      vec2 d=fract(uv-flash.xy+.5)-.5;
      d.x*=2.*sin(flash.y*3.141593);
      float width=earth ? .013 : saturnGlobe ? .009 : .010;
      d/=width*flash.z;
      float r2=dot(d,d);
      // The cloud texture shapes the scattered light, with a smaller hot core.
      float cover=earth ? smoothstep(.015,.53,cloud) : .42+.58*smoothstep(.08,.65,base.g);
      float energy=earth ? .56 : saturnGlobe ? .26 : .67;
      float light=(exp(-r2*2.8)+.26*exp(-r2*.30))*energy*cover*flash.w;
      return vec3(.52,.73,1.)*light*(1.-.93*smoothstep(-.25,.42,mu));
    }
  #endif
`;
