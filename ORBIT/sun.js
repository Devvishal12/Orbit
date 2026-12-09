const nasa = 'https://science.nasa.gov/';
const marshall = 'https://solarscience.msfc.nasa.gov/';
const noaa = 'https://www.swpc.noaa.gov/phenomena/';

export const solarSources = {
  overview: nasa + 'sun/facts/',
  composition: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html',
  interior: marshall + 'interior.shtml',
  photosphere: marshall + 'surface.shtml',
  chromosphere: marshall + 'chromos.shtml',
  transition: marshall + 't_region.shtml',
  corona: marshall + 'corona.shtml',
  flares: nasa + 'sun/solar-storms-and-flares/',
  classification: noaa + 'solar-flares-radio-blackouts',
  cmes: noaa + 'coronal-mass-ejections',
  parkerFlyby: nasa + 'missions/parker-solar-probe/nasas-parker-solar-probe-makes-history-with-closest-pass-to-sun/',
  polarViews: 'https://www.esa.int/Science_Exploration/Space_Science/Solar_Orbiter/Solar_Orbiter_gets_world-first_views_of_the_Sun_s_poles'
};

export const solarComposition = 'The Sun is about three-quarters hydrogen and one-quarter helium by mass. By number, about 91% of nuclei in the photosphere are hydrogen and about 9% are helium. The small remainder includes oxygen, carbon, neon, and iron. The proportions vary with depth. Fusion has depleted hydrogen and enriched helium in the core.';

export const solarLayers = [
  {
    id: 'core',
    name: 'Core',
    region: 'Interior · center to roughly 25% of the solar radius',
    temperature: 'About 7–15 million °C, hottest at the center',
    color: '#fff3b6',
    composition: 'Fully ionized plasma containing hydrogen nuclei, helium nuclei, and free electrons, with trace heavier nuclei. Its helium fraction is higher than in the outer layers because of fusion.',
    role: 'The proton–proton chain fuses hydrogen into helium. It releases energy that heats the star and produces neutrinos that can escape almost immediately.',
    source: solarSources.interior
  },
  {
    id: 'radiative',
    name: 'Radiative zone',
    region: 'Interior · roughly 25–70% of the solar radius',
    temperature: 'About 7 million to 2 million °C',
    color: '#ffd185',
    composition: 'Dense plasma made mainly of hydrogen and helium ions and electrons, with trace ions of heavier elements.',
    role: 'Energy travels outward mainly by radiation. Photons repeatedly interact with the dense plasma, so that energy works its way outward slowly.',
    source: solarSources.interior
  },
  {
    id: 'convection',
    name: 'Convection zone',
    region: 'Interior · outer roughly 30% of the solar radius',
    temperature: 'About 2 million °C at the base, falling to thousands of degrees near the surface',
    color: '#f8a463',
    composition: 'Mostly hydrogen and helium. The gas is highly ionized at depth and increasingly partially ionized toward the cooler surface.',
    role: 'Hot plasma rises and releases energy near the photosphere. Cooler material sinks again. The tops of these flows form the granular pattern seen on the Sun.',
    source: solarSources.interior
  },
  {
    id: 'photosphere',
    name: 'Photosphere',
    region: 'Atmosphere · visible surface',
    temperature: 'About 5,500 °C',
    color: '#ffa275',
    composition: 'A thin, partly ionized gas dominated by hydrogen and helium. Absorption lines from elements such as iron, sodium, and calcium help reveal its composition.',
    role: 'Most visible sunlight escapes from this layer. Magnetic fields can suppress convection in patches, producing cooler, darker sunspots.',
    source: solarSources.photosphere
  },
  {
    id: 'chromosphere',
    name: 'Chromosphere',
    region: 'Atmosphere · above the photosphere',
    temperature: 'Roughly 6,000 to 20,000 °C',
    color: '#f17b73',
    composition: 'Thin hydrogen- and helium-rich gas that becomes more ionized with height. Emission from hydrogen at its H-alpha wavelength gives the layer its reddish appearance.',
    role: 'The temperature begins to climb above the temperature minimum. Magnetic fields guide narrow jets of plasma called spicules through this region.',
    source: solarSources.chromosphere
  },
  {
    id: 'transition',
    name: 'Transition region',
    region: 'Atmosphere · boundary between chromosphere and corona',
    temperature: 'Rises from about 20,000 to 1 million °C',
    color: '#d285ae',
    composition: 'Low-density plasma with increasingly ionized hydrogen and helium. Ions of heavier elements such as carbon and silicon produce ultraviolet emission used to study it.',
    role: 'Temperature rises sharply over a short, irregular distance. The boundary shifts with the local magnetic field and plasma conditions.',
    source: solarSources.transition
  },
  {
    id: 'corona',
    name: 'Corona',
    region: 'Atmosphere · outermost region',
    temperature: 'Typically around 1–2 million °C',
    color: '#b3a3eb',
    composition: 'Very thin plasma of free electrons, protons, helium ions, and highly charged trace ions. Iron ions provide some of the most prominent extreme-ultraviolet signatures.',
    role: 'Magnetic fields shape coronal loops, holes, and streamers. Some plasma escapes as the solar wind. How the corona is heated to these temperatures remains an active research question.',
    source: solarSources.corona
  }
];

export const solarMissions = [
  ['Parker Solar Probe', 'NASA · Launched 2018', 'Became the first spacecraft to sample the corona directly in 2021. On 24 December 2024 it flew about 6.1 million km above the visible surface at roughly 690,000 km/h. It measures particles, fields, and plasma waves to study coronal heating and how the solar wind accelerates. A carbon-composite heat shield protects the instruments.', nasa + 'mission/parker-solar-probe/'],
  ['Solar Orbiter', 'ESA / NASA · Launched 2020', 'Combines close-up images with local measurements of the solar wind and magnetic field. Its inclined orbit returned the first views of the Sun’s poles from outside the ecliptic plane in 2025, giving scientists a new way to study the magnetic cycle.', nasa + 'mission/solar-orbiter/'],
  ['Solar Dynamics Observatory (SDO)', 'NASA · Launched 2010', 'Takes frequent full-disk images at several wavelengths, measures the magnetic field, and tracks extreme-ultraviolet output. Its images show how active regions, solar flares, and coronal loops evolve.', nasa + 'mission/sdo/'],
  ['Solar and Heliospheric Observatory (SOHO)', 'ESA / NASA · Launched 1995', 'Observes the Sun from near the Sun–Earth L1 point. Its LASCO coronagraph blocks the bright solar disk to reveal the faint corona and track coronal mass ejections.', nasa + 'mission/soho/'],
  ['Hinode', 'JAXA-led international mission · Launched 2006', 'Uses visible-light, ultraviolet, and X-ray instruments to connect changes in magnetic fields near the solar surface with heating and eruptions higher up.', nasa + 'mission/hinode/'],
  ['Interface Region Imaging Spectrograph (IRIS)', 'NASA · Launched 2013', 'Uses ultraviolet spectra and images to observe the chromosphere and transition region. It tracks how energy and plasma move through the layers between the photosphere and corona.', nasa + 'mission/iris/'],
  ['Aditya-L1', 'ISRO · Launched 2023, entered L1 halo orbit in 2024', 'Studies the photosphere, chromosphere, and corona with telescopes and X-ray instruments, while particle and magnetic sensors sample the environment near L1.', 'https://www.isro.gov.in/Aditya_L1.html']
];
