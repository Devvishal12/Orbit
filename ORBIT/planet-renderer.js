// Equirectangular maps render on a lit sphere. Saturn's rings have their own mesh
// so the back half disappears behind the globe as the camera tilts.
const vertexSource = `
attribute vec3 aPosition;
attribute vec2 aUv;
uniform vec2 uAspect;
uniform vec3 uAngles;
uniform float uScale;
uniform vec3 uWind;
varying vec3 vNormal;
varying vec2 vUv;
varying vec3 vPosition;

void main() {
  float sy = sin(uAngles.x), cy = cos(uAngles.x);
  float sx = sin(uAngles.y), cx = cos(uAngles.y);
  float sz = sin(uAngles.z), cz = cos(uAngles.z);
  vec3 p = vec3(cy*aPosition.x + sy*aPosition.z, aPosition.y, cy*aPosition.z - sy*aPosition.x);
  p = vec3(p.x, cx*p.y - sx*p.z, sx*p.y + cx*p.z);
  p = vec3(cz*p.x - sz*p.y, sz*p.x + cz*p.y, p.z);
  if(uWind.x>0.){
    float reach=max(0.,length(p)-1.);
    float dayside=1.-smoothstep(-.9,.1,p.x);
    p.x+=reach*mix(uWind.x,.74,dayside);
    p.y*=1.-.17*dayside*smoothstep(1.,2.,length(p));
  }
  gl_PointSize=max(1.,uWind.y);
  vPosition = p;
  vNormal = normalize(p);
  vUv = aUv;
  gl_Position = vec4(p.xy * uAspect * uScale, -uWind.z*p.z, 1.);
}
`;

const fragmentSource = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uMap;
uniform float uRing;
uniform float uFlow;
uniform float uAtmosphere;
uniform float uEmission;
uniform vec3 uTint;
uniform vec3 uLight;
uniform float uVisit;
uniform float uOcean;
uniform vec3 uCut;
varying vec3 vNormal;
varying vec2 vUv;
varying vec3 vPosition;

void main() {
  vec3 light = normalize(uLight);

  if(uRing>3.5){
    float t=vUv.x;
    float hit=exp(-110.*(t-.32)*(t-.32));
    float phase=fract(2.*t-3.*uFlow+vUv.y);
    float core=1.-smoothstep(.005,.065,abs(phase-.5));
    float streak=smoothstep(.24,.5,phase)*(1.-smoothstep(.5,.54,phase));
    float fade=1.-smoothstep(.76,1.,t);
    vec3 tint=mix(vec3(1.,.48,.12),vec3(1.,.94,.65),core);
    if(uRing>4.5){
      float halo=max(0.,1.-2.*length(gl_PointCoord-.5));
      gl_FragColor=vec4(tint,fade*halo*halo*(.19*hit+.43*core));
    }else{
      gl_FragColor=vec4(tint,fade*(.045+.57*streak+.15*hit));
    }
    return;
  }
  if (uRing > 1.5) {
    float path=vUv.x;
    float d=abs(fract(path-vUv.y-uFlow)-.5);
    float pulse=1.-smoothstep(.001,.019,d);
    float fade=1.-smoothstep(.68,1.,length(vPosition.xy)*.43);
    vec3 cyan=mix(vec3(.06,.36,.98),vec3(.1,.98,1.),1.-smoothstep(1.,3.8,length(vPosition)));
    if(uRing>2.5){
      float glow=max(0.,1.-2.*length(gl_PointCoord-.5));
      gl_FragColor=vec4(cyan+vec3(.45,.55,.55)*pulse,fade*glow*glow*(.038+.8*pulse));
    }else{
      gl_FragColor=vec4(cyan+vec3(.65)*pulse,fade*(.20+.15*vUv.y+.45*pulse));
    }
    return;
  }
  if (uRing > .5) {
    float r = vUv.x;
    float bands = .64 + .14*sin(r*119.) + .08*cos(r*247.) + .04*sin(r*390.);
    float division = 1. - .85*smoothstep(.615,.625,r) * (1. - smoothstep(.68,.69,r));
    float edges = smoothstep(0.,.10,r) * (1. - smoothstep(.92,1.,r));
    float shadow = 1. - .64*smoothstep(.12,.58,vPosition.x) * (1. - smoothstep(.45,1.38,abs(vPosition.z)));
    if (uVisit > .5) {
      float along = dot(vPosition, light);
      float impact = length(vPosition - light * along);
      shadow = along < 0. ? mix(.24, 1., smoothstep(.94,1.06,impact)) : 1.;
    }
    vec3 dust = mix(vec3(.59,.44,.30), vec3(.94,.83,.68), bands);
    gl_FragColor = vec4(dust * shadow, bands * division * edges * .88);
    return;
  }

  if (uCut.x > 0.) {
    vec2 q = vPosition.xy;
    float wall = .75 * abs(q.x) + 1.01 * (1. - uCut.x);
    if (vPosition.z > wall) {
      float r = length(vec3(q, wall));
      float band = r > .88 ? 0. : r > .56 ? 1. : r > .26 ? 2. : 3.;
      vec3 c = band < .5 ? vec3(.56,.36,.23) : band < 1.5 ? vec3(.79,.22,.08) :
               band < 2.5 ? vec3(1.,.55,.1) : vec3(1.,.87,.54);
      if (uCut.z > .5 && band < 2.5) {
        c = mix(vec3(.38,.76,.97),vec3(.08,.19,.46),1.-r);
        if (uCut.z < 1.5) c = mix(c,vec3(.96,.56,.26),r*.84);
      }
      float strata = sin(180.*r + 2.*sin(q.y*28.) + sin(q.x*47.));
      float edge = min(abs(r-.88),min(abs(r-.56),abs(r-.26)));
      c *= (.93 + .055*strata + .12*sin(33.*r)) * (q.x < 0. ? .79 : 1.);
      c *= abs(band-uCut.y)<.5 ? 1.23 : .82;
      c += .25*(1.-smoothstep(.0,.009,edge));
      gl_FragColor = vec4(c,1.);
      return;
    }
  }
  vec3 normal = normalize(vNormal);
  float sun = max(dot(normal, light), 0.);
  vec3 albedo = texture2D(uMap, vUv).rgb;
  if (uEmission > .5) {
    float limb = .69 + .46 * pow(max(normal.z, 0.), .55);
    gl_FragColor = vec4(albedo * limb, 1.);
    return;
  }
  vec3 lit = albedo * (.14 + .98 * pow(sun,.78));
  float rim = pow(1. - max(normal.z, 0.), 4.) * (.22 + .78*sun);
  if (uVisit > .5) {
    float incidence = dot(normal,light);
    float terminator = smoothstep(-.045-uAtmosphere*.25,.12,incidence);
    float limb = pow(clamp(1.-normal.z,0.,1.),3.);
    float diffuse = sqrt(max(0.,incidence+.025))*terminator;
    lit = albedo * mix(vec3(.065,.08,.115), vec3(1.04,1.02,1.), diffuse);
    float haze = uAtmosphere*pow(clamp(1.-normal.z,0.,1.),1.6)*terminator;
    vec3 sky = mix(uTint,vec3(.22,.56,1.),uOcean);
    lit = mix(lit,sky,haze*.66);
    if(uOcean>.5){
      float water = smoothstep(.025,.16,albedo.b-max(albedo.r,albedo.g));
      float reflection = max(dot(normal,normalize(light+vec3(0.,0.,1.))),0.);
      lit += vec3(.82,.92,1.)*water*sun*(.32*pow(reflection,32.)+.45*pow(reflection,160.));
      lit += vec3(.12,.43,.92)*limb*smoothstep(-.12,.42,incidence)*.42;
    }
    rim = limb*(.04+.94*smoothstep(-.14,.65,incidence));
    lit += vec3(.11,.043,.016)*uAtmosphere*(1.-smoothstep(0.,.14,abs(incidence)));
  }
  gl_FragColor = vec4(lit + uTint * rim * uAtmosphere, 1.);
}
`;

const surfaceViews = {
  sun: {yaw: 0.18, pitch: 0.10, roll: -0.09, atmosphere: 0, emission: 1},
  mercury: {yaw: -0.3, pitch: 0.06, roll: -0.08, atmosphere: 0.015},
  venus: {yaw: 0.3, pitch: 0.08, roll: -0.12, atmosphere: 0.13},
  earth: {yaw: -2.53, pitch: 0.20, roll: 0.13, atmosphere: 0.34},
  mars: {yaw: 0.2, pitch: 0.13, roll: 0.10, atmosphere: 0.12},
  jupiter: {yaw: 0.40, pitch: 0.02, roll: -0.12, atmosphere: 0.17},
  saturn: {yaw: -0.1, pitch: -0.48, roll: 0.28, atmosphere: 0.18},
  uranus: {yaw: 0, pitch: 0.18, roll: 0.55, atmosphere: 0.2},
  neptune: {yaw: -0.2, pitch: -0.11, roll: -0.17, atmosphere: 0.27}
};

export {surfaceViews};

function createProgram(gl) {
  const program = gl.createProgram();
  const shaders = [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]].map(([type, source]) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    return shader;
  });
  gl.linkProgram(program);
  shaders.forEach(shader => gl.deleteShader(shader));
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

function sphereGeometry() {
  const rows = 48;
  const columns = 48;
  const vertices = [];
  const triangles = [];
  for (let row = 0; row <= rows; row++) {
    const v = row / rows;
    const latitude = v * Math.PI;
    for (let column = 0; column <= columns; column++) {
      const u = column / columns;
      const longitude = u * Math.PI * 2;
      vertices.push(
        Math.sin(longitude) * Math.sin(latitude), Math.cos(latitude),
        Math.cos(longitude) * Math.sin(latitude), u, v
      );
      if (row < rows && column < columns) {
        const top = row * (columns + 1) + column;
        const bottom = top + columns + 1;
        triangles.push(top, bottom, top + 1, top + 1, bottom, bottom + 1);
      }
    }
  }
  return {vertices, triangles};
}

function ringGeometry() {
  const segments = 120;
  const vertices = [];
  const triangles = [];
  for (let i = 0; i <= segments; i++) {
    const angle = i / segments * 2 * Math.PI;
    [1.18, 2.27].forEach((radius, edge) => {
      vertices.push(radius * Math.cos(angle), 0, radius * Math.sin(angle), edge, i / segments);
    });
    if (i < segments) {
      const base = i * 2;
      triangles.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  }
  return {vertices, triangles};
}

// Compressed distances in planet radii. Wind is fixed in the Sun-facing frame.
function windGeometry(id){
  const nose={mercury:1.28,venus:1.17,earth:1.5,mars:1.2,jupiter:1.68,saturn:1.62,uranus:1.46,neptune:1.42}[id];
  const vertices=[],triangles=[];
  for(let j=0;j<24;j++)for(const sign of [-1,1]){
    const start=vertices.length/5,h=(j+.5)/24;
    for(let i=0;i<=112;i++){
      const t=i/112,x=-2.55+5.1*t;
      const approach=Math.max(0,Math.min(1,(x+nose+.32)/(nose+.32)));
      const curve=Math.sin(approach*Math.PI/2);
      const y=h*1.68+(nose*.87-h*.96)*Math.sqrt(curve)+.09*Math.max(0,x);
      vertices.push(x,sign*y,.16*Math.sin(j*2.4),t,(j*.618+sign*.17)%1);
      if(i)triangles.push(start+i-1,start+i);
    }
  }
  return {vertices,triangles};
}

function fieldGeometry(id,tilt,offset){
  const vertices=[],triangles=[];
  const a=tilt*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  function trace(point){
    const start=vertices.length/5;
    for(let i=0;i<=96;i++){
      const t=i/96;
      const [x,y,z]=point(t);
      vertices.push(x*c+y*s,y*c-x*s+offset,z,t,(start/97*.618034)%1);
      if(i)triangles.push(start+i-1,start+i);
    }
  }
  if(id==='venus'){
    // Solar wind arrives from the left. Field lines drape around the ionosphere.
    for(let j=0;j<=12;j++)for(const sign of [-1,1])trace(t=>{
      const x=5.6*t-1.65;
      return [x,sign*(.26+.092*j+1.04*Math.exp(-.87*x*x)),(j-6)*.08];
    });
  }else if(id==='mars'){
    for(const lon of [-2.2,-1.8,-.5,.3,1.6,2.6])for(const height of [.09,.17,.27])trace(t=>{
      const b=lon+(2*t-1)*height,r=.99+height*Math.sin(Math.PI*t);
      return [r*.78*Math.sin(b),-r*.626,r*.78*Math.cos(b)];
    });
  }else{
    const shells={
      mercury:[1.08,1.18,1.32,1.52],
      earth:[1.14,1.28,1.48,1.76,2.1,2.55],
      jupiter:[1.16,1.34,1.54,1.8,2.1,2.44,2.85],
      saturn:[1.17,1.43,1.74,2.16,2.68,3.22],
      uranus:[1.14,1.33,1.59,1.96,2.35],
      neptune:[1.12,1.35,1.64,1.97,2.28]
    };
    for(let j=0;j<16;j++)for(const shell of shells[id])trace(t=>{
      const b=Math.PI*(.08+.84*t),r=shell*Math.sin(b)**2,l=j*Math.PI/8+shell*.21;
      return [r*Math.sin(b)*Math.cos(l),r*Math.cos(b)*(id==='jupiter'?1-.26*(r-1)/r:1),r*Math.sin(b)*Math.sin(l)];
    });
  }
  return {vertices,triangles};
}

function mesh(gl, geometry) {
  const vertices = gl.createBuffer();
  const triangles = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geometry.vertices), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangles);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(geometry.triangles), gl.STATIC_DRAW);
  return {vertices, triangles, length: geometry.triangles.length, count: geometry.vertices.length/5};
}

export function createPlanetRenderer(canvas) {
  const gl = canvas.getContext('webgl', {alpha: true, antialias: true, premultipliedAlpha: false});
  if (!gl) return null;

  const program = createProgram(gl);
  const sphere = mesh(gl, sphereGeometry());
  const rings = mesh(gl, ringGeometry());
  const uniforms = Object.fromEntries(
    ['uAspect', 'uAngles', 'uScale', 'uWind', 'uFlow', 'uMap', 'uRing', 'uAtmosphere', 'uEmission', 'uTint', 'uLight', 'uVisit', 'uOcean', 'uCut']
      .map(name => [name, gl.getUniformLocation(program, name)])
  );
  const position = gl.getAttribLocation(program, 'aPosition');
  const uv = gl.getAttribLocation(program, 'aUv');
  const anisotropy = gl.getExtension('EXT_texture_filter_anisotropic');
  const filtering = anisotropy && Math.min(4, gl.getParameter(anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT));
  const fields = new Map();
  const textures = new Map();
  gl.enableVertexAttribArray(position);
  gl.enableVertexAttribArray(uv);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(program);
  gl.uniform1i(uniforms.uMap, 0);
  gl.clearColor(0, 0, 0, 0);

  function load(id) {
    if (!textures.has(id)) {
      const loading = new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => {
          if (gl.isContextLost()) {
            reject(new Error('WebGL context lost.'));
            return;
          }
          const texture = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          if (anisotropy) gl.texParameterf(gl.TEXTURE_2D, anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, filtering);
          gl.generateMipmap(gl.TEXTURE_2D);
          resolve(texture);
        };
        image.onerror = () => reject(new Error('Globe texture could not load.'));
        image.src = `assets/planet-textures/${id}.webp`;
      });
      textures.set(id, loading);
      loading.catch(() => textures.delete(id));
    }
    return textures.get(id);
  }

  function drawMesh(object,mode=gl.TRIANGLES) {
    gl.bindBuffer(gl.ARRAY_BUFFER, object.vertices);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, object.triangles);
    gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 20, 0);
    gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 20, 12);
    gl.drawElements(mode, object.length, gl.UNSIGNED_SHORT, 0);
  }

  function draw(body, texture, view) {
    const {width, height} = canvas;
    if (!width || !height || !texture || gl.isContextLost()) return;
    const fit = Math.min(width, height);
    const planet = surfaceViews[body.id];
    const tint = [1, 3, 5].map(start => parseInt(body.color.slice(start, start + 2), 16) / 255);
    gl.viewport(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(uniforms.uAspect, fit / width, fit / height);
    gl.uniform3f(uniforms.uWind,0,0,view.field ? .14 : .32);
    gl.uniform1f(uniforms.uScale, (view.field ? (body.id==='saturn' ? .27 : .43) : body.id === 'saturn' ? .45 : .77) * view.zoom);
    gl.uniform3f(uniforms.uTint, ...tint);
    gl.uniform3f(uniforms.uLight, ...(view.light || [-.7,.5,.65]));
    gl.uniform3f(uniforms.uCut, view.cut || 0, view.layer || 0, view.family || 0);
    gl.uniform1f(uniforms.uOcean, body.id==='earth'?1:0);
    gl.uniform1f(uniforms.uVisit, view.light ? 1 : 0);
    gl.uniform1f(uniforms.uAtmosphere, planet.atmosphere);
    gl.uniform1f(uniforms.uEmission, planet.emission ?? 0);
    gl.uniform3f(uniforms.uAngles, view.yaw, view.pitch, planet.roll);
    gl.uniform1f(uniforms.uRing, 0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    drawMesh(sphere);
    if (body.id === 'saturn' && !view.cut) {
      gl.uniform1f(uniforms.uRing, 1);
      gl.uniform3f(uniforms.uAngles, 0, view.pitch, planet.roll);
      gl.depthMask(false);
      drawMesh(rings);
      gl.depthMask(true);
    }
    if(view.field){
      if(!fields.has(body.id))fields.set(body.id,{field:mesh(gl,fieldGeometry(body.id,view.field[0],view.field[1])),wind:mesh(gl,windGeometry(body.id))});
      gl.uniform1f(uniforms.uRing,2);
      if(body.id==='venus')gl.uniform3f(uniforms.uAngles,0,0,0);
      else gl.uniform3f(uniforms.uAngles,view.yaw,view.pitch,planet.roll);
      gl.depthMask(false);
      const bend=body.id==='venus'||body.id==='mars'?0:body.id==='jupiter' ? .55:.42;
      const {field,wind}=fields.get(body.id);
      gl.uniform1f(uniforms.uFlow,view.flow||0);
      gl.uniform3f(uniforms.uWind,bend,1,.14);
      gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      drawMesh(field,gl.LINES);
      gl.uniform1f(uniforms.uRing,3);
      gl.uniform3f(uniforms.uWind,bend,Math.min(20,fit*.022),.14);
      gl.drawArrays(gl.POINTS,0,field.count);
      gl.uniform3f(uniforms.uAngles,0,0,0);
      gl.uniform3f(uniforms.uWind,0,Math.min(17,fit*.019),.14);
      gl.uniform1f(uniforms.uRing,4);
      drawMesh(wind,gl.LINES);
      gl.uniform1f(uniforms.uRing,5);
      gl.drawArrays(gl.POINTS,0,wind.count);
      gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(true);
    }
  }

  return {load, draw};
}
