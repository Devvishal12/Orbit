import test from 'node:test';
import assert from 'node:assert/strict';
import { Line, LineBasicMaterial, Vector3 } from 'three';
import { bodies, ephemerisAt, heliocentricPosition, orbitSamples } from './ephemeris.mjs';
import { alignOrbitTrack, historyGeometry, orbitTrackGeometry, syncTrail } from './orbit-track.mjs';

const toScene = ([x,y,z]) => new Vector3(x,z,-y);
const times = [2461403.5, 2461403.50001, 2461403, 2460403.5, 2461404.5, 2463203.5, 2461403.5];
const scenePosition = new Vector3(.4, .02, -.03);

test('planet and moon trails follow past epochs through scrubs, reversal and pause', () => {
  const states = times.map(jd => ephemerisAt(jd).offsets);
  for (const body of bodies.filter(b => b.period && (b.parent || b.layer === 'Planets'))) {
    const local = jd => toScene(heliocentricPosition(body, jd));
    let calls = 0;
    const geometry = historyGeometry(body.period, !body.parent, jd => {
      calls++;
      return local(jd);
    });
    const line = new Line(geometry, new LineBasicMaterial({color:body.color}));
    const {step} = geometry.userData.orbit;
    const {position, color} = geometry.attributes;
    for (const [index, jd] of times.entries()) {
      const current = toScene(states[index][body.id]);
      alignOrbitTrack(line,current,scenePosition,jd);
      syncTrail(line,2);
      assert(line.position.equals(scenePosition));
      assert.equal(position.count,geometry.drawRange.count);
      assert.equal(new Vector3().fromBufferAttribute(position,0).length(),0);
      assert.equal(line.children.length,1);
      assert(line.children[0].geometry.attributes.tangent.array.every(Number.isFinite));
      const first = Math.ceil(jd/step - 1e-8) - 1;
      for (let i=1; i<position.count; i++) {
        const epoch = (first - i + 1)*step;
        assert(epoch < jd);
        const point = new Vector3().fromBufferAttribute(position,i).add(current);
        assert(point.distanceTo(local(epoch)) < Math.max(1e-13,current.length()*2e-7), body.id);
        assert(color.getW(i) < color.getW(i-1));
      }
      assert.equal(color.getW(position.count-1),0);
      const before = calls;
      alignOrbitTrack(line,current,scenePosition,jd);
      assert.equal(calls,before);
    }
    geometry.dispose();
    assert.equal(line.children.length,0);
    line.material.dispose();
  }
});

test('dwarf planets, asteroids and comets keep every orbit sample', () => {
  const date = new Date('2025-01-01T00:00:00Z');
  for (const body of bodies.filter(b => b.period && !b.parent && b.layer !== 'Planets')) {
    const samples = orbitSamples(body,date).map(toScene);
    const geometry = orbitTrackGeometry(samples);
    const line = new Line(geometry,new LineBasicMaterial());
    alignOrbitTrack(line,toScene(heliocentricPosition(body,times[0])),scenePosition);
    assert.equal(geometry.drawRange.count,samples.length+1);
    assert(geometry.attributes.position.array.every(Number.isFinite));
    assert.equal(geometry.userData.orbit.tail,false);
    geometry.dispose();
    line.material.dispose();
  }
});
