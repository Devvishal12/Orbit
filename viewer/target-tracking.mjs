import { MathUtils, Quaternion, Vector3 } from 'three';

export const flightDuration = 0.9;

export function startTargetFlight(from, to, view = null) {
  const startDirection = from.clone().normalize();
  const endDirection = to.clone().normalize();
  if (startDirection.lengthSq() === 0) startDirection.copy(endDirection);
  // World changes span orders of magnitude. Allow more time for a long
  // dolly and pan toward the new subject before the final approach.
  const decades = Math.abs(Math.log10((from.length() || to.length()) / to.length()));
  const duration = view ? MathUtils.clamp(1.28 + .275 * decades +
    .21 * startDirection.angleTo(endDirection), 1.35, 4.4) : flightDuration;
  return {
    elapsed: 0, duration, view: view?.clone(),
    startDirection,
    rotation: new Quaternion().setFromUnitVectors(startDirection, endDirection),
    turn: new Quaternion(),
    startDistance: from.length() || to.length(),
    endDistance: to.length(),
  };
}

export function flyToTarget(flight, position, delta) {
  flight.elapsed = Math.min(flight.duration, flight.elapsed + delta);
  const t = flight.elapsed / flight.duration;
  const progress = MathUtils.smootherstep(t, 0, 1);
  // A small trailing arc keeps the horizon moving gently through arrival.
  const angle = flight.view ? MathUtils.smootherstep(t, .06, 1) : progress;
  flight.turn.identity().slerp(flight.rotation, angle);
  const distance = Math.exp(MathUtils.lerp(Math.log(flight.startDistance), Math.log(flight.endDistance), progress));
  position.copy(flight.startDirection).applyQuaternion(flight.turn).multiplyScalar(distance);
  if (flight.view) {
    const bend = Math.sin(Math.PI * progress);
    position.applyAxisAngle(up, .15 * bend * bend);
  }
  return flight.elapsed < flight.duration;
}

const up = new Vector3(0, 1, 0);

export function createTrackingFrame() {
  return {
    id: null, time: NaN, revision: 0, sampleIn: 0, heading: NaN,
    pendingTurn: 0, drift: 0, sky: new Quaternion(),
    tangent: new Vector3(), skyTurn: new Quaternion(),
  };
}

export function trackTarget(frame, { id, time, revision, delta, camera, flight, sample, reducedMotion, idle = true }) {
  const dt = Math.min(delta, 0.05);
  const reset = id !== frame.id || revision !== frame.revision;
  const elapsed = time - frame.time;
  frame.id = id;
  frame.time = time;
  frame.revision = revision;
  if (reset || !id || flight || reducedMotion || !idle) {
    frame.sampleIn = 0;
    frame.heading = NaN;
    frame.tangent.set(0, 0, 0);
    frame.pendingTurn = 0;
    frame.drift = 0;
    return;
  }

  frame.sampleIn -= dt;
  if (elapsed && frame.sampleIn <= 0) {
    frame.sampleIn = 1 / 12;
    const tangent = sample();
    if (tangent && frame.tangent.set(tangent[0], tangent[2], -tangent[1]).lengthSq() > 1e-24) {
      frame.tangent.normalize();
      const heading = Math.atan2(frame.tangent.x, frame.tangent.z);
      if (Number.isFinite(frame.heading)) {
        const change = heading - frame.heading;
        frame.pendingTurn = MathUtils.clamp(frame.pendingTurn + Math.atan2(Math.sin(change), Math.cos(change)), -0.1, 0.1);
      }
      frame.heading = heading;
    }
  }
  const orbitalTurn = MathUtils.clamp(frame.pendingTurn * MathUtils.damp(0, 1, 9, dt), -0.045 * dt, 0.045 * dt);
  frame.pendingTurn -= orbitalTurn;
  const rate = delta > 0 ? Math.abs(elapsed / (delta * 1000)) : 0;
  const boost = MathUtils.smoothstep(Math.log2(Math.max(1, rate)), 0, 16);
  const drift = 0.012 + 0.012 * boost;
  frame.drift = MathUtils.damp(frame.drift, drift, 3, dt);
  // A positive turn makes distant objects move right. Both the sky and orbit
  // paths share this view rotation while the centered target cannot translate.
  camera.position.applyAxisAngle(up, Math.min(0.04 * dt, frame.drift * dt + Math.abs(orbitalTurn) * 0.2));
  if (boost) frame.sky.premultiply(frame.skyTurn.setFromAxisAngle(up, -0.004 * boost * dt)).normalize();
}
