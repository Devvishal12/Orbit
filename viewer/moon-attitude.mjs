import { Vector3, Matrix4, Euler } from 'three';
import { observerAxes, orbitalTangent, j2000, julianDate } from './ephemeris.mjs';

// Additional regular satellites with known/expected 1:1 spin. Do not infer a
// lock from a catalogue orbital period alone (notably Hyperion and Nereid).
const regular = new Set([
  'Phobos','Deimos','Io','Europa','Ganymede','Callisto','Amalthea','Thebe',
  'Mimas','Enceladus','Tethys','Dione','Rhea','Titan','Iapetus','Janus','Epimetheus',
  'Miranda','Ariel','Umbriel','Titania','Oberon','Triton','Proteus','Charon',
]);
export function rotationNote(id) {
  if (id==='Moon') return 'The IAU pole and prime meridian turn with simulation time. From Earth, the changing angle and orbital speed reveal a little beyond each limb.';
  if (id==='Hyperion') return 'Hyperion tumbles chaotically. The rotation shown is illustrative and cannot predict its orientation.';
  if (regular.has(id)) return 'The same hemisphere generally faces the parent. Small changes in viewing longitude are estimated from orbital motion.' +
    (id==='Triton' ? ' Triton follows its retrograde orbit around Neptune.' : '');
  return 'No reliable spin model here. This object keeps a fixed reference orientation.';
}

// Shared by the mesh and the telescope. Only physical parent-relative offsets
// and velocities enter this frame, never display spacing or inspection spin.
export function moonAttitude() {
  const r=new Vector3(), v=new Vector3(), pole=new Vector3(), west=new Vector3();
  const basis=new Matrix4(), tumble=new Euler();
  return (out, body, date, offset, velocity) => {
    if (body.id==='Moon') {
      // Astronomy Engine implements the IAU periodic terms for the Moon
      // (compare NAIF pck00011, BODY301). Optical libration follows naturally
      // from viewing this independent frame along the GeoMoonState vector.
      const axes=observerAxes('Moon',date);
      r.fromArray(axes.greenwich);
      pole.fromArray(axes.north);
    } else if (body.id==='Hyperion') {
      const t=julianDate(date)-j2000;
      return out.setFromEuler(tumble.set(.69*Math.sin(t*.29),t*.48,1.4*Math.sin(t*.17)));
    } else {
      if (!regular.has(body.id) || !offset) return out.identity();
      const tangent=body.catalog ? velocity : orbitalTangent(body,julianDate(date),body.period/2048);
      if (!tangent) return out.identity();
      r.set(offset[0],offset[2],-offset[1]).normalize();
      v.set(tangent[0],tangent[2],-tangent[1]).normalize();
      pole.crossVectors(r,v);
      const h=pole.length();
      if (h<1e-8) return out.identity();
      pole.divideScalar(h);
      // Mean spin, not instantaneous true anomaly. To first order in small
      // eccentricity, M - nu = -2 e sin(nu) = -2 v_radial / v_transverse.
      const correction=-2*r.dot(v)/h;
      r.negate().applyAxisAngle(pole,correction);
      // Use IAU north rather than angular momentum for retrograde systems.
      // The meridian still advances in the actual direction of the orbit.
      if (pole.y<0) pole.negate();
    }
    west.crossVectors(r,pole).normalize();
    r.crossVectors(pole,west);
    return out.setFromRotationMatrix(basis.makeBasis(r,pole,west));
  };
}
