import React, { useMemo, useRef, useState, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Color, CustomBlending, MathUtils, Matrix4, OneFactor, Quaternion, OneMinusSrcAlphaFactor, SRGBColorSpace, Vector2, Vector3 } from 'three';
import { AstroTime, MakeTime, Body, HelioState, HelioVector, RotateVector, Rotation_EQJ_ECL, Vector } from 'astronomy-engine';
import { au, positionOf } from './ephemeris.mjs';

export const optics = [['Naked Eye', 60], ['Binoculars', 8], ['Backyard Scope', 1.5], ['Deep Telescope', 0.35], ['Planetary', 0.03]];
export const initialTelescope = { lat: 0, lon: 0, az: 90, alt: 12, fov: 60, reticle:true, target:'', guides:false, clearSky:false };

export function zoomTelescope(fov, steps) {
  return MathUtils.clamp(fov * Math.exp(steps), 0.015, 60);
}

const headings = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const surfaceCoordinate = (value, positive, negative) =>
  `${Math.abs(value).toFixed(2)}°${value < 0 ? negative : positive}`;

// The sky uses the same J2000 ecliptic and AU scale as the orrery. Never
// change the parent-relative display scale or the simulation's clock here.
const rad = Math.PI / 180;
const { clamp, euclideanModulo: wrap, smoothstep: smooth } = MathUtils;
const c = 173.1446326847; // AU per day
const eqToEcl = Rotation_EQJ_ECL();
const planets = ['Mercury','Venus','Earth','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto'];
const giants = new Set(planets.slice(4,8));
const opaque = id => id === 'Venus' || id === 'Titan';
const dense = id => id === 'Earth' || id === 'Mars' || giants.has(id) || opaque(id);
export const radii = { // equatorial, polar km (NAIF pck00011, WGS84 on Earth)
  Earth:[6378.137,6356.752314], Mars:[3396.19,3376.2], Jupiter:[71492,66854],
  Saturn:[60268,54364], Uranus:[25559,24973], Neptune:[24764,24341],
};
// Horizons lists maximum equatorial diameter for the non-spherical moons.
const semiMajorKm={Phobos:13,Deimos:7.8,Io:1829.4,Europa:1562.6,Ganymede:2631.2,
  Enceladus:256.6,Dione:563.4,Rhea:765,Titan:2575.15,Ariel:581.1,Miranda:240.4};
const reflectance = { Mercury:.142, Venus:.689, Earth:.434, Moon:.12, Mars:.17, Jupiter:.538,
  Saturn:.499, Uranus:.488, Neptune:.442, Pluto:.62, Io:.63, Europa:.67, Ganymede:.43, Callisto:.17,
  Titan:.22, Enceladus:1.38, Rhea:.95, Dione:1, Phobos:.071, Deimos:.068, Triton:.76, Charon:.38 };

// Compact harmonic fits to JPL Horizons geometric positions, ECLIPJ2000,
// relative to each parent, 1900-01-01 to 2101-01-01 TDB, 19-day samples.
// MAR099, SAT441, URA182, NEP098, PLU060. A second 151-day cadence
// disambiguates frequencies. Retain the fundamental with a secular
// polynomial, then up to eight perturbations. Each row is [degree,
// angular frequencies (rad/day), alternating XYZ cosine/sine triples (km)].
// https://ssd.jpl.nasa.gov/api/horizons.api  VEC_TABLE=1, CENTER=500@planet
const satelliteFits = {
  Phobos:[4,[19.702057797051,0.007595389329,19.709663804906,39.396520212173,39.396611280394,39.396437215537,19.709754706727,19.709580738212,0.015201406791],[-1973.88,-9153.38,416.77,8153.58,-1949.16,-4192.15,-23.66,4.91,-4.06,-5.19,-19.18,-1.16,1799.49,-429.52,-924.76,435.08,2019.88,-91.27,-0.89,-4.24,-0.37,5.51,-0.86,1.41,27.43,224.79,-0.32,-200.88,24.74,101.13,-74.58,-198.01,24.93,174.46,-78.46,-91.98,60.02,-7.38,120.44,50.0,-6.35,100.36,-4.69,69.82,6.68,-62.74,-7.16,30.88,5.64,0.71,-2.76,-0.47,6.26,0.65,5.48,0.9,-2.69,-0.67,6.09,0.67,-2.28,0.34,-4.58,2.66,-0.39,5.35,-2.09,0.21,-4.18,2.72,-0.26,5.46,1.07,-0.12,2.12,1.42,-0.17,2.87]],
  Deimos:[4,[4.977013808664,4.977329739618,4.976697869352,0.000312730275,4.977646498508],[10522.22,-20001.56,-6261.5,18345.12,12177.7,-8071.07,3.43,11.58,-31.38,-0.01,15.43,23.4,-3.51,3.53,-10.26,-9.62,0.89,-18.38,-1.71,0.81,-5.39,0.45,0.75,2.19,6.67,-3.97,14.16,12.79,0.47,26.92,-117.49,-34.92,-290.61,-240.84,56.16,-621.4,-32.67,41.45,17.45,-38.52,-36.88,15.72,-4.16,8.45,2.49,-8.12,-2.1,3.66,-1.98,-5.39,0.12,-5.63,1.93,0.93]],
  Enceladus:[2,[4.585536663882,0.005898588858,9.16517471698,4.583979508119,4.587093692624,4.581108513361,4.589964819738],[161845.65,-160559.16,68451.89,173351.95,136982.54,-88565.23,17.81,7.81,-24.05,-19.79,8.32,-25.91,15.77,13.2,-6.78,-15.1,12.51,-9.99,-901.44,1301.71,-594.77,-1423.83,-744.75,528.11,453.77,-314.01,120.57,332.86,390.19,-236.69,276.97,401.72,-237.23,-464.19,264.75,-93.65,481.71,197.95,-150.57,-244.35,438.01,-205.8,-388.97,38.5,17.47,-25.91,-344.73,183.2,-0.73,-345.77,181.98,389.36,-16.11,-29.11]],
  Dione:[2,[2.295717618723,0.001470360641,4.589964883788,2.297186435993],[229874.9,-273728.51,121127.17,297586.59,192524.59,-129684.56,11.77,-6.61,-37.0,-14.91,-6.0,-43.94,-65.83,-41.54,31.01,52.12,-59.36,32.07,-1197.83,323.46,-53.37,-310.95,-1054.56,582.58,-0.97,-367.28,192.48,413.15,-17.26,-31.01,-11.8,-76.53,-149.96,-8.07,-31.25,-65.57]],
  Rhea:[2,[1.39085368171,1.391334329919,3.5e-05,2.781682536654],[-524435.14,-3100.8,52464.86,26974.76,-467438.59,242009.41,19.17,61.99,187.72,25.54,-33.16,-68.25,-18.13,160.53,-123.05,-203.71,-27.0,-25.49,224.24,1234.89,2376.52,131.52,665.68,1283.59,-764.84,352.12,-110.17,-248.06,-454.72,261.72,215.72,107.85,-77.41,-131.01,197.19,-90.63]],
  Titan:[2,[0.394042567821,3.5e-05,0.788060547156,9.7783184e-05,0.000171885455,0.000248275264,0.000325790228,1.182078633078],[-908573.31,758421.96,-302100.75,-809372.98,-777748.96,481137.49,379.28,2259.3,4869.94,42.72,734.59,1507.12,279.02,331.21,628.12,-266.25,-1192.27,-2054.01,-54023.5,24888.82,-7530.9,-17772.2,-33232.87,19006.74,9210.57,-13658.04,6136.08,14895.77,7622.2,-5389.56,8737.71,-4022.51,1215.62,1147.26,1859.44,-1015.08,-3084.43,1420.87,-429.58,-285.16,-329.99,190.55,1379.91,-636.74,192.68,115.86,81.25,-52.12,-656.05,303.42,-91.74,-55.72,-18.94,15.35,-98.86,329.5,-159.83,-365.02,-73.65,73.8]],
  Ariel:[2,[2.492952409604,0.000297032535,0.000135146932,2.494322658628,2.491581761681,4.985607749652,4.985769925398],[175616.91,-46613.43,-58650.46,-63040.56,-11182.26,-179874.48,-27.57,-7.58,-76.67,-69.74,47.55,21.17,322.78,62.85,924.84,884.32,-330.72,-286.67,62.15,-61.59,-344.85,-345.05,65.65,-71.89,244.55,-45.84,55.54,42.66,-43.33,-244.46,-147.81,21.47,-65.72,-60.39,35.03,147.41,75.63,-36.11,-140.08,-140.54,18.7,-80.75,-88.35,8.3,-79.39,-75.74,28.75,87.29,-53.24,20.34,62.31,63.05,-6.04,55.86]],
  Umbriel:[2,[1.516147875708,0.000135838182,3.032160227971,1.516291346522,0.07271115526,6.2759641e-05,0.000301089196,1.51477730947,1.5175188079],[97876.08,-54978.47,-241127.67,-240792.39,37984.51,-106401.23,92.5,133.28,6.21,21.03,-31.63,-58.44,48.04,-196.88,64.62,-41.37,-371.87,-36.3,1546.55,-296.21,303.55,259.47,-269.2,-1518.16,424.78,-50.68,302.31,285.92,-121.39,-422.03,68.98,319.35,-44.53,31.42,144.23,-18.54,119.69,-4.42,155.78,-150.25,49.04,116.65,-86.14,37.3,130.7,108.69,-17.68,40.5,7.44,12.64,103.13,100.34,-17.98,17.65,25.12,1.83,72.55,69.8,-21.09,-23.33,65.8,-17.43,-32.38,-30.48,1.3,-71.8]],
  Titania:[2,[0.721718343592,3.5e-05,0.04336059091,0.000120299305,1.443388383846,0.873053531872,0.721851583179,1.486797238991,0.000184322563],[-60894.71,-47001.11,-429444.58,-421993.75,99314.58,48969.34,136.67,365.39,-57.9,-3.29,13.59,-58.12,-85.79,-362.71,46.59,-176.63,-788.09,113.78,-726.58,219.56,433.02,404.04,-38.86,352.86,-324.08,16.93,-384.34,369.72,-125.52,-317.15,-80.75,85.89,480.45,462.29,-63.67,265.63,-215.7,30.21,-120.95,-113.22,55.22,215.48,-129.63,3.66,-173.46,-170.92,53.87,117.28,7.41,57.42,-11.68,58.44,284.22,-35.78,-65.31,34.03,140.64,140.22,-20.75,69.93,-176.03,25.95,-89.93,-64.97,21.77,59.9]],
  Oberon:[2,[0.466692008313,3.5e-05,0.043360576641,0.00010904568,0.933370344951,0.976744479181,0.933276515352,0.466827476821],[-560310.65,104148.42,-124970.33,-106712.18,102992.36,564284.17,102.95,403.99,-107.38,145.87,903.59,-140.31,214.91,1059.63,-54.53,44.0,-221.62,47.99,-1155.5,328.99,544.4,235.28,54.23,738.87,468.22,-23.74,555.93,-534.9,181.29,458.44,333.88,-173.53,-706.28,-570.1,93.33,-223.59,249.96,-13.97,288.24,276.44,-95.03,-245.52,-192.31,55.45,94.68,98.77,6.33,197.43,50.62,-37.1,-184.52,-182.41,31.83,-55.34,-63.44,-291.82,50.88,12.57,16.33,-2.18]],
  Miranda:[2,[4.44519056552,4.446157664972,4.443820319452,4.446561538081,0.000957247172,4.447932804,4.447124979761,4.442448515327,8.889423957739],[-104177.45,12228.31,-76175.16,-72093.08,30149.53,103434.89,-159.33,63.92,227.87,232.34,-13.71,166.06,317.25,-87.68,-438.19,-431.16,72.0,-330.06,-1573.37,-7178.95,999.32,-1426.19,-6521.96,906.68,1576.34,-368.13,-156.37,-200.61,-177.73,-1604.11,-361.01,-137.82,-1573.99,-1541.72,383.52,320.21,-78.65,51.45,246.92,246.32,-42.06,87.54,99.3,-46.28,-179.23,-180.91,18.14,-104.91,122.22,-50.28,-142.85,142.14,-21.33,128.61,119.82,-45.97,-138.19,-139.66,14.58,-125.95,-67.6,22.19,51.97,53.29,-2.08,70.19]],
  Triton:[4,[1.069142525463],[-205701.27,124115.54,261032.93,241629.56,249635.87,71745.68,32705.42,-37739.33,44223.27,-45851.54,65106.84,-73946.7,-10660.99,34105.57,-33280.38,-30062.54,9739.37,-14758.03,-12714.13,3274.88,-2045.81,2013.37,-14166.94,7823.82,-45.0,-5639.79,1045.33,5206.46,-922.72,-627.25]],
  Charon:[2,[0.983711736708],[-6835.46,-14477.87,-11298.75,-12677.91,-5002.39,14079.78,3.83,0.51,-3.06,-0.74,-4.44,-2.26,0.02,0.07,-0.1,-0.25,-0.06,-0.18]],
};
export function satelliteOffset(id, tt) {
  const [degree, rates, terms] = satelliteFits[id];
  let x=0, y=0, z=0, k=0;
  for(let j=0;j<rates.length;j++) {
    const a=Math.cos(rates[j]*tt), b=Math.sin(rates[j]*tt);
    let factor=1;
    for(let n=0;n<=(j===0?degree:0);n++,k+=6) {
      x+=factor*(a*terms[k]+b*terms[k+3]);
      y+=factor*(a*terms[k+1]+b*terms[k+4]);
      z+=factor*(a*terms[k+2]+b*terms[k+5]);
      factor*=tt/36525;
    }
  }
  return [x/au,y/au,z/au];
}

export function skyOffsets(time, bodies, offsets, vectors) {
  for(const {id,parent} of bodies) {
    if (!satelliteFits[id]) continue;
    const xyz=offsets[id]=satelliteOffset(id,time.tt);
    vectors[id]=xyz.map((x,i)=>vectors[parent][i]+x);
  }
}

// A synchronously rotating moon needs the pole of the same orbit that
// positioned it. Derive the local tangent around the fitted instant.
export function skyMoonAttitude(orient,out,body,date,offset,velocity,epoch) {
  if(epoch && satelliteFits[body.id]) {
    const dt=body.period/4096;
    const a=satelliteOffset(body.id,epoch.tt-dt), b=satelliteOffset(body.id,epoch.tt+dt);
    return orient(out,{...body,catalog:true},date,offset,b.map((v,i)=>v-a[i]));
  }
  return orient(out,body,date,offset,velocity);
}

// Position a geodetic observer on the reference ellipsoid. Positive
// longitude is always east here, including on IAU west-positive bodies.
export function surfaceCamera(camera, frame, site, tilt, angle, radius, id) {
  const lat=site.lat*rad, lon=-site.lon*rad-angle;
  const cos=Math.cos(lat), sin=Math.sin(lat);
  frame.zenith.set(cos*Math.cos(lon),sin,cos*Math.sin(lon)).applyQuaternion(tilt);
  frame.east.set(Math.sin(lon),0,-Math.cos(lon)).applyQuaternion(tilt);
  frame.north.crossVectors(frame.zenith,frame.east).normalize();
  const shape=radii[id];
  const ratio=shape ? (shape[1]/shape[0])**2 : 1;
  const N=(shape?shape[0]/au:radius)/Math.sqrt(cos*cos+ratio*sin*sin);
  camera.position.set(N*cos*Math.cos(lon),N*ratio*sin,N*cos*Math.sin(lon)).applyQuaternion(tilt);
  frame.groundRotation.copy(tilt).multiply(frame.spin.setFromAxisAngle(surfaceUp,angle));
  frame.pole.copy(surfaceUp).applyQuaternion(tilt);
}

function aim(camera,frame,az,alt) {
  const {east,north,zenith,look}=frame;
  look.copy(north).multiplyScalar(Math.cos(az*rad)).addScaledVector(east,Math.sin(az*rad));
  // The projected local vertical has zero length at the zenith. Use the
  // elevation tangent there too so the image never flips at 90 degrees.
  camera.up.copy(zenith).multiplyScalar(Math.cos(alt*rad)).addScaledVector(look,-Math.sin(alt*rad));
  look.multiplyScalar(Math.cos(alt*rad)).addScaledVector(zenith,Math.sin(alt*rad));
  camera.lookAt(frame.center.copy(camera.position).add(look));
}

export function observationRotation(frame, axes) {
  frame.meridian.fromArray(axes.greenwich).normalize();
  frame.pole.fromArray(axes.north).normalize();
  frame.west.crossVectors(frame.meridian, frame.pole).normalize();
  frame.meridian.crossVectors(frame.pole, frame.west);
  frame.basis.makeBasis(frame.meridian, frame.pole, frame.west);
  return frame.rotation.setFromRotationMatrix(frame.basis);
}

const surfaceUp = new Vector3(0, 1, 0);
export const surfaceFrame = () => ({
  meridian:new Vector3(),pole:new Vector3(),west:new Vector3(),basis:new Matrix4(),
  rotation:new Quaternion(),groundRotation:new Quaternion(),spin:new Quaternion(),
  zenith:new Vector3(),north:new Vector3(),east:new Vector3(),look:new Vector3(),center:new Vector3(),
  observerVelocity:new Vector3(),sun:new Vector3(),tmp:new Vector3(),data:new Map(),shifts:new Map(),delays:new Map()
});

// Delay the light from each planet by its flight time and include the
// first-order aberration of a moving observer. Cache the small difference,
// not the position, so continuous camera motion still follows the ephemeris.
function apparentOffsets(frame,body,time,vectors,relative,bodies) {
  const home=body.parent || body.id;
  if(frame.host!==body.id || Math.abs(time.tt-frame.lastTT)>1/1440) {
    frame.host=body.id;
    frame.lastTT=time.tt;
    frame.shifts.clear();
    frame.delays.clear();
    const velocity=frame.observerVelocity.set(0,0,0);
    if(planets.includes(home)) {
      const s=HelioState(Body[home],time);
      const v=RotateVector(eqToEcl,new Vector(s.vx,s.vy,s.vz,time));
      velocity.set(v.x,v.z,-v.y).divideScalar(c);
    }
    for(const id of planets) {
      if(id===home || !vectors[id])continue;
      const delay=relative[id].length()/c;
      frame.delays.set(id,delay);
      const back=time.AddDays(-delay);
      const v=RotateVector(eqToEcl,HelioVector(Body[id],back));
      const p=vectors[id];
      frame.shifts.set(id,new Vector3(v.x-p[0],v.z-p[2],p[1]-v.y));
    }
    // At an outer planet, the light we see left the satellite system hours
    // ago. Transport the moons with their primary at that same epoch.
    for(const target of bodies) {
      const {id,parent}=target;
      if(!parent || parent===home || target.catalog || !frame.delays.has(parent))continue;
      const then=time.AddDays(-frame.delays.get(parent));
      const xyz=satelliteFits[id]?satelliteOffset(id,then.tt):positionOf(target,then);
      const diff=xyz.map((v,i)=>v+vectors[parent][i]-vectors[id][i]);
      frame.shifts.set(id,new Vector3(diff[0],diff[2],-diff[1]).add(frame.shifts.get(parent)));
    }
  }
  for(const {id,parent} of bodies) {
    if(id===body.id || (parent || id)===home)continue;
    const p=relative[id], shift=frame.shifts.get(id)??frame.shifts.get(parent);
    if(shift)p.add(shift);
    const distance=p.length();
    if(distance>0)p.addScaledVector(frame.observerVelocity,distance).setLength(distance);
  }
}

// Fraction of a circular source hidden by a foreground disk.
function coverage(a,b,d) {
  if(d>=a+b)return 0;
  if(d<=Math.abs(a-b))return Math.min(1,b*b/(a*a));
  const x=(d*d+a*a-b*b)/(2*d), y=Math.sqrt(Math.max(0,a*a-x*x));
  return (a*a*Math.acos(clamp(x/a,-1,1))+b*b*Math.acos(clamp((d-x)/b,-1,1))-d*y)/(Math.PI*a*a);
}

export function updateSky(frame,camera,site,body,bodies,relative,vectors,time,show) {
  apparentOffsets(frame,body,time,vectors,relative,bodies);
  const {zenith,north,east,tmp,data}=frame;
  frame.aspect=camera.aspect;
  frame.air=site.clearSky ? 'Vacuum' : body.id;
  frame.site=site;
  // Reuse directions and photometry across camera control, point sprites,
  // horizon masking, names, and the observing menu.
  for(const value of data.values())value.active=false;
  for(const target of bodies) {
    const {id}=target;
    let item=data.get(id);
    if(!item){
      item={id,ray:new Vector3(),color:new Color(target.color)};
      data.set(id,item);
    }
    item.active=body.id!==id && show(target);
    if(!item.active)continue;
    const ray=item.ray.copy(relative[id]).sub(camera.position);
    const distance=item.distance=ray.length();
    ray.divideScalar(distance);
    item.alt=Math.asin(clamp(ray.dot(zenith),-1,1))/rad;
    item.az=wrap(Math.atan2(ray.dot(east),ray.dot(north))/rad,360);
    item.radius=Math.asin(clamp((radii[id]?.[0]??semiMajorKm[id]??target.radius)/au/distance,0,1));
    item.phase=1;
    item.mag=-26.74+5*Math.log10(distance);
    if(id!=='Sun') {
      const light=tmp.subVectors(relative[id],relative.Sun);
      const r=light.length(), cos=clamp(ray.dot(light)/r,-1,1);
      const phaseAngle=Math.acos(cos);
      item.phase=(1+cos)*.5;
      // Lambert phase law and geometric albedo. Magnitudes approximate
      // reflected sunlight, not instrument exposure or weather forecasts.
      const flux=(Math.sin(phaseAngle)+(Math.PI-phaseAngle)*cos)/Math.PI;
      item.mag=-26.74-2.5*Math.log10(Math.max(1e-18,(reflectance[id]??.14)*flux*
        (target.radius/au/(r*distance))**2));
    }
  }
  const solar=data.get('Sun');
  frame.sun.copy(solar.ray);
  frame.solarAlt=solar.alt;
  const air=dense(frame.air);
  frame.sunlight=1;
  for(const item of data.values()) {
    if(!item.active || item.id==='Sun' || item.distance>=solar.distance)continue;
    frame.sunlight*=1-coverage(solar.radius,item.radius,item.ray.angleTo(frame.sun));
  }
  // Clear, dark-site visibility. Daylight suppresses faint objects even
  // when the Sun is outside the field. Surface Venus and Titan are overcast.
  const twilight=air?smooth(solar.alt,-18,3):0;
  const day=frame.day=twilight*Math.pow(frame.sunlight,.36);
  const gain=Math.log2(60/site.fov);
  frame.starGain=opaque(frame.air)?0:1-smooth(day,.01,.79);
  for(const item of data.values()) {
    if(!item.active)continue;
    const alt=item.alt;
    const extinction=air ? .17/Math.max(.075,Math.sin(alt*rad)) : 0;
    const avoid=item.ray.angleTo(frame.sun);
    const glare=solar.alt>0?Math.exp(-avoid/(air ? .205:.052))*frame.sunlight:0;
    const limit=6.35-10.7*day+Math.min(7,gain*.74)-5*glare-extinction;
    item.hidden=alt+item.radius/rad<=0 || opaque(frame.air);
    item.transit=item.distance<solar.distance && avoid<item.radius+solar.radius;
    item.visibility=item.hidden?0:item.id==='Sun'||item.transit?1:smooth(limit-item.mag,-.55,.65);
    if(item.id!=='Sun' && item.visibility>0) {
      for(const other of data.values()){
        if(!other.active || other.distance>=item.distance || other.radius<=item.radius)continue;
        if(item.ray.dot(other.ray)>Math.cos(other.radius-item.radius)){
          item.visibility=0;
          break;
        }
      }
    }
  }
  const target=data.get(site.target);
  frame.tracked=target?.active?target:null;
  frame.az=frame.tracked?.az??site.az;
  frame.alt=Math.max(0,frame.tracked?.alt??site.alt);
  aim(camera,frame,frame.az,frame.alt);
  const separation=frame.look.angleTo(frame.sun);
  frame.filter=solar.hidden ? 0 : (1-smooth(site.fov,4,12))*
    (1-smooth(separation,solar.radius+.35*site.fov*rad,solar.radius+.8*site.fov*rad));
  // Even in vacuum, exposure for a sunlit foreground hides faint stars.
  const halfField=Math.atan(Math.tan(site.fov*rad/2)*Math.hypot(1,frame.aspect));
  const inField=solar.hidden ? 0 : 1-smooth(separation,halfField*.48,halfField);
  frame.starGain*=(1-frame.filter)*(1-.97*inField*frame.sunlight);
  return frame;
}


// UTC clocks contain leap seconds, unlike the TT argument used for body
// rotation and satellite fits. Retain UT for terrestrial sidereal time.
const leaps=['1972-07','1973-01','1974-01','1975-01','1976-01','1977-01','1978-01','1979-01',
  '1980-01','1981-07','1982-07','1983-07','1985-07','1988-01','1990-01','1991-01','1992-07',
  '1993-07','1994-07','1996-01','1997-07','1999-01','2006-01','2009-01','2012-07','2015-07','2017-01']
  .map(ym=>Date.parse(ym+'-01T00:00Z'));

export function skyTime(date) {
  const time=MakeTime(date);
  // Future leap seconds are not predictable. Beyond the published table,
  // use Astronomy Engine's estimate, smoothly joined at the forecast boundary.
  if(+date<Date.UTC(1972,0,1))return time;
  let delta=42.184;
  for(const epoch of leaps)if(+date>=epoch)delta++;
  const model=smooth(+date,Date.UTC(2027,0,1),Date.UTC(2030,0,1));
  return AstroTime.FromTerrestrialTime(MathUtils.lerp(time.ut+delta/86400,time.tt,model));
}

// Render unresolved objects as flux-limited points, never enlarged disks.
// Once the disk spans several pixels its existing textured mesh takes over.
function SkyPoints({frame,count}) {
  const ref=useRef();
  const buffers=useMemo(()=>({position:new Float32Array(count*3),color:new Float32Array(count*3),
    diameter:new Float32Array(count)}),[count]);
  useFrame(({camera,size,gl})=>{
    const geometry=ref.current.geometry;
    const dpr=gl.getPixelRatio();
    const projection=size.height*camera.projectionMatrix.elements[5];
    let n=0;
    for(const a of frame.data.values()){
      if(!a.active || !a.visibility || a.alt<0 || a.transit || a.id==='Sun' && frame.sunlight<.99)continue;
      const px=a.radius*projection;
      const width=clamp(2.55-.32*a.mag,1.24,6.4);
      const fade=1-smooth(px,.75,width);
      if(!fade)continue;
      a.ray.toArray(buffers.position,n*3);
      const intensity=fade*a.visibility*clamp(1.28-a.mag*.149,.22,2.4);
      buffers.color[n*3]=Math.sqrt(a.color.r)*intensity;
      buffers.color[n*3+1]=Math.sqrt(a.color.g)*intensity;
      buffers.color[n*3+2]=Math.sqrt(a.color.b)*intensity;
      buffers.diameter[n]=width*dpr;
      n++;
    }
    geometry.setDrawRange(0,n);
    if(n)for(const attr of Object.values(geometry.attributes))attr.needsUpdate=true;
  });
  return <points ref={ref} frustumCulled={false} renderOrder={90} raycast={()=>null}>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[buffers.position,3]}/>
      <bufferAttribute attach="attributes-color" args={[buffers.color,3]}/>
      <bufferAttribute attach="attributes-diameter" args={[buffers.diameter,1]}/>
    </bufferGeometry>
    <shaderMaterial transparent depthWrite={false} depthTest={false} vertexColors blending={AdditiveBlending}
      vertexShader={`
        varying vec3 light;
        attribute float diameter;
        void main(){
          light=color;
          gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
          gl_PointSize=diameter;
        }`}
      fragmentShader={`
        varying vec3 light;
        void main(){
          vec2 p=gl_PointCoord*2.-1.;
          float d=dot(p,p);
          gl_FragColor=vec4(light,exp(-3.8*d)*(1.-smoothstep(.72,1.,d)));
        }`}/>
  </points>;
}


// Representative clear-sky colours, not weather data. Day, dusk,
// illuminated haze, night, surface. Values are in display space.
const palettes={
  Earth:[[.082,.345,.695],[.165,.225,.415],[.765,.874,.976],[.007,.014,.037],[.26,.245,.183]],
  Mars:[[.545,.302,.20],[.305,.174,.15],[.964,.708,.505],[.012,.008,.014],[.645,.32,.178]],
  Venus:[[.78,.47,.157],[.47,.185,.04],[1,.773,.361],[.019,.009,.003],[.51,.267,.082]],
  Titan:[[.59,.32,.096],[.325,.15,.035],[.92,.58,.21],[.018,.009,.002],[.36,.196,.098]],
  Jupiter:[[.235,.267,.36],[.32,.189,.17],[.924,.764,.572],[.014,.011,.024],[.792,.601,.439]],
  Saturn:[[.223,.325,.504],[.337,.248,.172],[.933,.814,.59],[.012,.015,.03],[.866,.738,.514]],
  Uranus:[[.045,.255,.298],[.099,.24,.29],[.583,.854,.847],[.004,.018,.026],[.326,.678,.695]],
  Neptune:[[.036,.115,.265],[.082,.118,.254],[.422,.651,.882],[.004,.009,.025],[.173,.34,.637]],
};
const screenVertex=`
  varying vec3 direction;
  void main(){
    vec2 slope=(position.xy+projectionMatrix[2].xy)/vec2(projectionMatrix[0].x,projectionMatrix[1].y);
    direction=vec3(slope,-1.)*mat3(viewMatrix);
    gl_Position=vec4(position.xy,0.,1.);
  }`;
const atmosphere=`
  varying vec3 direction;
  uniform vec3 upDir, eastDir, northDir, sunDir, dayColor, dusk, haze, night, ground;
  uniform float solarFilter, air, solarAltitude, sunRadius, beam, overcast, gas, mars, earth;
  uniform vec2 locationUV;
  uniform sampler2D surfaceMap;
  uniform bool mapped;
  float hash(vec2 p){
    vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  float noise(vec2 p){
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  float relief(vec2 p){
    float a=noise(p);
    return .54*a+.27*noise(p*2.14+.56*a)+.134*noise(p*4.45)+.056*noise(p*10.7);
  }
  void main(){
    vec3 ray=normalize(direction);
    float alt=dot(upDir,ray);
    float cosSun=clamp(dot(ray,sunDir),-1.,1.);
    float separation=length(ray-sunDir);
    float daylight=smoothstep(-.105,.22,solarAltitude)*pow(beam,.36);
    float twilight=smoothstep(-.302,.015,solarAltitude)*pow(beam,.31);
    float sunset=twilight*(1.-smoothstep(-.016,.25,solarAltitude));
    float edge=exp(-max(0.,alt)*4.9);
    float facing=pow(max(0.,cosSun),4.);
    float band=exp(-abs(alt)*9.);
    float mist=pow(max(0.,1.-abs(alt)),33.);
    vec3 horizon=mix(night*2.3,haze,daylight);
    vec3 sky=mix(night,dusk,twilight);
    sky=mix(sky,dayColor,daylight);
    vec3 sunward=mix(vec3(1.,.464,.174),vec3(.49,.67,.90),mars);
    horizon=mix(horizon,sunward,sunset*(.26+.69*facing));
    sky=mix(sky,horizon,.74*edge+.21*mist);
    sky+=sunset*(.17+.59*facing)*vec3(.55,.22,.083)*band*(1.-mars);
    sky+=sunset*mars*pow(max(0.,cosSun),18.)*vec3(.16,.26,.43);
    // Forward scattering and near-horizon extinction vary with the Sun's
    // actual separation. The resolved photosphere is the real scene mesh.
    float shine=beam*smoothstep(-.088,.064,solarAltitude);
    float aureole=shine*(.21*facing+.23*exp(-separation*10.)+.49*exp(-separation/(5.*sunRadius+.008)));
    sky+=mix(vec3(1.,.884,.698),vec3(.68,.86,1.),mars*sunset)*aureole*(1.-overcast*.83);
    vec2 az=vec2(dot(ray,eastDir),dot(ray,northDir));
    vec2 place=vec2(locationUV.x*42.,locationUV.y*26.);
    if(overcast>.5){
      float veil=relief(place+az/(.3+max(0.,alt))*2.);
      sky=mix(sky,horizon,.39)*( .91+.15*veil );
    }
    float t=1.-air*clamp(.105+.51*daylight+.23*edge+.105*mist,0.,.97);
    t*=1.-overcast;
    t=mix(t,1.-.28*air, (1.-overcast)*(1.-smoothstep(.85,1.08,separation/sunRadius)));
    vec3 light=air*sky;
    // Exposure for a filtered view of the solar disc. Extinguish the
    // bright sky and keep foreground silhouettes during transits.
    t=mix(t,.95,solarFilter);
    light*=1.-.991*solarFilter;
    // The unfiltered Sun saturates the eye even over an airless surface.
    // Scale the glare to the apparent limb, without a fixed-size sprite.
    float direct=(1.-solarFilter)*(1.-overcast)*beam*smoothstep(-sunRadius,0.,solarAltitude);
    if(direct>0. && separation<25.*sunRadius) {
      float x=separation/sunRadius;
      float halo=.60*exp(-1.6*max(0.,x-1.))+.21*exp(-.21*x);
      float disc=1.-smoothstep(.9,1.02,x);
      vec3 tint=mix(vec3(1.,.985,.925),vec3(1.,.6,.29),air*sunset*(1.-mars));
      light+=tint*direct*(halo+.59*disc);
    }
    if(alt<.002){
      // Geometric horizon, with no invented mountains occulting targets.
      vec2 p=place+az/max(.002,-alt);
      float groundLight=clamp(.063+air*(.35*twilight+.24*daylight)+
        .85*sqrt(max(0.,solarAltitude))*beam,0.,1.);
      vec3 tile=mapped ? texture2D(surfaceMap,locationUV).rgb : vec3(.4);
      float water=earth*(mapped?smoothstep(.01,.078,tile.b-tile.r):0.);
      float clouds=relief(p*vec2(.53,1.73));
      float rock=relief(p*vec2(.8,1.07));
      float textureStrength=smoothstep(.0,.023,-alt);
      vec3 base=mix(ground,mix(ground,sqrt(tile),.59),earth);
      vec3 soil=base*(.66+.54*rock+.21*noise(p*27.));
      vec3 waves=vec3(.027,.123,.20)*(.79+clouds*.68)+haze*(.17*edge+.12*rock);
      waves+=shine*vec3(.99,.77,.51)*pow(max(0.,dot(reflect(-ray,upDir),sunDir)),72.)*clouds;
      soil=mix(soil,waves,water);
      soil=mix(soil,ground*(.48+.95*clouds)+vec3(.2,.16,.12)*smoothstep(.43,.8,clouds),gas);
      soil=mix(base*.8,soil,textureStrength)*groundLight;
      soil=mix(soil,horizon,air*exp(min(0.,alt)*(13.+23.*water)));
      float lower=1.-smoothstep(-.000025,.000025,alt);
      light=mix(light,soil,lower);
      t*=1.-lower;
    }
    gl_FragColor=vec4(light,1.-t);
  }`;

// Premultiplied scattering + transmitted scene. A full-screen ray mask
// remains at zero elevation even at high magnification and near the poles.
export function Horizon({frame,body,texture,color,count}) {
  const material=useRef();
  const uniforms=useMemo(()=>{
    const atm=palettes[body];
    const ground=atm?.[4] ?? new Color(color).getRGB({},SRGBColorSpace);
    const v=a=>({value:new Vector3(...a)});
    return {
      upDir:v([0,1,0]),eastDir:v([1,0,0]),northDir:v([0,0,1]),sunDir:v([1,0,0]),
      dayColor:v(atm?.[0]??[0,0,0]),dusk:v(atm?.[1]??[0,0,0]),haze:v(atm?.[2]??[0,0,0]),
      night:v(atm?.[3]??[0,0,0]),ground:v(atm?ground:[ground.r,ground.g,ground.b]),
      gas:{value:Number(giants.has(body))},earth:{value:Number(body==='Earth')},mars:{value:Number(body==='Mars')},
      solarFilter:{value:0},air:{value:0},solarAltitude:{value:0},sunRadius:{value:1},beam:{value:1},overcast:{value:0},
      locationUV:{value:new Vector2()},mapped:{value:!!texture},surfaceMap:{value:texture??null},
    };
  },[body,texture,color]);
  useFrame(()=>{
    if(!frame.site)return;
    const u=material.current.uniforms;
    u.upDir.value.copy(frame.zenith);
    u.eastDir.value.copy(frame.east);
    u.northDir.value.copy(frame.north);
    u.sunDir.value.copy(frame.sun);
    u.air.value=Number(dense(frame.air));
    u.overcast.value=Number(opaque(frame.air));
    u.solarAltitude.value=frame.sun.dot(frame.zenith);
    u.sunRadius.value=frame.data.get('Sun').radius;
    u.beam.value=frame.sunlight;
    u.solarFilter.value=frame.filter;
    u.locationUV.value.set(.5+frame.site.lon/360,.5+frame.site.lat/180);
  });
  return <>
    <SkyPoints frame={frame} count={count}/>
    <mesh renderOrder={10000} frustumCulled={false} raycast={()=>null}>
      <planeGeometry args={[2,2]}/>
      <shaderMaterial ref={material} uniforms={uniforms} vertexShader={screenVertex} fragmentShader={atmosphere}
        transparent depthTest={false} depthWrite={false} blending={CustomBlending} blendSrc={OneFactor} blendDst={OneMinusSrcAlphaFactor}/>
    </mesh>
  </>;
}


const diameter = a => a>=1 ? a.toFixed(2)+'°' : a>=1/60 ? (a*60).toFixed(1)+'′' : (a*3600).toFixed(1)+'″';
const elevation = a => (a>0?'+':'')+a.toFixed(1)+'°';
const aimNote = (a,f) => {
  if(a.hidden && a.alt+a.radius/rad<=0)return 'Below horizon';
  if(opaque(f.air))return 'Clouds block the sky';
  if(a.id==='Sun' && f.sunlight<.001)return 'Total eclipse';
  if(a.id==='Sun' && f.filter>.5)return 'Solar filter · false colour';
  if(a.transit)return 'In transit';
  if(a.visibility===0)return 'Faint or obscured';
  if(a.visibility<.75)return 'Faint';
  return 'In view';
};

function skyText(frame) {
  if(opaque(frame.air))return 'Overcast';
  if(frame.site.clearSky && dense(frame.host))return 'No atmosphere · preview';
  if(!dense(frame.air))return frame.solarAlt>=0?'Sun above horizon':'Sun below horizon';
  if(frame.solarAlt>0)return frame.sunlight<.995?'Solar eclipse':'Daylight';
  return frame.solarAlt>-18?'Twilight':'Night';
}

export function TelescopeHud({ site, body, surface, motion, change, location, locationOpen, exit }) {
  const [reading,setReading]=useState(null);
  useEffect(()=>{
    const store=motion.current;
    let rendered,previous=-Infinity,lastSite;
    store.readSky=(frame,now)=>{
      if(now-previous<180 && lastSite===frame.site)return;
      previous=now;
      lastSite=frame.site;
      const items=[];
      for(const a of frame.data.values()) {
        if(a.active)items.push({name:a.id,alt:a.alt,diameter:2*a.radius/rad,phase:a.phase,visible:a.visibility>0,status:aimNote(a,frame)});
      }
      const text=items.map(i=>i.name+elevation(i.alt)+i.status+diameter(i.diameter)+Math.round(i.phase*100)).join('|');
      const key=skyText(frame)+elevation(frame.solarAlt)+frame.az.toFixed(2)+frame.alt.toFixed(2)+text;
      if(rendered===key)return;
      rendered=key;
      setReading({az:frame.az,alt:frame.alt,solar:frame.solarAlt,title:skyText(frame),items});
    };
    return ()=>{delete store.readSky;};
  },[motion,body]);
  const az=site.target && reading?reading.az:site.az;
  const alt=site.target && reading?reading.alt:site.alt;
  const bearing=headings[Math.round(az/45)%8];
  const target=reading?.items.find(a=>a.name===site.target);
  const tickStep=site.fov>25?15:site.fov>4?2:site.fov>1 ? .5:site.fov>.1 ? .1:.01;
  const first=Math.floor(az/tickStep)-3;
  const entries=reading?.items??[];
  const focus=event=>{
    const id=event.target.value;
    const item=entries.find(a=>a.name===id);
    const aspect=motion.current.scopeFrame?.aspect??1;
    const fit=Math.max(2.95,1.84/Math.max(.2,aspect));
    change({target:id,az,alt,fov:item && item.alt>0 ? clamp(item.diameter*fit,.015,60):site.fov});
  };
  return <>
    <div className="fly-scope-sight">
      <div className="fly-scope-compass" aria-hidden="true" style={{top:'13%',textShadow:'0 1px 3px #07131e,0 0 8px #000'}}>
        {Array.from({length:8},(_,i)=>(first+i)*tickStep).map(tick=>{
          const degrees=+wrap(tick,360).toFixed(2);
          return <span key={tick} style={{left:(50+(tick-az)*100/(6*tickStep))+'%'}}>
            {degrees%45===0?headings[(degrees/45)%8]:degrees+'°'}
          </span>;
        })}
      </div>
      {site.reticle && <div className="fly-reticle" aria-hidden="true" />}
      <output className="fly-scope-bearing" aria-label="Azimuth and elevation"
        style={{top:'calc(13% + 29px)'}}>
        <span>Azimuth <strong>{az.toFixed(1)}° {bearing}</strong></span>
        <span>Elevation <strong>{alt.toFixed(1)}°</strong></span>
      </output>
    </div>
    <style>{`
      @media (max-width:650px) {
        #solar-flight-viewer .fly-scope-hud {
          display:grid; grid-template-columns: minmax(0,1fr) minmax(0,1fr);
          column-gap:10px; row-gap:6px; width:min(410px,calc(100% - 16px));
        }
        #solar-flight-viewer .fly-scope-hud select {min-width:0; width:100%}
        #solar-flight-viewer .fly-scope-hud .fly-scope-optics {grid-column:1/-1}
        #solar-flight-viewer .fly-scope-hud .fly-scope-optics select {flex:1}
        #solar-flight-viewer .fly-scope-hud button {justify-self:start}
        #solar-flight-viewer .fly-scope-location span {font-size:10px}
        #solar-flight-viewer .fly-scope-hud .scope-long {display:none}
      }
    `}</style>
    <section className="fly-scope-hud fly-controls" aria-label="Telescope controls"
      style={{background:'rgba(7,14,25,.93)',border:'1px solid #aac3dc4a',maxWidth:'min(920px,calc(100% - 24px))'}}>
      <div className="fly-scope-location">
        <strong>{body} <span>· {surface}</span></strong>
        <span>{surfaceCoordinate(site.lat,'N','S')} · {surfaceCoordinate(site.lon,'E','W')}</span>
        {reading && <span style={{color:'#ffcd9d'}}>{reading.title} · Sun {elevation(reading.solar)}</span>}
      </div>
      <div style={{display:'grid',gap:3}}>
        <select aria-label="Track sky object" value={site.target||''} onChange={focus} style={{maxWidth:204}}>
          <option value="">Find &amp; track</option>
          {['Visible now','Faint or obscured','Below horizon'].map((label,i)=><optgroup key={label} label={label}>
            {entries.filter(a=>(a.alt<0?2:a.visible?0:1)===i).map(a=>
              <option key={a.name} value={a.name}>{a.name} · {elevation(a.alt)}</option>)}
          </optgroup>)}
        </select>
        {target && <span style={{fontSize:11,color:'#c6dae9'}}>{target.status} · {diameter(target.diameter)}
          {target.name!=='Sun'?' · '+Math.round(100*target.phase)+'% lit':''}</span>}
      </div>
      <label className="fly-scope-optics">Optics <select aria-label="Quick field of view"
        value={optics.some(([, fov]) => fov === site.fov) ? site.fov : 'custom'}
        onChange={event => change({ fov: Number(event.target.value) })}>
        {optics.map(([name, fov]) => <option key={fov} value={fov}>{name} · {fov}°</option>)}
        <option value="custom" disabled>{site.fov.toFixed(3)}° FOV</option>
      </select></label>
      <button type="button" aria-expanded={locationOpen} onClick={location}>Change location</button>
      <button type="button" aria-label="Exit Telescope Mode" onClick={exit}>Exit<span className="scope-long"> Telescope Mode</span></button>
    </section>
  </>;
}


const sites = {
  Earth: [['Muzaffarpur',26.12,85.39], ['Bengaluru', 12.97, 77.59], ['Mauna Kea', 19.82, -155.47], ['Atacama', -24.63, -70.4]],
  Mercury: [['Caloris',30.5,162.7]],
  Venus: [['Venera 13',-7.55,-56.31]],
  Jupiter: [['North cloud belt',18,0],['Equator',0,90]],
  Saturn: [['Ring overlook',24,0],['Southern clouds',-32,90]],
  Uranus: [['Northern clouds',45,0],['Equator',0,0]],
  Neptune: [['Southern clouds',-26,0],['Equator',0,0]],
  Mars: [['Jezero Crater', 18.38, 77.58], ['Olympus Mons', 18.65, -133.8]],
  Moon: [['Tycho Crater', -43.31, -11.36], ['Shackleton South Pole', -89.9, 0]],
};

const mappedWorlds = new Set(['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune']);

function LocationMap({ body, site, change }) {
  const mapped = mappedWorlds.has(body) || body==='Moon';
  function pick(event) {
    if (!event.detail) return;
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    const fraction = (value, size) => MathUtils.clamp(value / size, 0, 1);
    const round = value => Math.round(value * 100) / 100;
    change({
      lat: round(90 - 180 * fraction(event.clientY - top, height)),
      lon: round(-180 + 360 * fraction(event.clientX - left, width)),
    });
  }
  function nudge(event) {
    const shift = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
    if (!shift) return;
    event.preventDefault();
    const step = event.shiftKey ? 10 : 1;
    change({
      lat: MathUtils.clamp(site.lat + step * shift[1], -90, 90),
      lon: MathUtils.clamp(site.lon + step * shift[0], -180, 180),
    });
  }
  return <div className="fly-surface-picker">
    <button type="button" className="fly-surface-map" aria-label={body + ' location map'}
      onClick={pick} onKeyDown={nudge}
      style={mapped ? {overflow:'hidden',background:'#081525'} : undefined}>
      {mapped && <img src={body==='Moon'?'./lunar-map.webp':'./assets/planet-textures/'+body.toLowerCase()+'.webp'}
        alt="" draggable={false} style={{position:'absolute',inset:0,width:'100%',height:'100%',objectFit:'fill',pointerEvents:'none'}}/>}
      <span className="fly-surface-marker" aria-hidden="true"
        style={{ left: `${(site.lon + 180) / 3.6}%`, top: `${(90 - site.lat) / 1.8}%` }} />
    </button>
    <p>{mapped ? 'Select a point on the map or enter coordinates.' : 'Select a point on the coordinate grid or enter coordinates.'}</p>
  </div>;
}

export function TelescopeControls({ body, bodies, site, onBody, change, apply, exit }) {
  const [geo,setGeo]=useState('');
  const [draft,setDraft]=useState(null);
  const request=useRef(0);
  useEffect(()=>{setGeo('');return ()=>{request.current++;};},[body]);
  function locate(){
    if(!navigator.geolocation)return setGeo('Location unavailable. Enter coordinates below.');
    const token=++request.current;
    setGeo('Locating…');
    navigator.geolocation.getCurrentPosition(({coords})=>{
      if(token!==request.current)return;
      change({lat:coords.latitude,lon:coords.longitude});
      setGeo('Using your location on this device.');
    },()=>{
      if(token===request.current)setGeo('Location unavailable. Choose a point or enter coordinates.');
    },{maximumAge:300000,timeout:8000});
  }
  function coordinate(label, key, min, max, step) {
    return <label className="fly-coord">{label}
      <input type="range" aria-label={label + ' slider'} min={min} max={max} step={step} value={site[key]}
        onChange={event => change({ [key]: Number(event.target.value) })} />
      <input type="number" aria-label={label} min={min} max={max} step={step} value={draft?.key===key?draft.text:Number(site[key].toFixed(2))}
        onBlur={()=>setDraft(null)}
        onKeyDown={event=>{if(event.key==='Enter')event.currentTarget.blur();}}
        onChange={event=>{
          const text=event.target.value;
          setDraft({key,text});
          if(text!=='')change({[key]:clamp(Number(text),min,max)});
        }} />
    </label>;
  }
  return <section aria-label="Telescope optics" className="fly-scope-settings">
    <label>Observing body <select value={body} onChange={event => onBody(event.target.value)}>
      {bodies.map(item => <option key={item.id} value={item.id}>{item.name ?? item.id}</option>)}
    </select></label>
    {body==='Earth' && <><button type="button" onClick={locate} disabled={geo==='Locating…'}>Use my location</button>
      {geo && <p role="status">{geo}</p>}</>}
    <LocationMap body={body} site={site} change={change} />
    {coordinate('Latitude', 'lat', -90, 90, 0.01)}
    {coordinate('Longitude', 'lon', -180, 180, 0.01)}
    {sites[body] && <div className="fly-tool-actions">{sites[body].map(([name, lat, lon]) =>
      <button type="button" key={name} onClick={() => change({ lat, lon })}>{name}</button>)}</div>}
    <p style={{fontSize:12,lineHeight:1.4,color:'#c4d4e5'}}>
      {giants.has(body)?'Modelled above the cloud deck. These planets have no solid observing surface. ':
        opaque(body)?'Thick clouds or haze obscure the sky here. ':
        !mappedWorlds.has(body) && body!=='Moon'?'Approximate surface orientation. ':''}
      East longitude is positive. Angles use the geometric horizon. Sky colours and visibility are estimates.
    </p>
    {dense(body) && <label><input type="checkbox" checked={site.clearSky}
      onChange={e=>change({clearSky:e.target.checked})}/> Ignore atmosphere (preview)</label>}
    <label><input type="checkbox" checked={site.guides} onChange={e=>change({guides:e.target.checked})}/> Show map overlays</label>
    <label>Field of view <select value={optics.some(([, value]) => value === site.fov) ? site.fov : "custom"} onChange={event => change({ fov: Number(event.target.value) })}>
      {optics.map(([name, value]) => <option key={value} value={value}>{name} ({value}°)</option>)}
      <option value="custom" disabled>{site.fov.toFixed(3)}° FOV</option>
    </select></label>
    {site.target && <p>Tracking {site.target}. Drag the sky or set a manual bearing to release.</p>}
    {coordinate('Azimuth', 'az', 0, 360, 0.01)}
    {coordinate('Altitude', 'alt', 0, 90, 0.01)}
    <label><input type="checkbox" checked={site.reticle} onChange={event => change({ reticle: event.target.checked })} /> Eyepiece reticle</label>
    {apply && <button type="button" onClick={apply}>View sky from here</button>}
    <button type="button" onClick={exit}>Exit Telescope Mode</button>
  </section>;
}
