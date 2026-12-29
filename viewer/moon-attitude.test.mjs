import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { Libration } from 'astronomy-engine';
import { bodies, ephemerisAt, julianDate } from './ephemeris.mjs';
import { moonAttitude } from './moon-attitude.mjs';

test('physical moon frames follow the parent without changing the ephemeris', () => {
  const rotate = moonAttitude();
  const moons = bodies.filter(body => body.parent);
  const q = new Quaternion();
  const previousTriton = new Vector3();
  for (let day = 1; day <= 365; day++) {
    const date = new Date(Date.UTC(2026, 0, day, 4, 32, 19, 455));
    const {offsets} = ephemerisAt(julianDate(date));
    for (const body of moons) {
      const offset = Object.freeze(offsets[body.id]);
      rotate(q, body, date, offset);
      assert.ok(Math.abs(q.length() - 1) < 1e-9, body.id);
      const meridian = new Vector3(1, 0, 0).applyQuaternion(q);
      const [x,y,z] = offset;
      const parent = new Vector3(-x, -z, y).normalize();
      if (body.id === 'Moon') {
        // Compare the mesh as seen from Earth to the independent Meeus
        // libration calculation, including the signs of both coordinates.
        parent.applyQuaternion(q.invert());
        const ref = Libration(date);
        assert.ok(Math.abs(Math.asin(parent.y)*180/Math.PI - ref.elat) < .05);
        assert.ok(Math.abs(Math.atan2(-parent.z,parent.x)*180/Math.PI - ref.elon) < .05);
      } else {
        assert.ok(parent.angleTo(meridian) < 4*Math.PI/180, body.id);
      }
      if (body.id === 'Triton') {
        if (day > 1) assert.ok(previousTriton.cross(meridian).y < 0);
        previousTriton.copy(meridian);
      }
    }
  }
});

test('irregular moons are not assigned a synchronous lock', () => {
  const rotate = moonAttitude();
  const date = new Date('2026-01-01T00:00:00Z');
  for (const id of ['Hyperion','Nereid']) {
    const body = {id, catalog:true};
    const a = rotate(new Quaternion(), body, date, [1,0,0], [0,1,0]);
    const b = rotate(new Quaternion(), body, date, [0,1,0], [-1,0,0]);
    assert.ok(a.angleTo(b) < 1e-6);
  }
});
