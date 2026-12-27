import { mkdir, writeFile } from 'node:fs/promises';

const science = 'https://science.nasa.gov';
const repository = 'https://github.com/nasa/NASA-3D-Resources';
const categories = {
  Star: 'Sun',
  Planet: 'Mercury|Venus|Earth|Mars|Jupiter|Saturn|Uranus|Neptune',
  'Dwarf planet': 'Ceres|Pluto|Eris|Haumea|Makemake',
  Moon: 'Moon|Phobos|Deimos|Io|Europa|Ganymede|Callisto|Amalthea|Mimas|Enceladus|Tethys|Dione|Rhea|Titan|Hyperion|Iapetus|Phoebe|Ariel|Umbriel|Titania|Oberon|Miranda|Triton|Charon|Dysnomia',
  Asteroid: 'Bennu|Vesta|Eros|Ryugu|Apophis|Pallas|Psyche|Didymos|Dimorphos|Itokawa|Ida|Gaspra|Mathilde|Lutetia|Steins',
  Comet: 'Halley|67P|Tempel 1|Hartley 2|Wild 2|Borrelly|Churyumov-Gerasimenko',
  Spacecraft: 'Voyager|Voyager 1|Voyager 2|Pioneer 10|Pioneer 11|Hubble Space Telescope|James Webb Space Telescope|Europa Clipper|New Horizons|Curiosity|InSight|Perseverance|Ingenuity|Juno|Galileo|Cassini|Dawn|Lucy|Psyche|OSIRIS-REx|OSIRIS-APEX|Parker Solar Probe|Solar Orbiter|DART|MAVEN|Lunar Reconnaissance Orbiter|Mars Reconnaissance Orbiter|Mars Odyssey|International Space Station|Viking|Surveyor|Landsat 8|Landsat 9|Deep Impact|Stardust|Rosetta|Hayabusa2|BepiColombo|Mariner 10|Magellan|MESSENGER',
};
const aliases = {
  Mars: ['planet-mars'], Earth: ['earth-with-clouds', 'earth-without-clouds'],
  Moon: ['earths-moon'], Phobos: ['phobos-mars-moon'], Deimos: ['deimos-mars-moon'], '67P': ['comet-67p', 'comet-67p-churyumov-gerasimenko'],
  Halley: ['comet-halley', 'halleys-comet'], 'Tempel 1': ['comet-tempel-1'],
  'Hartley 2': ['comet-hartley-2'], 'Wild 2': ['comet-wild-2'],
  Perseverance: ['perseverance-rover', 'mars-2020-perseverance-rover'],
  Ingenuity: ['mars-helicopter', 'ingenuity-mars-helicopter'],
};
const slug = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '');
const entries = Object.entries(categories).flatMap(([category, names]) =>
  names.split('|').map(name => ({ category, name })));
const output = new URL('../ORBIT/assets/nasa-library/', import.meta.url);
await mkdir(output, { recursive: true });

async function fetchOK(url, init = {}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(url, { ...init, signal: AbortSignal.timeout(10000) });
      if (response.ok) return response;
      if (response.status < 500) return null;
    } catch { /* Retry transient archive failures once. */ }
  }
  return null;
}

async function parallel(items, visit) {
  const pending = items.entries();
  const results = [];
  await Promise.all(Array.from({ length: 16 }, async () => {
    for (const [index, item] of pending) results[index] = await visit(item);
  }));
  return results.flat();
}

async function scienceEntry(entry) {
  const found = [];
  for (const candidate of [slug(entry.name), ...(aliases[entry.name] ?? [])]) {
    const source = science + '/resource/' + candidate + '-3d-model/';
    const response = await fetchOK(source);
    if (!response) continue;
    const html = await response.text();
    const urls = [...new Set((html.match(/https?:[^"'<>\s]+\.glb/gi) ?? [])
      .filter(url => new URL(url).hostname === 'assets.science.nasa.gov'))];
    for (const url of urls.slice(0, 1)) found.push({ ...entry, source, url });
    if (found.length && entry.name !== 'Earth') break;
  }
  return found;
}

async function githubEntries() {
  const response = await fetchOK('https://api.github.com/repos/nasa/NASA-3D-Resources/git/trees/master?recursive=1');
  if (!response) return [];
  const archive = await response.json();
  const elsewhere = /\b(space telescope|orbiter|satellite|spacecraft|space station|voyager|pioneer|rover|probe|mars|cassini|juno|landsat|apollo|hubble|webb|dawn|galileo|osiris|insight|maven|perseverance|curiosity|viking|mariner|transit|explorer|survey(or)?|tiros|skylab|soyuz|gpm|goes|noaa|aqua|terra|lunar|mercury|artemis|osiris|ingenuity|huygens)\b/i;
  const unrelated = /satellite kit|control room|bear|logo|patch|t-shirt|crater|terrain|valley|helmet|suit|medallion|carrier|deck|facility|stand|sample|antenna\)|without /i;
  return (archive.tree ?? []).filter(file => file.type === 'blob' && /^3D Models\/[^/]+\/[^/]+\.glb$/i.test(file.path))
    .flatMap(file => {
      const [, folder, filename] = file.path.split('/');
      const name = filename.slice(0, -4);
      if (unrelated.test(name)) return [];
      const body = entries.find(entry => entry.category !== 'Spacecraft' && (
        name.toLowerCase() === entry.name.toLowerCase() || name.toLowerCase().startsWith('asteroid ' + entry.name.toLowerCase())));
      if (!body && !elsewhere.test(folder)) return [];
      const path = file.path.split('/').map(encodeURIComponent).join('/');
      return [{ name, category: body?.category ?? 'Spacecraft', source: repository + '/tree/master/3D%20Models/' + encodeURIComponent(folder),
        url: 'https://raw.githubusercontent.com/nasa/NASA-3D-Resources/master/' + path }];
    });
}

async function rosettaShape() {
  const source = 'https://pds.nasa.gov/ds-view/pds/viewDataset.jsp?dsid=RO-C-MULTI-5-67P-SHAPE-V2.0';
  const file = 'cshp_dv_130_01_lores_obj.obj';
  const paths = [
    'https://pdssbn.astro.umd.edu/holdings/ro-c-multi-5-67p-shape-v2.0/data/triplate/spc_esa/mtp019/' + file,
    'https://sbnarchive.psi.edu/pds3/rosetta/ro-c-multi-5-67p-shape-v2.0/data/triplate/spc_esa/mtp019/' + file,
    'https://archives.esac.esa.int/psa/ftp/INTERNATIONAL-ROSETTA-MISSION/SHAPE/RO-C-MULTI-5-67P-SHAPE-V2.0/DATA/TRIPLATE/SPC_ESA/MTP019/' + file.toUpperCase(),
  ];
  const downloads = await Promise.all(paths.map(async url => {
    const response = await fetchOK(url);
    const mesh = await response?.text();
    return mesh && /^v\s/m.test(mesh) && /^f\s/m.test(mesh) ? mesh : null;
  }));
  const mesh = downloads.find(Boolean);
  if (!mesh) return [];
  await writeFile(new URL('rosetta-67p.obj', output), mesh);
  return [{ name: '67P/Churyumov–Gerasimenko', category: 'Comet', source,
    url: './assets/nasa-library/rosetta-67p.obj', credit: 'ESA / Rosetta · NASA Planetary Data System' }];
}

const moonSource = 'https://science.nasa.gov/svs/moon-3d-models-for-web-ar-and-animation/';
const moonRoot = 'https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014900/a014959/';
const moonModels = [
  ['Moon (lunar imagery)', 'moon_small.glb'],
  ['Moon (coordinate grid)', 'Moon_NASA_LRO_15k_Grid_Small.glb'],
  ['Moon (topography)', 'Moon_NASA_LRO_8k_Topo_Small.glb'],
].map(([name, file]) => ({ name, category: 'Moon', source: moonSource, url: moonRoot + file }));

async function ryuguShape() {
  const source = 'https://data.darts.isas.jaxa.jp/pub/hayabusa2/paper/Watanabe_2019/';
  const response = await fetchOK(source + 'SHAPE_SFM_49k_v20180804.obj');
  const mesh = await response?.text();
  if (!mesh || !/^v\s/m.test(mesh) || !/^f\s/m.test(mesh)) return [];
  await writeFile(new URL('hayabusa2-ryugu.obj', output), mesh);
  return [{ name: 'Ryugu', category: 'Asteroid', source, url: './assets/nasa-library/hayabusa2-ryugu.obj',
    credit: 'JAXA Hayabusa2 · Watanabe et al. (2019)' }];
}

async function damitShapes() {
  const origin = 'https://damit.cuni.cz';
  return (await Promise.all([['Pallas', 102], ['Psyche', 1806]].map(async ([name, id]) => {
    const file = 'generated_files/open/AsteroidModel/' + id + '/shape.obj';
    const response = await fetchOK(origin + '/projects/damit/' + file) ?? await fetchOK(origin + '/' + file);
    const mesh = await response?.text();
    if (!mesh || !/^v\s/m.test(mesh) || !/^f\s/m.test(mesh)) return null;
    const filename = slug(name) + '-damit.obj';
    await writeFile(new URL(filename, output), mesh);
    return { name, category: 'Asteroid', source: origin + '/projects/damit/asteroid_models/view/' + id,
      url: './assets/nasa-library/' + filename, credit: 'DAMIT · Astronomical Institute of Charles University · CC BY 4.0' };
  }))).filter(Boolean);
}

const [scienceModels, archiveModels, cometModels, jaxaModels, damitModels] = await Promise.all([parallel(entries, scienceEntry), githubEntries(), rosettaShape(), ryuguShape(), damitShapes()]);
const candidates = [...new Map([...scienceModels, ...archiveModels, ...moonModels, ...cometModels, ...jaxaModels, ...damitModels].map(entry => [entry.url, entry])).values()];
const models = (await parallel(candidates, async entry => {
  if (entry.url.startsWith('./') || entry.url.includes('raw.githubusercontent.com')) return [entry];
  const probe = await fetchOK(entry.url, { method: 'HEAD', headers: { Origin: 'https://orbit-ashy-eta-86.vercel.app' } });
  if (!probe) return [];
  if (probe.headers.get('access-control-allow-origin') === '*') return [entry];
  const response = await fetchOK(entry.url);
  if (!response) return [];
  const data = Buffer.from(await response.arrayBuffer());
  if (data.subarray(0, 4).toString() !== 'glTF') return [];
  const filename = slug(entry.name) + '-' + slug(new URL(entry.url).pathname.split('/').at(-1)) + '.glb';
  await writeFile(new URL(filename, output), data);
  return [{ ...entry, url: './assets/nasa-library/' + filename }];
})).sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
if (!models.length) throw new Error('No NASA models were found in either archive.');
await writeFile(new URL('catalog.json', output), JSON.stringify(models));
console.log('NASA models indexed: ' + models.length + ' · ' + JSON.stringify(Object.groupBy(models, model => model.category), (key, value) => key && Array.isArray(value) ? value.length : value));
