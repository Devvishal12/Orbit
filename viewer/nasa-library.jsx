import React, { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadArchiveModel } from './closeup-model.jsx';

let catalogRequest;
function disposeModel(model) {
  model?.traverse(node => {
    if (!node.isMesh) return;
    node.geometry?.dispose();
    for (const material of [node.material].flat()) {
      for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
      material.dispose();
    }
  });
}
function catalog() {
  catalogRequest ??= fetch('./assets/nasa-library/catalog.json').then(response => {
    if (!response.ok) throw new Error('Missing NASA catalog');
    return response.json();
  }).catch(error => { catalogRequest = null; throw error; });
  return catalogRequest;
}

function ModelScene({ object }) {
  const { camera, gl } = useThree();
  const controls = useRef(null);
  useEffect(() => {
    const orbit = new OrbitControls(camera, gl.domElement);
    orbit.enableDamping = true;
    orbit.minDistance = 1.35;
    orbit.maxDistance = 9;
    controls.current = orbit;
    return () => { controls.current = null; orbit.dispose(); };
  }, [camera, gl]);
  useFrame(() => controls.current?.update());
  return <>
    <color attach="background" args={['#03060d']} />
    <hemisphereLight intensity={1.8} color="#f3f7ff" groundColor="#434966" />
    <directionalLight intensity={2.6} color="#fff5e5" position={[4, 5, 6]} />
    <primitive object={object} />
  </>;
}

export function NasaModelLibrary({ initialName, close }) {
  const dialog = useRef(null);
  const [entries, setEntries] = useState(null);
  const [query, setQuery] = useState(() => {
    if (!initialName) return '';
    if (/^Voyager [12]$/.test(initialName)) return 'Voyager';
    if (initialName === 'ISS') return 'International Space Station';
    return initialName;
  });
  const [kind, setKind] = useState('');
  const [key, setKey] = useState('');
  const [catalogError, setCatalogError] = useState(false);
  const [model, setModel] = useState(null);
  const [modelError, setModelError] = useState(false);

  useEffect(() => {
    dialog.current.showModal();
    let active = true;
    catalog().then(items => { if (active) setEntries(items); },
      () => { if (active) setCatalogError(true); });
    return () => { active = false; };
  }, []);

  const needle = query.trim().toLowerCase();
  const filtered = entries?.filter(item => (!kind || item.category === kind)
    && (!needle || item.name.toLowerCase().includes(needle))) ?? [];
  const selected = filtered.find(item => item.url === key)
    ?? filtered.find(item=>item.name.toLowerCase()===needle) ?? filtered[0];
  useEffect(() => {
    setModel(null);
    setModelError(false);
    if (!selected) return;
    let active = true;
    let resource;
    loadArchiveModel(selected.url).then(object => {
      if (!active) { disposeModel(object); return; }
      resource = object;
      setModel(object ? { url: selected.url, object } : null);
      if (!object) setModelError(true);
    });
    return () => { active = false; disposeModel(resource); };
  }, [selected?.url]);

  return <dialog className="flight-library" ref={dialog} onClose={close} aria-labelledby="nasa-library-heading"
    style={{ width: 'min(850px, 94vw)', maxHeight: '94vh', color: '#eef5ff',
      background: '#0c1016', border: '1px solid #333d49', borderRadius: 12, padding: 18 }}>
    <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
      <h2 id="nasa-library-heading" style={{ margin: 0 }}>3D Model Library</h2>
      <button type="button" onClick={() => dialog.current.close()}>Close library</button>
    </header>
    <p>Drag to rotate · Scroll to zoom · Right-drag to pan</p>
    {catalogError && <p role="status">The model catalog could not load. <a href="https://github.com/nasa/NASA-3D-Resources">Open NASA 3D Resources</a>.</p>}
    {!entries && !catalogError && <p role="status">Loading model catalog…</p>}
    {entries && <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
        <label>Search <input type="search" value={query} onChange={event => {setKey('');setQuery(event.target.value)}} /></label>
        <label>Category <select value={kind} onChange={event => {setKey('');setKind(event.target.value)}}>
          <option value="">All categories</option>
          {[...new Set(entries.map(item => item.category))].sort().map(category => <option key={category}>{category}</option>)}
        </select></label>
      </div>
      <p style={{ fontVariantNumeric: 'tabular-nums' }}>{filtered.length} of {entries.length} models</p>
      {selected ? <>
        <label>Model <select value={selected.url} onChange={event => setKey(event.target.value)}>
          {filtered.map(item => <option value={item.url} key={item.url}>{item.name} · {item.category}</option>)}
        </select></label>
        <div style={{ height: 'clamp(210px, 46vh, 500px)', marginTop: 10, background: '#03060d', borderRadius: 8 }}>
          {model?.url === selected.url ? <Canvas dpr={[1,1.4]} camera={{ position: [2, 1.45, 2.5], fov: 45 }}>
            <ModelScene object={model.object} />
          </Canvas> : <p role="status" style={{ padding: 12 }}>{modelError ? 'This model could not render here. Choose another model or check the source.' : 'Loading ' + selected.name + '…'}</p>}
        </div>
        <p>{selected.illustration ? 'ORBIT illustration · approximate geometry, not a measured model.' : <a href={selected.source} target="_blank" rel="noreferrer">{selected.credit ?? 'NASA model archive'}</a>}</p>
      </> : <p>No models match this filter. <button type="button" onClick={() => { setKind(''); setQuery(''); }}>Show all models</button></p>}
    </>}
  </dialog>;
}
