// Equirectangular maps render on a lit sphere. Saturn's rings have their own mesh
// so the back half disappears behind the globe as the camera tilts.
const vertexSource = `
attribute vec3 aPosition;
attribute vec2 aUv;
uniform vec2 uAspect;
uniform vec3 uAngles;
uniform float uScale;
uniform vec3 uWind;
uniform mediump float uFlow;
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
  if(uWind.x>3.5){
    // Neptune's field shares the sphere's spin and drag transforms.
    vPosition=p;
    vNormal=vec3(0.,0.,1.);
    vUv=aUv;
    gl_Position=vec4(p.xy*uAspect*uScale,clamp(-.14*p.z,-.99,.99),1.);
    return;
  }
  if(uWind.x>2.5){
    p=aPosition;
    if(aUv.y>=0.){
      float phase=6.283185*uFlow+.58*min(p.x,0.);
      p.yz=mat2(cos(phase),sin(phase),-sin(phase),cos(phase))*p.yz;
      p.x=p.x>0.?p.x*inversesqrt(1.+.047*p.x*p.x):p.x*(1.+.24*abs(p.x));
    }
    vPosition=p;
    vNormal=vec3(0.,0.,1.);
    vUv=aUv;
    gl_Position=vec4(p.xy*uAspect*uScale,-.12*p.z,1.);
    return;
  }
  if(uWind.x<0.){
    vPosition=vec3(aPosition.xy/uScale,0.);
    if(uWind.y>1.5)vPosition.xy/=uAspect;
    vNormal=vec3(0.,0.,1.);
    vUv=aUv;
    gl_Position=vec4(aPosition.xy,.98,1.);
    return;
  }
  if(uWind.x>1.5){
    float tail=smoothstep(0.,4.,-p.x);
    p.y+=tail*.15*sin(6.283185*uFlow+1.6*p.x);
    p.x*=1.+.025*sin(12.56637*uFlow)*smoothstep(0.,3.,p.x);
  }else if(uWind.x>0.){
    float reach=max(0.,length(p)-1.);
    float dayside=smoothstep(-.2,.95,p.x);
    float wave=sin(6.283185*uFlow+2.4*p.x);
    p.x-=reach*mix(uWind.x+.13*wave,.74,dayside);
    p.y+=.085*reach*wave*(1.-dayside);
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
uniform mediump float uFlow;
uniform float uNose;
uniform bool uMars;
uniform bool uJovian;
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

  if(uRing>11.5){
    // Solar wind drapes around Venus's ionosphere into two downstream lobes.
    vec2 q=vPosition.xy;
    float t=6.283185*uFlow;
    float x=max(q.x,0.);
    float h=abs(q.y-.022*sin(3.*x-2.*t)*smoothstep(0.,2.,x));
    float rim=length(vec2(min(q.x,0.),h))-1.045+.13*(1.-exp(-.55*x));
    float bow=q.x+1.34-.46*h*h;
    float front=1.-smoothstep(-.6,.35,q.x);
    vec3 col=vec3(.28,.78,1.)*front*exp(-4.*abs(rim))*.8;
    col+=vec3(.64,.9,1.)*exp(-36.*abs(bow))*.42;
    float row=floor(q.y*53.);
    float seed=fract(sin(row*12.9898)*4375.5453);
    float lane=abs(fract(q.y*53.)-.5);
    float streak=fract(1.25*q.x+seed-uFlow*(6.+floor(seed*5.)));
    float wind=(1.-smoothstep(.07,.29,lane))*smoothstep(.64,.98,streak);
    wind*=smoothstep(-3.2,-1.,q.x)*(1.-smoothstep(-.08,.34,bow));
    col+=mix(vec3(1.,.26,.05),vec3(1.,.93,.62),smoothstep(-1.4,0.,bow))*wind;
    float wave=.8+.2*cos(7.*x-5.*t+8.*h);
    float inner=abs(h-.52);
    float wake=smoothstep(-.25,.36,q.x)*exp(-.16*x);
    vec3 gold=vec3(1.,.57,.23);
    col+=gold*wake*wave*(.44*exp(-6.*abs(rim+.16))+.31*exp(-3.*h));
    col+=vec3(1.,.86,.61)*(.91*exp(-65.*abs(rim))+wake*.88*exp(-67.*inner));
    float a=min(1.,1.3*max(col.r,max(col.g,col.b)));
    gl_FragColor=vec4(col/max(.001,a),a);
    return;
  }
  if(uRing>10.5){
    float glint=pow(.5+.5*cos(6.283185*(vUv.x-uFlow+vUv.y)),12.);
    float night=smoothstep(.3,1.8,vPosition.x);
    vec3 hue=mix(vec3(.9,.96,1.),vec3(.82,.39,1.),night*(1.-smoothstep(1.,2.,abs(vPosition.y))));
    gl_FragColor=vec4(hue,.38+.5*glint);
    return;
  }
  if(uRing>9.5){
    vec2 q=vPosition.xy;
    float t=6.283185*uFlow;
    float x=max(q.x,0.);
    float y=q.y-.196+.21*x+.08*sin(2.*x-t)*smoothstep(1.,4.,x);
    float d=length(vec2(min(q.x,0.),.84*y))-.27*x-1.44;
    float shock=d-.62-.048*sin(t);
    float veil=smoothstep(-.15,.15,d)*(1.-smoothstep(-.08,.08,shock));
    vec3 col=vec3(.65,.77,1.)*(.13*veil+.39*exp(-20.*abs(shock))+.23*exp(-23.*abs(d)));
    float wave=.68+.32*cos(4.*x-3.*t);
    float wake=smoothstep(.4,1.5,x)*exp(-4.*abs(y));
    col+=wake*wave*mix(vec3(.31,.66,1.),vec3(.47,.58,.95),smoothstep(1.,5.,x));
    col+=vec3(.63,.07,.94)*exp(-1.3*length(vec2(q.x-1.25,1.6*y)))*(.8+.2*sin(t));
    float a=min(1.,1.4*max(col.r,max(col.g,col.b)));
    gl_FragColor=vec4(col/max(a,.001),a);
    return;
  }
  if(uRing>8.5){
    if(vUv.y>1.5){
      gl_FragColor=vec4(vUv.y>2.5?vec3(1.,.88,.12):vec3(.1,.95,1.),.95);
    }else if(vUv.y<0.){
      gl_FragColor=vec4(.73,.8,.91,.09);
    }else{
      float glint=pow(.5+.5*cos(6.283185*(vUv.x+vUv.y-uFlow)),14.);
      float fade=1.-smoothstep(5.,12.,length(vPosition));
      gl_FragColor=vec4(1.,.48+.28*glint,.15+.17*glint,fade*(.49+.44*glint));
    }
    return;
  }
  if(uRing>7.5){
    if(vUv.y<0.){
      gl_FragColor=vec4(.72,.8,.88,.095+.12*smoothstep(3.,4.8,vPosition.x));
    }else{
      float pulse=pow(.5+.5*cos(6.283185*(vUv.x-uFlow+vUv.y)),18.);
      float fade=1.-smoothstep(3.,11.,length(vPosition));
      gl_FragColor=vec4(mix(vec3(1.,.47,.13),vec3(1.,.86,.46),pulse),fade*(.42+.5*pulse));
    }
    return;
  }
  if(uRing>6.5){
    // Saturn's solar-wind frame, with a tilted equatorial plasma sheet.
    float t=6.283185*uFlow;
    vec2 p=vPosition.xy;
    vec2 q=mat2(.961,-.276,.276,.961)*p;
    float tail=smoothstep(0.,5.,q.x);
    q.y-=tail*.24*sin(1.5*q.x-t);
    float nose=3.6+.10*sin(2.*t);
    float shell=length(vec2(min(q.x,0.),q.y*1.16))-.22*max(q.x,0.);
    float mp=shell-nose;
    float bow=mp-1.07;
    float sheath=smoothstep(-.12,.1,mp)*(1.-smoothstep(-.08,.12,bow));
    vec3 silver=vec3(.79,.86,1.);
    vec3 col=silver*(.26*sheath+.45*exp(-9.*abs(mp))+.38*exp(-5.*abs(bow)));
    float inner=1.-smoothstep(-.22,.0,mp);
    float disc=length(vec2(q.x,q.y*2.45));
    float sheet=abs(q.y)-.82-.43*tail;
    float heat=max(1.-smoothstep(2.7,4.9,disc),tail*(1.-smoothstep(-.6,.45,sheet)));
    col+=inner*heat*vec3(.68,.045,.06)*(.78+.18*sin(3.*q.x-2.*t));
    float angle=atan(q.y*2.45,q.x+.0001);
    float orbit=exp(-35.*abs(disc-3.28));
    float current=exp(-15.*abs(disc-2.65));
    col+=silver*(.68*orbit+current*(.45+.42*cos(5.*angle-3.*t)));
    vec2 moon=vec2(3.28*cos(t),1.34*sin(t));
    float dist=length(q-moon);
    col+=vec3(.55,.82,1.)*(1.-smoothstep(.075,.115,dist)+.65*exp(-6.*dist));
    col+=vec3(.18,.68,.88)*exp(-10.*abs(q.y-moon.y))*smoothstep(0.,.18,q.x-moon.x)*exp(-1.7*abs(q.x-moon.x));
    // Polar lobes fan out from the cusps into the tail.
    float h=abs(q.y);
    float arc=length(vec2(min(q.x,0.),h))-.32*max(q.x,0.);
    float lobe=abs(fract((arc+.13*sin(q.x-t))*1.55)-.5);
    float cusp=abs(q.x)-.85*(h-1.);
    col+=silver*inner*smoothstep(.8,1.6,h)*smoothstep(-.25,.6,cusp)*(.48*exp(-18.*lobe)+.14*exp(-4.*lobe));
    float path=q.x-.7*max(0.,4.3+min(0.,q.x))+.8*h;
    float phase=fract(3.*uFlow-.76*path);
    float lane=abs(mp-.53);
    float arrow=(1.-smoothstep(.18,.23,phase))*(1.-smoothstep(.0,.04,lane-.82*phase));
    float stem=(1.-smoothstep(.028,.06,lane))*(1.-smoothstep(.25,.53,phase));
    float wind=abs(fract((q.y-.32*q.x)*.65)-.5);
    float stream=(1.-smoothstep(.015,.04,wind))*smoothstep(.02,.36,bow)*(.42+.38*cos(5.*q.x-4.*t));
    col+=vec3(1.,.63,.09)*(max(arrow,stem)+stream);
    float opacity=clamp(max(col.r,max(col.g,col.b))*1.4,0.,1.);
    gl_FragColor=vec4(col/max(.001,opacity),opacity);
    return;
  }
  if(uRing>5.5){
    vec2 q=vPosition.xy;
    float t=6.283185*uFlow;
    float tail=smoothstep(0.,4.,-q.x);
    q.y-=tail*.15*sin(t+1.6*q.x);
    float nose=3.22+.08*sin(2.*t);
    float edge=q.x+.44*q.y*q.y-nose;
    float shock=edge-.32;
    float sheath=exp(-3.8*abs(edge));
    float disc=exp(-4.*abs(q.y+.09*sin(t+q.x)))*(1.-smoothstep(1.,3.,abs(q.x)));
    vec3 color=vec3(.17,.29,.65)*(.13+.28*disc)*(1.-smoothstep(-.65,.1,edge));
    color+=vec3(.7,.46,1.)*(.62*sheath+.54*exp(-40.*abs(edge)));
    color+=vec3(.94,.19,.54)*.43*exp(-12.*abs(shock));
    // Advect arrowheads along the two flanks of the bow shock.
    float bend=max(0.,nose+.65-q.x);
    float lane=abs(q.y)-.87*bend*bend;
    float dy=abs(mod(lane+.39,.78)-.39);
    float phase=fract((q.x-abs(q.y)*.36)*.84+3.*uFlow);
    float head=(1.-smoothstep(.13,.17,phase))*(1.-smoothstep(.0,.025,dy-.62*phase));
    float line=1.-smoothstep(.009,.03,dy);
    float wind=max(head,line*(.24+.65*(1.-phase)));
    color+=vec3(1.,.86,.42)*wind*smoothstep(.03,.21,edge)*smoothstep(.04,.45,lane);
    gl_FragColor=vec4(color,1.);
    return;
  }
  if(uMars && uRing>3.5){
    vec2 p=vPosition.xy;
    float t=6.283185*uFlow;
    float wake=smoothstep(.25,1.95,p.x);
    float wave=sin(5.*p.x-2.*t);
    p.y-=wake*(.09*wave+.04*sin(11.*p.x-3.*t));
    float front=length(vec2(min(p.x,0.),p.y));
    float shock=front-uNose-.24*wake-.035*sin(6.*p.y-t);
    float boundary=front-1.09-.11*wake;
    float upstream=smoothstep(.03,.26,shock);
    float flow=sin(8.*p.x-3.*t+3.*p.y);
    float drape=boundary*9.+.16*flow+.07*sin(21.*p.y+t);
    float lines=1.-smoothstep(.012,.11,abs(fract(drape)-.5));
    float wind=1.-smoothstep(.005,.045,abs(fract(2.25*(p.y-p.x)+.1*wave)-.5));
    float arc=exp(-26.*abs(shock));
    float glow=exp(-6.*abs(shock))+.6*exp(-10.*abs(boundary));
    vec3 orange=vec3(1.,.34,.07);
    vec3 color=vec3(.38,.115,.095)*glow;
    color+=orange*(.35*arc+.55*exp(-50.*abs(boundary)));
    color+=orange*(.52+.26*flow)*mix(lines*smoothstep(-.12,.02,boundary),wind,upstream);
    // Draped flux tubes and escaping ions downstream of Mars.
    float x=p.x-1.;
    float twist=sin(11.*x-2.*t);
    float tubes=abs(p.y-.52+.13*x)-.16*twist;
    float threads=exp(-95.*abs(tubes)) + exp(-95.*abs(tubes+.32*twist));
    float ions=abs(p.y+.56+.15*x-.055*wave);
    float trail=pow(.5+.5*cos(23.*x-5.*t),6.)*exp(-15.*ions);
    color+=smoothstep(.64,1.22,p.x)*(orange*(.7*threads+.25*exp(-6.*ions))+vec3(1.,.68,.32)*trail);
    gl_FragColor=vec4(color,1.);
    return;
  }
  if(uRing>3.5){
    // Sun at right. The shock and wake move in the solar frame.
    vec2 q=vPosition.xy;
    float time=6.283185*uFlow;
    float tail=smoothstep(0.,2.7,-q.x);
    q.y-=tail*.13*sin(time+2.4*q.x);
    float shock=q.x+.32*q.y*q.y-uNose+.065*sin(time*2.-q.y*1.6);
    float inside=1.-smoothstep(-.34,.02,shock);
    float bow=exp(-19.*abs(shock));
    float sheath=exp(-4.8*abs(shock));
    float stream=abs(q.y)*(.35+.65*smoothstep(-.25,1.5,shock));
    float band=fract(stream*5.+.09*sin(time+q.x*3.));
    float wire=1.-smoothstep(.005,.047,abs(band-.5));
    float pulse=pow(.5+.5*cos(11.*q.x+time*4.+floor(stream*5.)*2.4),5.);
    vec3 amber=vec3(1.,.45,.12)*wire*(.18+.8*pulse)*smoothstep(-.04,.35,shock);
    vec3 red=vec3(1.,.075,.025)*(.42*sheath+.48*bow)*(.86+.14*cos(time*2.+q.y));
    float wake=abs(q.y)+.15*sin(q.x*2.+time)*tail;
    float ripple=.5+.5*cos(wake*10.-q.x*1.7-time*2.);
    float halo=exp(-2.4*abs(length(q)-1.));
    vec3 blue=vec3(.018,.24,.61)*(.28+.52*halo+.38*tail*ripple);
    blue+=vec3(.0,.58,.89)*(.52*halo+.28*exp(-6.*abs(shock+.32)));
    gl_FragColor=vec4(amber+red+inside*blue,1.);
    return;
  }
  if (uRing > 1.5) {
    float path=vUv.x;
    float d=abs(fract(path-vUv.y-uFlow)-.5);
    float pulse=1.-smoothstep(.001,.019,d);
    float fade=1.-smoothstep(.68,1.,length(vPosition.xy)*(uJovian ? .19 : .32));
    vec3 cyan=mix(vec3(.06,.36,.98),vec3(.1,.98,1.),1.-smoothstep(1.,3.8,length(vPosition)));
    if(uJovian)cyan=vec3(.58,.93,1.);
    if(uMars)cyan=vec3(1.,.34,.055);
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

const shockRadius={mercury:1.48,venus:1.32,earth:1.92,mars:1.38,jupiter:2.14,saturn:2.58,uranus:1.86,neptune:1.82};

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
  if(id==='jupiter'){
    // Magnetic longitude slice through the flattened Jovian magnetodisc.
    for(const side of [-1,1])for(const shell of [1.13,1.42,1.85,2.35,2.92]){
      trace(t=>{
        const b=Math.PI*t,h=Math.sin(b),x=side*shell*h*h*(side<0?1+.35*(shell-1):1);
        const y=Math.cos(b)*(.83+.57*shell*h)*(1-.18*h);
        return [x*c-y*s,y*c+x*s,0];
      });
    }
    for(const sign of [-1,1])trace(t=>[0,sign*(.86+1.87*t),0]);
  }else if(id==='venus'){
    // Solar wind arrives from the right. Field lines drape around the ionosphere.
    for(let j=0;j<=12;j++)for(const sign of [-1,1])trace(t=>{
      const x=1.65-5.6*t;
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
      saturn:[1.17,1.43,1.74,2.16,2.68,3.22],
      uranus:[1.14,1.33,1.59,1.96,2.35],
      neptune:[1.12,1.35,1.64,1.97,2.28]
    };
    for(let j=0;j<16;j++)for(const shell of shells[id])trace(t=>{
      const b=Math.PI*(.08+.84*t),r=shell*Math.sin(b)**2,l=j*Math.PI/8+shell*.21;
      return [r*Math.sin(b)*Math.cos(l),r*Math.cos(b),r*Math.sin(b)*Math.sin(l)];
    });
  }
  return {vertices,triangles};
}

function dipoleMesh(tilt, offset, id) {
  const vertices=[], triangles=[];
  const angle=tilt*Math.PI/180, c=Math.cos(angle), s=Math.sin(angle);
  function curve(tag, point) {
    for(let i=0;i<=112;i++){
      const index=vertices.length/5;
      vertices.push(...point(i/112),i/112,tag);
      if(i)triangles.push(index-1,index);
    }
  }
  if(id==='mercury'){
    for(const radius of [1.15,1.42,1.8,2.35,3.2,4.1]){
      for(let j=0;j<14;j++){
        const phi=j*Math.PI/7;
        curve(j/14,t=>{
          const a=t*Math.PI, r=radius*Math.sin(a)**2;
          const side=r*Math.sin(a), raw=side*Math.cos(phi);
          const x=raw<0?raw/Math.sqrt(1+(raw/1.52)**2):raw;
          return [x,offset+r*Math.cos(a)-.21*Math.max(0,x),side*Math.sin(phi)];
        });
      }
    }
    return {vertices,triangles};
  }
  if(id==='neptune'){
    // Tilt from local north, with the dipole displaced toward one hemisphere.
    for(const radius of [1.4,1.95,2.7,3.75,5.2,7.5,10.5]){
      for(let j=0;j<16;j++){
        const phi=j*Math.PI/8+radius*.07;
        curve(j/16,t=>{
          const a=Math.PI*t, r=radius*Math.sin(a)**2;
          const axial=r*Math.cos(a), side=r*Math.sin(a);
          const x=side*Math.cos(phi);
          return [s*axial+c*x,c*axial-s*x-offset,side*Math.sin(phi)];
        });
      }
    }
    for(let i=0;i<15;i++){
      const phi=i*Math.PI/15, r=4.8+i*.32;
      curve(-1,t=>{
        const a=2*Math.PI*t;
        return [r*Math.cos(a),r*Math.sin(a)*Math.cos(phi),r*Math.sin(a)*Math.sin(phi)];
      });
    }
    for(const sign of [-1,1]){
      for(let j=-5;j<=5;j++){
        curve(sign>0?2:3,t=>{
          const d=sign*2.3*t;
          const w=j*(t<.74?.006:.11*(1-t));
          return [s*d+c*w,c*d-s*w-offset,0];
        });
      }
    }
    return {vertices,triangles};
  }
  for(const radius of [1.45,2,2.8,4,5.8,7.4]){
    for(let j=0;j<12;j++){
      const phi=j*Math.PI/6;
      curve(j/12,t=>{
        const a=Math.PI*t, r=radius*Math.sin(a)**2;
        const axial=r*Math.cos(a)+offset, side=r*Math.sin(a);
        const y=side*Math.cos(phi);
        return [c*axial-s*y,s*axial+c*y,side*Math.sin(phi)];
      });
    }
  }
  // Bowed outer grid opens into the downstream tail.
  const shell=(x,a)=>{
    const r=5.6*Math.sqrt(Math.max(0,1-x/4.8));
    return [x,r*Math.cos(a),r*Math.sin(a)];
  };
  for(let i=0;i<24;i++){
    curve(-1,t=>shell(4.8-17*t*t,i*Math.PI/12));
    curve(-1,t=>shell(4.8-17*((i+1)/24)**2,t*Math.PI*2));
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
    ['uAspect', 'uAngles', 'uScale', 'uWind', 'uFlow', 'uNose', 'uMars', 'uJovian', 'uMap', 'uRing', 'uAtmosphere', 'uEmission', 'uTint', 'uLight', 'uVisit', 'uOcean', 'uCut']
      .map(name => [name, gl.getUniformLocation(program, name)])
  );
  const position = gl.getAttribLocation(program, 'aPosition');
  const uv = gl.getAttribLocation(program, 'aUv');
  const anisotropy = gl.getExtension('EXT_texture_filter_anisotropic');
  const filtering = anisotropy && Math.min(4, gl.getParameter(anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT));
  const fields = new Map();
  const plasma=mesh(gl,{vertices:[-1,-1,0,0,0, 1,-1,0,1,0, 1,1,0,1,1, -1,1,0,0,1],triangles:[0,1,2,0,2,3]});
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
    gl.uniform1f(uniforms.uScale, (view.field ? (body.id==='jupiter' ? .18 : body.id==='saturn' ? .15 : body.id==='uranus' ? .165 : body.id==='neptune' ? .25 : body.id==='mercury' ? .24 : .39) : body.id === 'saturn' ? .45 : .77) * view.zoom);
    gl.uniform3f(uniforms.uTint, ...tint);
    const venus=body.id==='venus';
    gl.uniform3f(uniforms.uLight, ...(view.field ? ((venus||body.id==='mercury'||body.id==='mars'||body.id==='saturn')?[-.85,.3,.88]:[1,.08,.14]) : view.light || [-.7,.5,.65]));
    gl.uniform3f(uniforms.uCut, view.cut || 0, view.layer || 0, view.family || 0);
    gl.uniform1f(uniforms.uOcean, body.id==='earth'?1:0);
    gl.uniform1f(uniforms.uVisit, view.light ? 1 : 0);
    gl.uniform1f(uniforms.uAtmosphere, planet.atmosphere);
    gl.uniform1f(uniforms.uEmission, planet.emission ?? 0);
    gl.uniform3f(uniforms.uAngles, view.yaw, view.pitch, planet.roll);
    gl.uniform1f(uniforms.uRing, 0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    drawMesh(sphere);
    const mercury=body.id==='mercury';
    if((venus||mercury||body.id==='saturn') && view.field){
      gl.uniform1f(uniforms.uFlow,view.flow||0);
      gl.uniform3f(uniforms.uWind,-1,venus?2:1,.14);
      gl.uniform1f(uniforms.uRing,venus?12:mercury?10:7);
      gl.depthMask(false);
      drawMesh(plasma);
      gl.depthMask(true);
      gl.uniform3f(uniforms.uWind,0,0,.14);
    }
    if (body.id === 'saturn' && !view.cut) {
      gl.uniform1f(uniforms.uRing, 1);
      gl.uniform3f(uniforms.uAngles, 0, view.pitch, planet.roll);
      gl.depthMask(false);
      drawMesh(rings);
      gl.depthMask(true);
    }
    if(view.field && (mercury||body.id==='uranus'||body.id==='neptune')){
      const neptune=body.id==='neptune';
      if(!fields.has(body.id))fields.set(body.id,{field:mesh(gl,dipoleMesh(view.field[0],view.field[1],body.id))});
      gl.uniform1f(uniforms.uFlow,view.flow||0);
      gl.uniform1f(uniforms.uRing,mercury?11:neptune?9:8);
      gl.uniform3f(uniforms.uWind,(mercury||neptune)?4:3,0,.12);
      gl.depthMask(false);
      if(mercury)gl.uniform3f(uniforms.uAngles,0,0,0);
      drawMesh(fields.get(body.id).field,gl.LINES);
      gl.depthMask(true);
    }else if(view.field && !venus && body.id!=='saturn'){
      if(!fields.has(body.id))fields.set(body.id,{field:mesh(gl,fieldGeometry(body.id,view.field[0],view.field[1]))});
      gl.uniform1f(uniforms.uRing,2);
      if(body.id==='jupiter')gl.uniform3f(uniforms.uAngles,0,0,-.17*Math.cos(view.yaw));
      else if(body.id==='venus')gl.uniform3f(uniforms.uAngles,0,0,0);
      else gl.uniform3f(uniforms.uAngles,view.yaw,view.pitch,planet.roll);
      gl.depthMask(false);
      const bend=body.id==='venus'||body.id==='mars'?0:body.id==='jupiter' ? 2:.42;
      gl.uniform1f(uniforms.uNose,shockRadius[body.id]);
      gl.uniform1i(uniforms.uJovian,body.id==='jupiter'?1:0);
      gl.uniform1i(uniforms.uMars,body.id==='mars'?1:0);
      const {field}=fields.get(body.id);
      gl.uniform1f(uniforms.uFlow,view.flow||0);
      gl.uniform3f(uniforms.uWind,bend,1,.14);
      gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      drawMesh(field,gl.LINES);
      gl.uniform1f(uniforms.uRing,3);
      gl.uniform3f(uniforms.uWind,bend,Math.min(20,fit*.022),.14);
      gl.drawArrays(gl.POINTS,0,field.count);
      gl.uniform3f(uniforms.uAngles,0,0,0);
      gl.uniform3f(uniforms.uWind,-1,1,.14);
      gl.uniform1f(uniforms.uRing,body.id==='jupiter'?6:4);
      drawMesh(plasma);
      gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(true);
    }
  }

  return {load, draw};
}
