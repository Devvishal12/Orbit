import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Vector3 } from 'three';

export function orbitTrackGeometry(samples, tail = false) {
  const geometry = new BufferGeometry();
  // Open trails begin at the current body and fade over the preceding sixth of a turn.
  const count = (tail ? Math.ceil(samples.length / 6) : samples.length) + 1;
  if (tail && count > 1) {
    const colors = new Float32Array(count * 4).fill(1);
    for (let i = 0; i < count; i++) colors[4 * i + 3] = 1 - i / (count - 1);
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
export function alignOrbitTrack(line, localPosition, scenePosition) {
  line.position.copy(scenePosition);
  const { geometry } = line;
  const { samples, tail, previous } = geometry.userData.orbit;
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
