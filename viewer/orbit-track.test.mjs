import test from 'node:test';
import assert from 'node:assert/strict';
import { AdditiveBlending, Line, LineBasicMaterial, NormalBlending, Vector3 } from 'three';
import { bodies, ephemerisAt, heliocentricPosition, orbitSamples } from './ephemeris.mjs';
import { alignOrbitTrack, historyGeometry, orbitTrackGeometry, syncTrail, craftTrailOpacity, orbitContextOpacity } from './orbit-track.mjs';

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

test('a spacecraft wake fades out at inspection range and stays hidden for either measurement endpoint', () => {
  for (const [name, radius] of [['Voyager 1', 4e-11], ['Parker Solar Probe', 2e-11], ['sat-25544', 3.6e-10]]) {
    const fade = r => craftTrailOpacity(name, r * radius, radius, []);
    assert.equal(fade(3.7), 0);
    assert.equal(fade(30), 0);
    assert(fade(100) > 0 && fade(100) < fade(150));
    assert.equal(fade(1000), 1);
    for (const pair of [[name,'Earth'], ['Sun',name]]) {
      assert.equal(craftTrailOpacity(name, 1, radius, pair), 0);
    }
    assert.equal(craftTrailOpacity(name, 1, radius, ['Earth','Sun']), 1);
  }
});

test('spacecraft use one soft additive wake while planet strokes keep their normal blending', () => {
  const geometry = historyGeometry(100, true, jd => new Vector3(jd,0,0));
  const line = new Line(geometry, new LineBasicMaterial());
  alignOrbitTrack(line, new Vector3(), scenePosition, times[0]);
  syncTrail(line, 2);
  assert.equal(line.children[0].material.blending, NormalBlending);
  syncTrail(line, 9, 0);
  syncTrail(line, 9, .5);
  assert.equal(line.children.length, 1);
  assert.equal(line.children[0].material.blending, AdditiveBlending);
  assert.equal(line.children[0].material.depthWrite, false);
  assert.equal(line.material.visible, false);
  geometry.dispose();
  assert.equal(line.children.length, 0);
  line.material.dispose();
});

test('unrelated trajectories do not cross a probe close-up or compete with its measurement', () => {
  assert.equal(orbitContextOpacity(3.7, true, false), 0);
  assert.equal(orbitContextOpacity(3.7, false, false), .65);
  assert.equal(orbitContextOpacity(100, true, false), 1);
  assert(orbitContextOpacity(100, false, true) < .5);
});
