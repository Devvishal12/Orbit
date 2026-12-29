import { weatherGLSL } from './planet-weather.mjs';
import { Vector3, Vector4, MathUtils } from 'three';

// Meter the visible solar disc in camera space without reading the framebuffer.
// Ignore bodies behind the camera, behind the Sun or hidden by a layer filter.
export function solarMeter() {
  const view = new Vector3(), ray = new Vector3(), toBody = new Vector3();
  return (camera, positions, bodies, visible, au, sunRadius) => {
    view.copy(positions.Sun).applyMatrix4(camera.matrixWorldInverse);
    if (view.z >= 0) return 0;
    const dist = view.length();
    const projection = camera.projectionMatrix.elements;
    const sx = Math.abs(-view.x*projection[0]/view.z-projection[8]);
    const sy = Math.abs(-view.y*projection[5]/view.z-projection[9]);
    const size = Math.min(1.5, sunRadius*projection[5]/dist);
    const edge = Math.max(.08,size);
    let visibleDisc = 1-MathUtils.smoothstep(Math.max(sx,sy),1-edge,1+edge);
    if (!visibleDisc || size < .0002) return 0;
    ray.subVectors(positions.Sun,camera.position).normalize();
    for (const body of bodies) {
      if (body.id === 'Sun' || !positions[body.id] || !visible(body)) continue;
      toBody.subVectors(positions[body.id],camera.position);
      const d = toBody.dot(ray);
      if (d <= 0 || d >= dist) continue;
      const beam = sunRadius*d/dist;
      const r = body.radius/au;
      const miss = toBody.addScaledVector(ray,-d).length();
      if (miss >= beam+r) continue;
      const fraction = Math.min(1,r*r/(beam*beam));
      visibleDisc *= 1 - fraction*(1-MathUtils.smoothstep(miss,Math.abs(r-beam),r+beam));
    }
    return visibleDisc * MathUtils.smoothstep(Math.log(size),Math.log(.0002),Math.log(.35));
  };
}

// Approximate visible geometric albedos. A Lambert phase function accounts
// for the fraction of the planet illuminated as seen from the satellite.
// Keep this calculation independent of the optional half-distance display.
const reflectors = {
  Earth:[.43,.51,.73,1], Mars:[.17,1,.57,.36], Jupiter:[.54,1,.84,.67],
  Saturn:[.50,1,.90,.72], Uranus:[.49,.55,.90,1], Neptune:[.44,.40,.62,1], Pluto:[.52,1,.87,.76],
};
export function planetLight(body, bodies, au) {
  const planet = body.parent && bodies.find(b => b.id === body.parent);
  const source = planet && reflectors[planet.id];
  const direction = new Vector4(0,0,0,0);
  const tint = new Vector3();
  if (source) tint.set(source[1], source[2], source[3]);
  function update(vectors, enabled) {
    direction.w = 0;
    if (!source || !enabled) return;
    const p = vectors?.[planet.id], m = vectors?.[body.id];
    if (!p || !m) return;
    const x=p[0]-m[0], y=p[1]-m[1], z=p[2]-m[2];
    const d=Math.hypot(x,y,z), r=Math.hypot(...p);
    if (!r || d <= planet.radius/au) return;
    const c = MathUtils.clamp((p[0]*x+p[1]*y+p[2]*z)/(r*d),-1,1);
    const a = Math.acos(c);
    const phase = (Math.sin(a)+(Math.PI-a)*c)/Math.PI;
    const ratio = source[0]*phase*(planet.radius/(au*d))**2;
    // Compress the dynamic range for the eye on a dark screen.
    const light=Math.sqrt(Math.max(0,ratio));
    direction.set(x/d,z/d,-y/d, .235*light/(light+.009));
  }
  return { update, uniforms:{ bounceLight:{value:direction}, bounceColor:{value:tint} } };
}

// Vectors are heliocentric AU in the J2000 ecliptic. Convert to local radii
// *before* uploading: a float subtraction at Neptune would lose small moons.
// Test the finite solar cone against the whole receiving globe on the CPU.
export function eclipseState(body, bodies, au) {
  const candidates = bodies.filter(other => other !== body && other.id !== 'Sun' &&
    (other.parent === body.id || other.id === body.parent ||
      (body.parent && other.parent === body.parent) ||
      (!other.parent && !body.parent && !other.smallBody)));
  const axis = new Vector4(0,0,0,0);
  const discs = Array.from({length:4}, () => new Vector4(0,0,0,0));
  const center = new Vector3();
  const sunRadius = bodies.find(b => b.id === 'Sun').radius / au;
  const unit = au / body.radius;
  const reflected = planetLight(body, bodies, au);
  const uniforms = { ...reflected.uniforms, eclipseAxis:{value:axis}, occultors:{value:discs} };
  function update(vectors, enabled, position, shine = false) {
    reflected.update(vectors, shine);
    if (position) center.copy(position);
    const base = vectors?.[body.id];
    axis.w = 0;
    if (!enabled || !base || !candidates.length) return '';
    const len = Math.hypot(...base);
    if (!len) return '';
    axis.set(-base[0]/len, -base[2]/len, base[1]/len, 0);
    const slope = sunRadius / len;
    let count = 0, names = '';
    for (const other of candidates) {
      const v = vectors[other.id];
      if (!v) continue;
      const x = (v[0]-base[0])*unit, y = (v[2]-base[2])*unit, z = (base[1]-v[1])*unit;
      const along = x*axis.x + y*axis.y + z*axis.z;
      if (along <= 0 || along >= len*unit) continue;
      const r = other.radius / body.radius;
      const reach = 1 + r + along*slope;
      if ((x-along*axis.x)**2 + (y-along*axis.y)**2 + (z-along*axis.z)**2 >= reach*reach) continue;
      discs[count++].set(x,y,z,r);
      names += (names ? ', ' : '') + other.id;
      if (count === discs.length) break;
    }
    if (count) {
      axis.w = slope;
      if (count < discs.length) discs[count].w = 0;
    }
    return names;
  }
  // Imported lunar meshes use their original material and texture.
  function decorate(material) {
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms, { eclipseCenter:{value:center}, eclipseRadius:{value:1/unit} });
      shader.vertexShader = 'varying vec3 eclipsePoint; uniform vec3 eclipseCenter; uniform float eclipseRadius;\n' +
        shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        eclipsePoint = (mat3(modelMatrix)*transformed + (modelMatrix[3].xyz-eclipseCenter))/eclipseRadius;`);
      shader.fragmentShader = 'varying vec3 eclipsePoint;\n' + eclipseGLSL +
        shader.fragmentShader.replace('#include <opaque_fragment>', `
          outgoingLight *= .025 + .975 * directSun(eclipsePoint);
          if (bounceLight.w > 0.) outgoingLight += diffuseColor.rgb*planetshine(normalize(eclipsePoint));
          #include <opaque_fragment>`);
    };
  }
  return { uniforms, update, decorate };
}

const eclipseGLSL = /* glsl */ `
  uniform vec4 bounceLight;
  uniform vec3 bounceColor;
  vec3 planetshine(vec3 n) {
    return bounceColor * (max(0., dot(n,bounceLight.xyz)) * bounceLight.w);
  }
  uniform vec4 eclipseAxis;
  uniform vec4 occultors[4];
  // Fraction of a unit disc covered by another disc, including annular
  // transits, partial overlap and totality. No shadow-map pass.
  float overlap(float d, float r) {
    if (d >= 1. + r) return 0.;
    if (d <= abs(1. - r)) return min(1., r*r);
    float a = clamp((d*d+1.-r*r)/(2.*d), -1., 1.);
    float b = clamp((d*d+r*r-1.)/(2.*d*r), -1., 1.);
    return clamp((acos(a) + r*r*acos(b) - d*sqrt(max(0.,1.-a*a))) / 3.14159265,0.,1.);
  }
  float directSun(vec3 surface) {
    if (eclipseAxis.w <= 0.) return 1.;
    float transmission = 1.;
    for (int i=0; i<4; i++) {
      vec4 disc = occultors[i];
      if (disc.w <= 0.) break;
      vec3 ray = disc.xyz - surface;
      float depth = dot(ray, eclipseAxis.xyz);
      if (depth <= 0.) continue;
      float separation = length(ray - depth*eclipseAxis.xyz);
      float beam = depth * eclipseAxis.w;
      if (separation < beam + disc.w)
        transmission *= 1. - overlap(separation/beam, disc.w/beam);
    }
    return transmission;
  }
`;

const shadow = /* glsl */ `
  // Approximate radii in km, NASA PDS Ring-Moon Systems Node.
  float bandProfile(float km) {
    if(km>=139826. && km<=140612.)return .063;
    if(km<66900. || km>136770.)return 0.;
    if(abs(km-133584.)<161. || abs(km-136505.)<21.)return 0.;
    if(km<74491.)return .055;
    if(km<91975.)return abs(km-87476.)<133. ? .04 : .29;
    if(km<117570.)return km<99000. ? .78 : .94;
    if(km<122050.)return .065;
    return .65;
  }
  // Trace a surface-to-Sun ray through the equatorial ring plane.
  // Three taps soften the band boundaries at grazing solar elevations.
  float ringTransmission(vec3 n, vec3 pole, vec3 sun) {
    float elevation = dot(pole, sun);
    if (abs(elevation) < .0001) return 1.;
    float t = -dot(n,pole)/elevation;
    if (t <= 0. || t > 3.3) return 1.;
    float km = length(n + t*sun) * 58232.;
    float penumbra = min(1400., 30. * t / abs(elevation));
    float opacity = .50*bandProfile(km) + .25*(bandProfile(km-penumbra)+bandProfile(km+penumbra));
    return .065 + .935*pow(1.-opacity, 1./max(.24,abs(elevation)));
  }
  float ringSunlight(vec3 offset, vec3 sunward, float radius) {
    vec3 ray = normalize(sunward);
    float along = dot(offset, ray);
    float miss = length(offset - ray * along) / radius;
    return along < 0.0 ? mix(0.19, 1.0, smoothstep(0.97, 1.02, miss)) : 1.0;
  }
`;

export const surfaceEffectVertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 radial, localPoint;
  varying vec3 center, northPole;
  varying vec2 uvPoint;
  void main() {
    uvPoint = uv;
    localPoint = position;
    northPole = normalize(modelMatrix[1].xyz);
    radial = mat3(modelMatrix) * position;
    center = modelMatrix[3].xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    #include <logdepthbuf_vertex>
  }
`;

// Sun direction is evaluated at the body's centre. The diagram's enlarged
// radii must not stretch the terminator or change incident light direction.
export const globeFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  varying vec3 radial, center, northPole;
  varying vec2 uvPoint;
  uniform vec3 sunPosition, tint;
  uniform sampler2D surfaceMap, heightMap, nightMap, cloudMap, dailyMap;
  uniform float haze, relief, wind, lightMode, flowTime;
  uniform int jets;
  uniform bool cities, clouds, daily, earth, saturnGlobe, ringShadow, lunar;
  ${eclipseGLSL}
  ${shadow}

  ${weatherGLSL}

  // Bounded advection avoids winding the reference photos into streaks.
  // Alternating east/west jets on Jupiter, broad equatorial flow on Saturn;
  // retrograde equatorial flow and faster poleward winds on the ice giants.
  // These are visual profiles, not measured wind maps.
  vec3 cloudBands(vec2 uv) {
    float phi=(uv.y-.5)*3.141593;
    float lat=abs(phi);
    float speed;
    if (jets==1) {
      speed=.48*cos(15.*phi)+.24*cos(28.*phi+.6)+.34*exp(-32.*phi*phi);
      speed*=1.-.77*exp(-150.*(phi+.38)*(phi+.38)); // Preserve the Great Red Spot
    } else if (jets==2) {
      speed=.94*exp(-9.*phi*phi)+.17*cos(17.*phi);
    } else {
      speed=(smoothstep(.14,.83,lat)*1.54-.70)*(jets==3 ? .55 : 1.);
    }
    speed*=1.-smoothstep(1.14,1.54,lat);
    // Fade between two moving samples at opposite phases. Both advance in
    // the wind direction, and each wraps only while its weight is zero.
    float t=fract(flowTime), b=fract(t+.5);
    vec2 offset=vec2(speed*.038,0.);
    vec3 a=texture2D(surfaceMap,uv-(t-.5)*offset).rgb;
    vec3 other=texture2D(surfaceMap,uv-(b-.5)*offset).rgb;
    return mix(a,other,smoothstep(0.,.5,abs(t-.5)));
  }

  float cover(vec2 uv) {
    // Slow zonal drift. Tropical and mid-latitude winds have opposite signs.
    float band = cos((uv.y - .5) * 12.56637);
    // Periodic shear keeps the map coherent during long sessions.
    float drift = wind - .019 * band * sin(12.56637 * wind);
    return texture2D(cloudMap, uv - vec2(drift, 0.)).g;
  }

  void main() {
    #include <logdepthbuf_fragment>
    vec3 n = normalize(radial);
    vec3 l = normalize(sunPosition - center);
    vec3 v = normalize(cameraPosition - center - radial);
    float mu = dot(n, l);
    float viewCos = clamp(dot(n, v), 0., 1.);
    vec3 east = cross(northPole, n);
    float latitudeScale = max(.07, length(east));
    east /= latitudeScale;
    vec3 north = cross(n, east);
    vec3 normal = n;

    // Central differences of an elevation raster, in the rotating body's
    // east/north frame. Slope is exaggerated, never the silhouette or radius.
    if (relief > 0. && lightMode < 1. && mu > -.04) {
      vec2 dx = vec2(1. / float(textureSize(heightMap, 0).x), 0.);
      vec2 dy = 2. * dx.yx;
      float ex = texture2D(heightMap, uvPoint + dx).r - texture2D(heightMap, uvPoint - dx).r;
      float ey = texture2D(heightMap, uvPoint + dy).r - texture2D(heightMap, uvPoint - dy).r;
      vec3 slope = (east * ex / latitudeScale + north * ey) * relief;
      normal = normalize(n - slope / (1. + length(slope)));
    }

    vec3 ground = jets>0 ? cloudBands(uvPoint) : texture2D(surfaceMap, uvPoint).rgb;
    #ifdef VENUS
      // Radar comes from the existing false-colour surface texture + GTDR.
      // Never show the solid surface through the natural or UV cloud deck.
      ground=mix(venusCover(normalize(localPoint)),ground,radarMix);
      normal=normalize(mix(n,normal,radarMix));
    #endif
    float dust=0.;
    #ifdef MARS
      if(dustMix>0. && detailLevel>0.) {
        dust=dustColumn(normalize(localPoint))*smoothstep(0.,.19,detailLevel);
        ground=mix(ground,vec3(.76,.32,.125),dust);
        normal=normalize(mix(normal,n,dust));
      }
    #endif
    if (daily) {
      vec4 pixel = texture2D(dailyMap, uvPoint);
      ground = mix(ground, pixel.rgb, pixel.a);
    }
    float cloud = 0.;
    float shade = 1.;
    if (clouds) {
      cloud = cover(uvPoint);
      // 10–12 km shell, sunward offset grows toward the terminator.
      vec2 shift = vec2(dot(l, east) / latitudeScale, 2. * dot(l, north));
      shade -= .42 * cover(uvPoint + .0003 * shift / max(.15, mu));
    }
    vec3 color;
    if (lightMode > .5) {
      color = mix(ground, vec3(.93, .96, 1.), cloud);
    } else {
      float beam = directSun(n);
      if (saturnGlobe && ringShadow) beam *= ringTransmission(n, normalize(northPole), l);
      float fill = lightMode < -.5 ? 0. : .022;
      float lit = max(0., dot(normal, l)) * smoothstep(-.01, .07, mu);
      float sky = haze * .085 * smoothstep(-.09, .36, mu);
      vec3 sunlight = mix(vec3(1.), vec3(1., .72, .53), haze * .52 * (1. - smoothstep(0., .32, mu)));
      color = ground * (fill + sky * tint + sunlight * lit * shade);
      if (earth) {
        // Favor blue water for the sun glint. Keep land, ice and clouds matte.
        float water = smoothstep(.022, .15, ground.b - max(ground.r, ground.g));
        float glint = pow(max(dot(reflect(-l, n), v), 0.), 80.);
        color += vec3(1., .91, .78) * glint * water * max(mu, 0.) * .55;
      }
      color *= beam;
      if (bounceLight.w > 0.) color += ground * planetshine(normal);
      // A little refracted red light reaches the Moon inside Earth's umbra.
      if (lunar && lightMode > -.5) color += ground * vec3(.58,.118,.036) * (1.-beam) * max(mu,0.);
      if (cities && lightMode > -.5 && mu < .04) {
        float power = texture2D(nightMap, uvPoint).r;
        float night = 1. - smoothstep(-.22, .04, mu);
        color += mix(vec3(1., .46, .14), vec3(1., .83, .59), power) * (power * night * 1.6);
      }
      // Grazing rays traverse more haze. Clouds dim the city lights below.
      color = mix(color, vec3(.90,.94,1.) * (fill + beam * (sky + max(mu,0.) * 1.12)), cloud);
      float grazing = (1. - viewCos) * (1. - viewCos);
      color = mix(color, tint * beam * (.16 + .25 * max(mu,0.)), .36 * haze * grazing * smoothstep(-.12,.3,mu));
      #ifdef MARS
        // Longer sight lines through airborne dust redden the sunlit limb.
        float path=1.-viewCos;
        color=mix(color,vec3(.91,.38,.15)*(.19+.60*max(mu,0.))*beam,
          dust*(.20+.64*path)*smoothstep(-.13,.32,mu));
      #endif
      #ifdef THUNDER
        color+=lightning(uvPoint,mu,daily ? max(ground.g-ground.r*.65,0.) : cloud,ground);
      #endif
    }
    gl_FragColor = vec4(color, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Single-scattering approximation. The outer shell fades to zero at its
// tangent, with the maximum path length at the solid limb.
export const atmosphereFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform vec3 sunPosition, tint;
  uniform float haze, thickness;
  ${eclipseGLSL}
  varying vec3 radial, center;
  void main() {
    #include <logdepthbuf_fragment>
    vec3 n = normalize(radial);
    vec3 v = normalize(cameraPosition - center - radial);
    vec3 l = normalize(sunPosition - center);
    float mu = dot(n, l);
    float cosine = dot(v, l);
    float tangent = sqrt(1. - 1. / ((1. + thickness) * (1. + thickness)));
    float ray = max(dot(v, n), 0.) / tangent;
    float column = smoothstep(0., 1., ray) * exp(-1.6 * max(0., ray - 1.));
    float rayleigh = .75 * (1. + cosine * cosine);
    float mie = .28 / pow(max(.12, 1.49 + 1.4 * cosine), 1.5);
    float twilight = exp(-abs(mu) * 9.);
    vec3 sunset = tint.b > tint.r ? vec3(1.,.32,.10) : vec3(.55,.74,1.);
    vec3 sky = mix(tint, sunset, .6 * twilight);
    float light = smoothstep(-.23, .32, mu);
    vec3 scatter = sky * rayleigh + vec3(.7,.78,.89) * mie * .20;
    gl_FragColor = vec4(scatter, min(.84, column * haze * (.54 * light + .22 * twilight) * (.08+.92*directSun(n))));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// NASA PDS Ring-Moon Systems Node tables, distances from planet centre (km).
// Widths below a pixel are filtered and boosted, not physical optical depths.
export const ringBoundsKm = {
  Jupiter:[89000,225000], Saturn:[66500,141500],
  Uranus:[41300,52200], Neptune:[40500,63700],
};

export const ringFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform vec3 sunPosition;
  uniform float radius, planetKm, flood, arcPhase;
  uniform int systemId;
  varying vec3 radial, center;
  varying vec2 uvPoint;
  ${shadow}

  float strip(float km,float mid,float halfWidth,float pixel) {
    float x=abs(km-mid);
    return 1.-smoothstep(max(0.,halfWidth-.45*pixel),halfWidth+.8*pixel,x);
  }
  float arc(float angle,float mid,float width) {
    return smoothstep(cos(width),cos(.45*width),cos(angle-mid));
  }
  void main() {
    #include <logdepthbuf_fragment>
    vec2 xy=uvPoint-.5;
    float km=length(radial)/radius*planetKm;
    float px=max(1.,fwidth(km));
    vec3 sun=normalize(sunPosition-center);
    vec3 eye=normalize(cameraPosition-center-radial);
    vec3 normal=normalize(cross(dFdx(radial),dFdy(radial)));
    float elevation=abs(dot(normal,eye));
    float lit=abs(dot(normal,sun));
    float scatter=pow(max(.001,-dot(eye,sun)),4.);
    float density;
    vec3 tint;
    if (systemId==1) {
      float halo=smoothstep(89400.,123000.,km)*strip(km,106200.,16800.,px);
      float mainRing=strip(km,125970.,2970.,px);
      float amalthea=strip(km,155145.,26205.,px);
      float thebe=strip(km,175420.,46480.,px);
      density=(.072*halo+.215*mainRing+.034*amalthea+.024*thebe)*(.82+.40*scatter);
      tint=vec3(.62,.45,.32);
    } else if(systemId==2) {
      float bands=.88+.065*sin(km*.0027)/(1.+px*.001)+.045*sin(km*.0062)/(1.+px*.002)
        +(.055*sin(km*.028)+.04*sin(km*.077))/(1.+px*.018);
      // Integrate the narrow gaps over a pixel. A binary step here
      // produces crawling black dashes in the Encke and Keeler gaps.
      float c=.29*strip(km,83233.,8742.,px)*(1.-.88*strip(km,87476.,133.,px));
      float b=mix(.78,.94,smoothstep(98400.,99600.,km))*strip(km,104772.5,12797.5,px);
      float a=.65*strip(km,129410.,7360.,px)
        *(1.-.98*strip(km,133584.,161.,px))*(1.-.38*strip(km,136505.,21.,px));
      float division=.065*strip(km,119810.,2240.,px);
      density=(a+b+c+division+.055*strip(km,70695.,3795.,px))*bands;
      density+=.063*strip(km,140219.,393.,px)+.27*strip(km,140219.,55.,px);
      tint=mix(vec3(.52,.43,.36),vec3(.98,.91,.78),smoothstep(74000.,110000.,km));
      tint=mix(tint,vec3(.83,.78,.69),smoothstep(117500.,122050.,km));
    } else if(systemId==3) {
      float epsilon=51149.*(1.-.00794*normalize(xy).x);
      float inner=strip(km,41837.,.75,px)+strip(km,42234.,1.,px)+strip(km,42571.,1.,px);
      float core=strip(km,44718.,4.,px)+strip(km,45661.,4.,px)+strip(km,47176.,.8,px)
        +strip(km,47627.,1.5,px)+strip(km,48300.,2.5,px);
      density=.16*inner+.31*core+.17*strip(km,50024.,1.,px)
        +.72*strip(km,epsilon,29.-19.*normalize(xy).x,px);
      tint=vec3(.30,.36,.39);
    } else {
      // Adams ring clumps. Relative pattern illustrative, not a longitude forecast.
      float a=atan(xy.y,xy.x)-arcPhase;
      float clumps=arc(a,0.,.036)+arc(a,.095,.038)+arc(a,.22,.062)+arc(a,.39,.115);
      density=.105*strip(km,42000.,1000.,px)+.31*strip(km,53200.,45.,px)
        +.055*strip(km,55200.,2000.,px)+.16*strip(km,57200.,85.,px)
        +(.36+.61*clumps)*strip(km,62933.,7.5+clumps*30.,px);
      tint=mix(vec3(.39,.40,.44),vec3(.84,.77,.66),clumps);
    }
    float optical=density*mix(1.45,1.,elevation);
    float alpha=clamp(optical,0.,.98)*(1.-smoothstep(.022,.095,px/planetKm));
    float light=ringSunlight(radial,sunPosition-center,radius)*(.46+.54*sqrt(lit)+.14*scatter);
    gl_FragColor=vec4(tint*mix(light,1.,flood),alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Archive models may include the rings in the same mesh as the globe.
export function addArchiveRingShadow(material, sunPosition, bodyCenter, radius) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      ringSun: { value: sunPosition }, ringCenter: { value: bodyCenter }, ringRadius: { value: radius },
    });
    shader.vertexShader = 'varying vec3 ringWorld;\n' + shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nringWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = 'varying vec3 ringWorld; uniform vec3 ringSun, ringCenter; uniform float ringRadius;\n'
      + shadow + shader.fragmentShader.replace('#include <tonemapping_fragment>', `
        vec3 ringOffset = ringWorld - ringCenter;
        if (length(ringOffset) > 1.045 * ringRadius) {
          float density=bandProfile(length(ringOffset)/ringRadius*60268.);
          if(density<.01)discard;
          gl_FragColor.rgb *= mix(.25,1.1,density);
          gl_FragColor.rgb *= ringSunlight(ringOffset, ringSun - ringCenter, ringRadius);
        }
        #include <tonemapping_fragment>
      `);
  };
}

// The 304 Å image supplies the location and fine structure of active regions.
// Animate their emissivity without sliding the measured map across the disc.
export const solarSurfaceFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  varying vec3 radial, center;
  varying vec2 uvPoint;
  uniform sampler2D solarMap;
  uniform float invertY, phase, meter;
  void main(){
    #include <logdepthbuf_fragment>
    vec3 n=normalize(radial);
    float mu=clamp(dot(n,normalize(cameraPosition-center-radial)),0.,1.);
    vec2 uv=vec2(uvPoint.x,mix(uvPoint.y,1.-uvPoint.y,invertY));
    vec3 base=texture2D(solarMap,uv).rgb;
    float activeRegion=smoothstep(.24,.92,base.g);
    float pulse=pow(.5+.5*sin(phase*.56+n.x*8.+n.y*14.),8.);
    float filament=.5+.5*sin(phase*.69+dot(n,vec3(48.,95.,33.)));
    vec3 color=base*vec3(1.08,1.05,.86)*(.73+.3*sqrt(mu));
    color+=vec3(.6,.29,.052)*pow(1.-mu,4.);
    color+=activeRegion*(.12+.70*pulse)*(.7+.3*filament)*vec3(1.,.83,.47);
    color*=1.16-.22*meter;
    gl_FragColor=vec4(color,1.);
    #include <colorspace_fragment>
  }
`;

// The plane follows the solar disc. Projecting solar north onto camera
// right/up keeps the polar plumes aligned as the observer orbits the Sun.
export const coronaFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  varying vec2 uvPoint;
  uniform float phase, limb, tilt, meter;
  float strandSeed(float i) {
    vec3 x = fract(vec3(i)*vec3(.1031,.11369,.13787));
    x += dot(x,x.yzx+19.19);
    return fract((x.x+x.y)*x.z);
  }
  float strands(float angle, float count) {
    float x = (angle/6.2831853+.5)*count;
    float k=floor(x), f=fract(x);
    return mix(strandSeed(mod(k,count)),strandSeed(mod(k+1.,count)),f*f*(3.-2.*f));
  }
  void main(){
    #include <logdepthbuf_fragment>
    vec2 p=uvPoint*2.-1.;
    float r=length(p);
    if(r>1.) discard;
    float h=max(r-limb,0.);
    vec3 halo=vec3(1.,.54,.18)*(.56*exp(-h*5.)+.94*exp(-h*13.));
    halo+=vec3(1.,.97,.85)*exp(-h*h*235.);
    if(limb>.04){
      float a=atan(p.y,p.x+.00001)-tilt;
      float b=a+.048*sin(5.*a+.12*phase)+.16*h*sin(4.*a+.1*phase)+.018*sin(14.*a);
      float equator=cos(a)*cos(a);
      float plume=strands(b,15.);
      float fan=strands(b+.007*sin(phase*.26-10.*h),67.);
      float ray=strands(b+.006*sin(phase*.14+16.*a),237.);
      float fine=strands(b+.011*h,497.);
      float fibers=.35+.86*fan*ray+.39*fine;
      float corona=exp(-h*(13.-2.5*equator-6.*plume))*(.09+.33*plume+.12*fan)*fibers;
      float arc=exp(-h*(39.-22.*fan))*(.26+.48*ray+.10*fine);
      float burst=pow(max(0.,cos(a*4.+.45*sin(a*7.))),18.)*
                  pow(.5+.5*cos(phase*.42+3.*a-4.*h),5.);
      vec3 gas=vec3(1.,.59,.33)*corona+vec3(1.,.40,.075)*arc;
      gas+=vec3(1.,.75,.37)*(.88*exp(-h*142.)+.52*burst*exp(-10.*h));
      halo=mix(halo,gas,smoothstep(.04,.27,limb));
    }
    gl_FragColor=vec4(halo*(1.-.18*meter),1.-smoothstep(.59,1.,r));
  }
`;
