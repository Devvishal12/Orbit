// Editorial summaries. Each record links to the agency that documents the observations.
const nasa = 'https://science.nasa.gov/';
const factsPage = object => nasa + object + '/facts/';
const mission = name => nasa + 'mission/' + name + '/';

export const worldResearch = {
  mercury: {
    source: factsPage('mercury'),
    chapters: [
      ['Geology and surface', 'Mercury preserves impact craters, volcanic plains and scarps formed as its interior cooled and contracted. The Caloris basin is roughly 1,550 km across. Shadowed craters at the poles can retain water ice even though the sunlit surface gets extremely hot.'],
      ['Interior and magnetic field', 'A large metallic core occupies most of Mercury’s radius. MESSENGER measured a global magnetic field whose dipole is offset north of the equator. Together with gravity and rotation measurements, this gives clues to the state of the core.'],
    ],
    answers: [['Why is one solar day so long?', 'Mercury spins three times every two orbits. The Sun returns to the same place in the local sky after about 176 Earth days.']],
  },
  venus: {
    source: factsPage('venus'),
    chapters: [
      ['Geology and surface', 'Magellan mapped the surface through opaque clouds using radar. The maps show widespread volcanic plains, shield volcanoes and deformed terrain called tesserae. Changes seen in radar images provide evidence of recent volcanic activity.'],
      ['Clouds and circulation', 'Sulfuric acid droplets form high clouds. The upper atmosphere moves around the planet in only a few Earth days, far faster than the surface rotates. At ground level, the massive atmosphere keeps temperatures high across both day and night.'],
    ],
    answers: [['Why is Venus hotter than Mercury?', 'Its dense carbon dioxide atmosphere traps outgoing infrared radiation, keeping the ground near 465 °C.']],
  },
  mars: {
    source: factsPage('mars'),
    chapters: [
      ['Geology and past water', 'Olympus Mons is a giant shield volcano, and Valles Marineris is a vast system of troughs and canyons. Ancient valleys, deltas and water-altered minerals show that liquid water once moved across the surface. Today water survives mainly as ice or in minerals.'],
      ['Interior and magnetic history', 'InSight used seismic waves to probe the crust, mantle and core. Mars has no planet-wide magnetic field today. Magnetized crust, especially in parts of the southern highlands, preserves evidence of an early magnetic dynamo.'],
    ],
    answers: [['Why do Mars’s sunsets look blue?', 'Fine dust scatters light differently from Earth’s atmosphere. Close to the setting Sun, enough blue light passes through to produce a bluish glow.']],
  },
  jupiter: {
    source: factsPage('jupiter'),
    chapters: [
      ['Cloud bands and storms', 'Rapid rotation organizes the atmosphere into alternating jets and bands. The Great Red Spot is a long-lived anticyclone. Juno’s gravity and microwave measurements help determine how deeply winds and storms extend.'],
      ['Deep interior and magnetosphere', 'At high pressure, hydrogen becomes an electrically conducting fluid. Motion in this region helps generate Jupiter’s intense magnetic field. The plasma and radiation environment is also shaped by material supplied by volcanic Io.'],
      ['Rings and resonances', 'Jupiter has faint dust rings fed by impacts on small inner moons. Io, Europa and Ganymede are in a 4:2:1 orbital resonance, helping sustain tidal heating in the system.'],
    ],
    answers: [['Does Jupiter have a surface?', 'There is no solid surface at the cloud tops. Pressure and density rise as you descend deeper into the hydrogen-rich planet.']],
  },
  saturn: {
    source: factsPage('saturn'),
    chapters: [
      ['Rings and gaps', 'Saturn’s rings consist mostly of water ice, mixed with smaller amounts of rocky material. They are divided into rings and gaps with distinct particle densities. Orbital resonances with moons help shape some of those structures, including the Cassini Division.'],
      ['Interior and weather', 'Beneath the clouds, pressure compresses hydrogen into conducting fluid. Deep atmospheric jets shape storms visible from orbit, including the persistent hexagonal pattern around the north pole.'],
      ['Moon environments', 'Titan has a nitrogen-rich atmosphere and liquid hydrocarbon lakes. At Enceladus, icy plumes vent material from beneath the surface, giving spacecraft access to samples from its ocean environment.'],
    ],
    answers: [['Are Saturn’s rings solid?', 'They are countless individual pieces of ice and other material, each following its own orbit around Saturn.']],
  },
  uranus: {
    source: factsPage('uranus'),
    chapters: [
      ['Interior and atmosphere', 'Beneath a hydrogen–helium atmosphere, Uranus is thought to contain a large proportion of water, methane and ammonia-bearing material at high pressure. Methane in the atmosphere absorbs red light and contributes to the planet’s blue-green appearance.'],
      ['Seasons and magnetic field', 'With about 98° of axial tilt, Uranus rolls around the Sun nearly on its side. Near solstice one pole is illuminated for a prolonged part of the 84-year orbit. Voyager 2 measured a magnetic field strongly tilted from the spin axis.'],
    ],
    answers: [['Has a spacecraft visited Uranus?', 'Voyager 2 flew past in January 1986 and photographed the planet, its rings and several moons.']],
  },
  neptune: {
    source: factsPage('neptune'),
    chapters: [
      ['Atmosphere and storms', 'Methane absorbs red light in Neptune’s atmosphere. Voyager 2 observed a Great Dark Spot and bright clouds, while later telescope images showed that dark vortices can appear and disappear. Neptune gives off significant internal heat despite receiving little sunlight.'],
      ['Rings and Triton', 'Neptune’s faint rings include bright arcs in the outer Adams ring. Triton moves in the opposite direction to Neptune’s rotation, pointing to capture. Voyager 2 imaged dark plumes above its icy surface.'],
    ],
    answers: [['How was Neptune found?', 'Astronomers used unexplained changes in Uranus’s observed orbit to predict the position of another planet. Neptune was identified by telescope in 1846.']],
  },
  moon: {
    source: factsPage('moon'),
    chapters: [
      ['Surface and interior', 'Bright highlands preserve ancient impact craters. Dark maria are plains formed by basaltic lava. The Moon is differentiated into a crust, mantle and small core; Apollo seismometers provided early evidence about its interior.'],
      ['Exploration and water ice', 'Apollo returned samples used to date lunar rocks and impacts. NASA’s Lunar Reconnaissance Orbiter mapped the surface, and India’s Chandrayaan-1 carried the Moon Mineralogy Mapper, whose spectra revealed water or hydroxyl signatures. Permanently shadowed polar terrain can retain ice.'],
    ],
    sources: [['ISRO · Chandrayaan-1', 'https://www.isro.gov.in/Chandrayaan_1.html'], ['NASA · Lunar Reconnaissance Orbiter', mission('lro')]],
  },
  io: { source: nasa + 'jupiter/moons/io/', chapters: [['Volcanism and tides', 'Jupiter’s gravity flexes Io as it follows a slightly eccentric orbit maintained by resonance with Europa and Ganymede. The resulting heat powers widespread volcanism and leaves sulfur-bearing deposits across the surface.']] },
  europa: { source: nasa + 'jupiter/moons/europa/', chapters: [['Ice shell and ocean', 'Europa’s ridges, bands and disrupted terrain are evidence of a mobile ice shell. Magnetic measurements from Galileo support the presence of an electrically conducting, likely salty ocean beneath it. Europa Clipper will examine the shell, composition and geology during repeated flybys.']] },
  ganymede: { source: nasa + 'jupiter/moons/ganymede/', chapters: [['Surface and magnetic field', 'Light grooved terrain cuts across older, darker cratered terrain. Ganymede has its own magnetic field, unique among known moons, and multiple lines of evidence indicate a subsurface ocean.']] },
  callisto: { source: nasa + 'jupiter/moons/callisto/', chapters: [['Ancient terrain', 'Callisto’s surface records long exposure to impacts, including the concentric Valhalla basin. Galileo magnetic observations are consistent with a conductive layer that may be a salty ocean below the crust.']] },
  titan: { source: nasa + 'saturn/moons/titan/', chapters: [['Atmosphere and methane cycle', 'Nitrogen dominates Titan’s atmosphere. Methane forms clouds, rain, rivers and lakes, especially around the poles. Huygens descended through the haze and returned images and measurements from the surface.']] },
  enceladus: { source: nasa + 'saturn/moons/enceladus/', chapters: [['Ocean and south-polar plumes', 'Cassini flew through plumes that vent from fractures near the south pole. Water, salts and organic material in the plumes constrain the chemistry of an ocean beneath the ice. Escaping ice also supplies material to Saturn’s E ring.']] },
  triton: { source: nasa + 'neptune/moons/triton/', chapters: [['Volatiles and plumes', 'Triton’s surface has nitrogen frost and a thin nitrogen atmosphere. Voyager 2 spotted dark streaks and active plumes. Its backward orbit makes capture a more likely origin than formation alongside Neptune.']] },
  phobos: { source: nasa + 'mars/moons/phobos/', chapters: [['Surface and future orbit', 'Phobos is dominated by Stickney crater and grooved terrain. It orbits inside the distance at which it would match the spin of Mars, so tidal interactions gradually draw it inward.']] },
  deimos: { source: nasa + 'mars/moons/deimos/', chapters: [['Surface and orbit', 'Deimos is the smaller and more distant Martian moon. Impact debris softens the outlines of its craters. Its orbit takes longer than Mars takes to rotate.']] },
  charon: { source: nasa + 'dwarf-planets/pluto/moons/charon/', chapters: [['Geology and tidal locking', 'New Horizons revealed a system of canyons and a dark red north polar region. Pluto and Charon turn together, keeping the same hemispheres facing one another.']] },
  pallas: { source: 'https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=2', chapters: [['Main-belt orbit', 'Pallas follows an orbit strongly inclined to the plane of the main planets. This geometry leads to higher-speed encounters with many main-belt objects. The inclination also makes a close spacecraft rendezvous comparatively demanding.']] },
  apophis: { source: nasa + 'solar-system/asteroids/apophis/', chapters: [['Earth flyby and future observations', 'Apophis will safely pass near Earth on 13 April 2029. Ground-based observations rule out an impact for at least a century. NASA’s OSIRIS-APEX will examine how the encounter affects the asteroid’s surface and rotation.']] },
};

export const missionResearch = {
  'voyager 1': ['voyager', 'Used gravity assists at Jupiter and Saturn to reach an escape trajectory. A close Titan flyby sent it out of the plane of the planets. In 2012 its instruments recorded a transition across the heliopause.', 'Jupiter flyby (1979) · Saturn and Titan flyby (1980) · Heliopause crossing (2012)'],
  'voyager 2': ['voyager', 'Flybys of Jupiter and Saturn set up visits to Uranus and Neptune. Cameras, radio instruments and particle detectors investigated rings, moons and magnetic fields. It crossed the heliopause in 2018.', 'Jupiter (1979) · Saturn (1981) · Uranus (1986) · Neptune (1989)'],
  'new horizons': ['new-horizons', 'The LORRI camera and Ralph imaging instruments mapped Pluto and Charon during a rapid flyby. The spacecraft subsequently passed Arrokoth, a contact binary in the Kuiper Belt.', 'Jupiter gravity assist (2007) · Pluto (2015) · Arrokoth (2019)'],
  'europa clipper': ['europa-clipper', 'The spacecraft is designed to orbit Jupiter and repeatedly pass Europa. Ice-penetrating radar and instruments that measure gravity, fields and surface composition will investigate the ocean world’s potential habitability.'],
  'james webb space telescope': ['webb', 'A segmented 6.5 m primary mirror and deployable sunshield support infrared observations. Webb operates in a halo orbit near Sun–Earth L2. Its instruments investigate early galaxies, star formation and exoplanet atmospheres.'],
  'hubble space telescope': ['hubble', 'Hubble’s 2.4 m mirror supports observations from ultraviolet to near-infrared wavelengths. Space Shuttle servicing missions upgraded instruments and corrected its original optical error.'],
  'parker solar probe': ['parker-solar-probe', 'Venus flybys reduce Parker’s orbital angular momentum, allowing it to approach the Sun. A carbon-composite shield protects instruments that measure fields, particles and the young solar wind.'],
  juno: ['juno', 'Juno uses a polar orbit and close passes to map Jupiter’s gravity and magnetic field. Its microwave radiometer probes beneath the visible clouds.'],
  'solar orbiter': ['solar-orbiter', 'The ESA–NASA mission combines telescopes and in-situ instruments. Venus gravity assists increase the tilt of its orbit to improve views of the solar poles.'],
  'bepicolombo': ['bepicolombo', 'The ESA–JAXA mission combines a planetary orbiter and a magnetospheric orbiter to study Mercury’s surface, interior and interaction with the solar wind.'],
  'psyche spacecraft': ['psyche', 'Solar electric propulsion is carrying the spacecraft toward the metal-rich asteroid Psyche. Imaging, spectroscopy and gravity measurements will test ideas about its origin.'],
  lucy: ['lucy', 'Lucy is surveying Jupiter’s Trojan asteroids. Its flyby sequence samples both major Trojan groups, whose bodies record clues to the early migration of the giant planets.'],
  'pioneer 10': ['pioneer-10', 'The first spacecraft to make a close flyby of Jupiter measured radiation and magnetic fields and returned images of the planet.'],
  'pioneer 11': ['pioneer-11', 'After passing Jupiter, Pioneer 11 made the first spacecraft flyby of Saturn, measuring its rings and nearby radiation environment.'],
  perseverance: ['mars-2020-perseverance', 'Perseverance investigates the geology and past habitability of Jezero Crater, studies the ancient delta and collects samples in sealed tubes.'],
  'mangalyaan (mars orbiter mission)': ['https://www.isro.gov.in/MarsOrbiterMissionSpacecraft.html', 'India’s first Mars orbiter demonstrated autonomous interplanetary navigation and that ISRO could insert a spacecraft into Mars orbit. Its instruments studied the surface and atmosphere, including with the Mars Colour Camera.'],
  'sat-39084': ['landsat-8', 'Landsat 8 uses the Operational Land Imager and Thermal Infrared Sensor to observe land cover and surface temperature. Its repeat observations support long-term records of water, vegetation and land use.'],
  'sat-40697': ['https://www.esa.int/missions/about-us/directorates/earth-observation-programmes/copernicus/sentinel-2', 'Sentinel-2A is an ESA Copernicus optical Earth-observation satellite. Its multispectral measurements support maps of vegetation, inland waters and land cover.'],
  'sat-43013': ['https://www.nesdis.noaa.gov/our-satellites/currently-flying/joint-polar-satellite-system', 'NOAA-20 is a polar-orbiting weather satellite in the Joint Polar Satellite System. Its instruments measure atmospheric temperature and moisture, clouds, ocean color and other variables.'],
  'sat-25994': ['terra', 'Terra records interactions among land, oceans and atmosphere. Its instruments measure reflected light, outgoing radiation, aerosols, clouds and surface changes.'],
  'sat-27424': ['aqua', 'Aqua observes components of Earth’s water cycle, including cloud properties, precipitation, ocean temperatures and atmospheric water vapor.'],
  'sat-37849': ['suomi-npp', 'Suomi NPP bridges earlier NASA Earth-observing missions and the JPSS weather satellite series. Its VIIRS day/night band can image city lights and faint nighttime phenomena.'],
  'sat-48274': ['https://en.cmse.gov.cn/', 'Tiangong is China’s modular crewed laboratory. Its Tianhe core module provides crew accommodations and station systems. Wentian and Mengtian add experimental facilities.'],
};

export function officialMissionUrl(value) {
  return value?.startsWith('https://') ? value : value ? mission(value) : null;
}
