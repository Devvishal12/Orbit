import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { projectMeasurement } from './measurement-overlay.mjs';

const view = { width: 1000, height: 500 };
const probe = new Vector3();
function observer(distance) {
  const camera = new PerspectiveCamera(90, 2, distance / 160, 1000);
  camera.position.z = distance;
  camera.updateMatrixWorld();
  return camera;
}

test('measuring from a spacecraft keeps both ticks a few pixels wide at any zoom', () => {
  const earth = new Vector3(100, 0, -100);
  for (const zoom of [1, 1e-6, 1e-10, 1e-12]) {
    const camera = observer(zoom);
    camera.setViewOffset(1000, 500, -100, 20, 1000, 500);
    const result = projectMeasurement(probe, earth, camera, view);
    assert.equal(result.x1, 600);
    assert.equal(result.y1, 230);
    assert(Math.abs(result.x2 - 850) < 3);
    assert.equal(result.y2, 230);
    assert(result.start && result.end);
    assert.equal(Math.abs(result.tickX), 0);
    assert(Math.abs(result.tickY) >= 3 && Math.abs(result.tickY) <= 6);
  }
});

test('offscreen and behind-camera targets clip at the frame without a false end tick, even on Swap', () => {
  const camera = observer(1e-11);
  for (const far of [new Vector3(170, 0, -1), new Vector3(170, 0, 5)]) {
    const forward = projectMeasurement(probe, far, camera, view);
    const reverse = projectMeasurement(far, probe, camera, view);
    assert.equal(forward.x1, 500);
    assert.equal(forward.x2, 1000);
    assert.equal(forward.y2, 250);
    assert(forward.start && !forward.end);
    assert.equal(reverse.x1, forward.x2);
    assert.equal(reverse.x2, forward.x1);
    assert(!reverse.start && reverse.end);
  }
});

test('invalid, behind-camera and coincident projections leave no connector', () => {
  const camera = observer(1e-10);
  const behind = new Vector3(0, 0, 1);
  for (const [a, b] of [[probe, probe], [probe, new Vector3(0,0,-1)], [behind,new Vector3(1,0,1)],
    [probe, undefined], [probe,new Vector3(NaN,0,1)], [new Vector3(1,0,0),new Vector3(10,0,-1)]]) {
    assert.equal(projectMeasurement(a,b,camera,view), null);
  }
});
