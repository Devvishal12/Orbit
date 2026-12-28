const shadow = /* glsl */ `
  // Approximate radii in km, NASA PDS Ring-Moon Systems Node.
  float bandProfile(float km) {
    if(km<66900. || km>136775.)return 0.;
    if(abs(km-133590.)<163. || abs(km-136505.)<21.)return 0.;
    if(km<74658.)return .055;
    if(km<92000.)return .29;
    if(km<117580.)return .94;
    if(km<122170.)return .085;
    return .65;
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
  varying vec3 radial;
  varying vec3 center, northPole;
  varying vec2 uvPoint;
  void main() {
    uvPoint = uv;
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
  uniform float haze, relief, wind, lightMode;
  uniform bool cities, clouds, daily, earth;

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

    vec3 ground = texture2D(surfaceMap, uvPoint).rgb;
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
      if (cities && lightMode > -.5 && mu < .04) {
        float power = texture2D(nightMap, uvPoint).r;
        float night = 1. - smoothstep(-.22, .04, mu);
        color += mix(vec3(1., .46, .14), vec3(1., .83, .59), power) * (power * night * 1.6);
      }
      // Grazing rays traverse more haze. Clouds dim the city lights below.
      color = mix(color, vec3(.90,.94,1.) * (fill + sky + max(mu,0.) * 1.12), cloud);
      float grazing = (1. - viewCos) * (1. - viewCos);
      color = mix(color, tint * (.16 + .25 * max(mu,0.)), .36 * haze * grazing * smoothstep(-.12,.3,mu));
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
    gl_FragColor = vec4(scatter, min(.84, column * haze * (.54 * light + .22 * twilight)));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const ringFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform vec3 sunPosition;
  uniform float radius;
  uniform float saturn;
  varying vec3 radial;
  varying vec3 center;
  varying vec2 uvPoint;
  ${shadow}
  void main() {
    #include <logdepthbuf_fragment>
    float r = length(uvPoint - 0.5) * 2.0;
    float km=length(radial)/radius*60268.;
    float density=bandProfile(km);
    float bands=.86+.07*sin(r*148.)+.07*sin(r*231.)+.045*sin(r*700.)/(1.+fwidth(r)*700.);
    vec3 ice = mix(vec3(0.67, 0.57, 0.47), vec3(0.92, 0.85, 0.73), smoothstep(0.70, 0.81, r));
    vec3 tint = mix(vec3(0.35, 0.56, 0.60), ice, saturn);
    float sunlight = ringSunlight(radial, sunPosition - center, radius);
    gl_FragColor = vec4(tint * sunlight, bands * mix(0.30, density, saturn));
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

// A 304 Å map records the upper chromosphere. This shader keeps the measured
// active regions fixed in solar coordinates. The limb and motion are illustrative.
export const solarSurfaceFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  varying vec3 radial;
  varying vec3 center;
  varying vec2 uvPoint;
  uniform sampler2D solarMap;
  uniform float invertY;
  uniform float phase;
  void main(){
    #include <logdepthbuf_fragment>
    vec3 n = normalize(radial);
    float mu = clamp(dot(n,normalize(cameraPosition-center-radial)),0.,1.);
    vec2 uv = vec2(uvPoint.x,mix(uvPoint.y,1.-uvPoint.y,invertY));
    vec3 mapColor = texture2D(solarMap, uv).rgb;
    float bright = smoothstep(.09,.85,mapColor.g);
    float flux = .5 + .25*sin(phase*.65+uv.x*138.+uv.y*37.) + .25*sin(phase*.46-uv.y*183.);
    vec3 c = mapColor * vec3(.97,.93,.86);
    c *= (.71+.29*sqrt(mu))*(1.+.07*bright*(flux-.5));
    c += vec3(.42,.20,.036)*pow(1.-mu,5.);
    gl_FragColor = vec4(c,1.);
    #include <colorspace_fragment>
  }
`;

// Thin corona behind the globe. Angular structure fades as the Sun becomes
// unresolved, leaving a compact light source in outer-system views.
export const coronaFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  varying vec2 uvPoint;
  uniform float phase;
  uniform float limb;
  void main(){
    #include <logdepthbuf_fragment>
    vec2 p = uvPoint*2.-1.;
    float r = length(p);
    if(r>1.)discard;
    float a = atan(p.y,p.x+.00001);
    float near = smoothstep(.045,.345,limb);
    float h = max(r-limb,0.);
    float q = a + .07*h*sin(7.*a-phase*.07);
    float strands = .5 + .22*sin(19.*q+.3*phase) + .17*cos(41.*q-.55*phase)
                         + .09*sin(93.*q+sin(11.*q)) + .06*cos(171.*q+.4*phase);
    float stream = .43 + .27*cos(2.*a-.4) + .17*cos(7.*q+.4) + .13*sin(13.*q);
    float glow = (.23+.28*strands)*exp(-h*(8.-3.*stream));
    float loops = exp(-h*(32.-11.*strands)) * (.39+.52*strands);
    vec3 gas = vec3(1.,.38,.095)*glow + vec3(1.,.51,.13)*loops;
    gas += vec3(1.,.76,.31)*.68*exp(-h*190.);
    vec3 light = vec3(1.,.57,.19)*(.65*exp(-h*4.8)+.85*exp(-h*13.));
    light += vec3(1.,.95,.77)*exp(-h*h*210.);
    gl_FragColor = vec4(mix(light,gas,near),1.-smoothstep(.63,1.,r));
  }
`;
