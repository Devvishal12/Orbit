const nasa = 'https://science.nasa.gov/';
const mission = nasa + 'mission/';
const rosetta = 'https://www.esa.int/Science_Exploration/Space_Science/Rosetta/Rosetta_factsheet';
const halleyOverview = nasa + 'solar-system/comets/1p-halley/';
const webbMethaneStudy = 'https://arxiv.org/abs/2309.05085';

export const smallBodyOrbitSource = designation =>
  `https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=${encodeURIComponent(designation)}`;

// Orbital elements are rounded from JPL's Small-Body Database.
// Order: semi-major axis, perihelion, aphelion (AU), eccentricity, inclination (degrees), period (Earth years).
export const smallBodyDetails = {
  ceres: {
    designation: '1',
    size: ['Mean diameter', '939 km'],
    dimensions: 'Dawn measured an oblate shape about 964 × 964 × 892 km.',
    discovery: ['1801', 'Giuseppe Piazzi identified Ceres on 1 January 1801 while surveying stars at Palermo Observatory.'],
    composition: 'Rock, water ice, and salts. Dawn detected hydrated minerals, carbonates, and ammonium-bearing clays. Sodium carbonate and other salts in Occator crater record the movement of brines toward the surface.',
    orbit: [2.766, 2.545, 2.986, 0.080, 10.6, 4.60],
    orbitNote: 'Ceres orbits in the main asteroid belt between Mars and Jupiter. It is the only object in that belt classified as a dwarf planet.',
    missions: [
      ['Dawn', 'NASA · Orbited Ceres 2015–2018', 'Mapped the dwarf planet with cameras, spectrometers, and gravity measurements. Dawn identified salts in Occator crater and helped establish the role of brines in shaping its surface.', mission + 'dawn/']
    ],
    observations: [
      ['Herschel Space Observatory', 'ESA · Results published 2014', 'Detected water vapor around Ceres in observations made before Dawn arrived.', 'https://www.esa.int/Science_Exploration/Space_Science/Herschel/Herschel_discovers_water_vapour_around_dwarf_planet_Ceres']
    ]
  },
  pluto: {
    designation: '134340',
    size: ['Mean diameter', '2,377 km'],
    dimensions: 'New Horizons images constrained Pluto’s size from the outline of its solid surface.',
    discovery: ['1930', 'Clyde Tombaugh identified Pluto on 18 February 1930 at Lowell Observatory in Flagstaff, Arizona, by comparing photographic plates taken in January.'],
    composition: 'Water ice forms the bedrock and mountains. Nitrogen, methane, and carbon monoxide freeze onto the surface, and a thin atmosphere is mostly nitrogen. Pluto’s density is consistent with a mixture of rock and ice in its interior.',
    orbit: [39.59, 29.62, 49.56, 0.252, 17.1, 249],
    orbitNote: 'Pluto can come closer to the Sun than Neptune. Their 3:2 orbital resonance keeps them from approaching closely.',
    missions: [
      ['New Horizons', 'NASA · Flyby on 14 July 2015', 'Made the first close observations of Pluto and its moons. It revealed nitrogen glaciers, water-ice mountains, and atmospheric haze, and measured Pluto’s size and surface composition.', mission + 'new-horizons/']
    ]
  },
  haumea: {
    designation: '136108',
    size: ['Estimated dimensions', '2,322 × 1,704 × 1,026 km'],
    dimensions: 'A three-axis shape model constrained by a 2017 stellar occultation and Haumea’s changing brightness as it spins.',
    discovery: ['2003 observations', 'Discovery credit was disputed. The IAU records observations from Sierra Nevada Observatory on 7 March 2003. A separate team identified Haumea from 2004 images, and the discovery was reported in 2005.'],
    composition: 'Spectra show a surface rich in crystalline water ice. Measurements of its mass and shape support a mixture of rock and ice, while the interior structure remains uncertain.',
    orbit: [43.06, 34.69, 51.43, 0.194, 28.2, 283],
    orbitNote: 'Haumea orbits in the Kuiper Belt on a path tilted about 28° to the ecliptic. Its 3.9-hour spin is much shorter than its roughly 283-year orbit around the Sun.',
    measurements: ['2017 occultation study', 'https://doi.org/10.1038/nature24051'],
    missions: [],
    observations: [
      ['Hubble Space Telescope', 'NASA / ESA · Results published 2009', 'Hubble and ground-based Keck observations measured the motions of Hiʻiaka and Namaka, helping constrain their orbits and masses.', 'https://arxiv.org/abs/0903.4213']
    ]
  },
  makemake: {
    designation: '136472',
    size: ['Approximate diameter', '1,430 km'],
    dimensions: 'Its size was constrained by the duration of a stellar occultation as Makemake passed in front of a distant star.',
    discovery: ['2005', 'Mike Brown, Chad Trujillo, and David Rabinowitz first observed Makemake on 31 March 2005 at Palomar Observatory. Its provisional designation was 2005 FY9.'],
    composition: 'The reddish-brown surface contains frozen methane and ethane. Spectroscopy identifies these surface ices, while the interior composition is less directly constrained.',
    orbit: [45.57, 38.33, 52.81, 0.159, 29.0, 308],
    orbitNote: 'Makemake follows a tilted, moderately elongated orbit in the Kuiper Belt. Even at perihelion it stays beyond Neptune’s mean distance from the Sun.',
    missions: [],
    observations: [
      ['Hubble Space Telescope', 'NASA / ESA · Observations in 2015, reported 2016', 'Detected a small, dark moon now provisionally designated S/2015 (136472) 1 and nicknamed MK 2.', nasa + 'missions/hubble/hubble-discovers-moon-orbiting-the-dwarf-planet-makemake/'],
      ['James Webb Space Telescope', 'NASA / ESA / CSA · Results published 2024', 'Infrared spectra measured isotope ratios in surface methane ice, providing clues to how the ice formed.', webbMethaneStudy]
    ]
  },
  eris: {
    designation: '136199',
    size: ['Occultation diameter', 'About 2,326 km'],
    dimensions: 'The 2010 stellar occultation yielded a diameter of 2,326 ± 12 km. Eris is slightly smaller than Pluto in diameter but more massive.',
    discovery: ['2005 identification', 'Mike Brown, Chad Trujillo, and David Rabinowitz identified Eris on 5 January 2005 in Palomar Observatory images from 21 October 2003. Its provisional designation was 2003 UB313.'],
    composition: 'Spectra reveal methane ice on a highly reflective surface. Its density suggests a substantial rocky interior mixed with ice, although the internal structure is uncertain.',
    orbit: [67.93, 38.16, 97.71, 0.438, 43.9, 560],
    orbitNote: 'Eris belongs to the scattered disc. Its high eccentricity and inclination take it far above and below the plane of the planets and out to nearly 98 AU.',
    measurements: ['2010 occultation results', 'https://doi.org/10.1038/nature10550'],
    missions: [],
    observations: [
      ['James Webb Space Telescope', 'NASA / ESA / CSA · Results published 2024', 'Infrared spectra measured isotopes in Eris’s methane ice, helping researchers compare possible origins for its surface methane.', webbMethaneStudy]
    ]
  },
  vesta: {
    designation: '4',
    size: ['Mean diameter', '523 km'],
    dimensions: 'Dawn measured an irregular shape about 569 × 554 × 453 km. Impacts excavated the enormous Rheasilvia basin near its south pole.',
    discovery: ['1807', 'Heinrich Wilhelm Olbers discovered Vesta on 29 March 1807 in Bremen, Germany.'],
    composition: 'A differentiated rocky body. Its surface contains basaltic material rich in pyroxene. Gravity and mineral measurements support a crust, mantle, and metal-rich core. The howardite, eucrite, and diogenite meteorites are linked to Vesta.',
    orbit: [2.361, 2.148, 2.574, 0.090, 7.14, 3.63],
    orbitNote: 'Vesta follows a mildly eccentric path in the inner main asteroid belt, remaining between the orbits of Mars and Jupiter.',
    missions: [
      ['Dawn', 'NASA · Orbited Vesta 2011–2012', 'Mapped Vesta’s geology and gravity, measured surface minerals, and studied the giant overlapping basins near its south pole before departing for Ceres.', mission + 'dawn/']
    ]
  },
  bennu: {
    designation: '101955',
    size: ['Equivalent diameter', 'About 484 m'],
    dimensions: 'The spacecraft-derived shape measures roughly 505 × 492 × 457 m. Bennu’s equatorial ridge gives it a spinning-top profile.',
    discovery: ['1999', 'The Lincoln Near-Earth Asteroid Research (LINEAR) survey discovered Bennu on 11 September 1999 near Socorro, New Mexico. It was initially designated 1999 RQ36.'],
    composition: 'A dark, carbon-rich rubble pile. Returned samples contain water-bearing clay minerals, carbonates, salts, and organic compounds that preserve evidence of chemical processes on its parent body.',
    orbit: [1.126, 0.897, 1.356, 0.204, 6.03, 1.20],
    orbitNote: 'Bennu is an Apollo-class near-Earth asteroid. Its orbit extends outside Earth’s orbit but brings it inside Earth’s average distance from the Sun at perihelion.',
    missions: [
      ['OSIRIS-REx', 'NASA · Arrived 2018, sample returned 2023', 'Surveyed Bennu, collected material in October 2020 with a brief touch-and-go at the Nightingale site, and returned the sample capsule to Earth in September 2023.', mission + 'osiris-rex/']
    ]
  },
  ryugu: {
    designation: '162173',
    size: ['Mean diameter', 'About 896 m'],
    dimensions: 'Hayabusa2 imagery revealed a rubble pile with an equatorial ridge and a maximum width of about 1 km.',
    discovery: ['1999', 'The LINEAR survey discovered Ryugu on 10 May 1999 near Socorro, New Mexico. Before naming, it was designated 1999 JU3.'],
    composition: 'A dark, carbonaceous asteroid. Laboratory analysis of returned grains found clay minerals, carbonates, and organic matter. The hydrated minerals show that liquid water once altered rock on its larger parent body.',
    orbit: [1.191, 0.963, 1.418, 0.191, 5.87, 1.30],
    orbitNote: 'Ryugu is an Apollo-class near-Earth asteroid. Its elongated orbit takes it from just inside Earth’s average distance from the Sun to more than 1.4 AU away.',
    missions: [
      ['Hayabusa2', 'JAXA · Arrived 2018, sample returned 2020', 'Mapped Ryugu, deployed small surface robots, and collected samples at two sites. An artificial impact exposed subsurface material before the second sampling. The capsule returned to Earth in December 2020.', 'https://www.hayabusa2.jaxa.jp/en/']
    ]
  },
  psyche: {
    designation: '16',
    size: ['Effective diameter', 'About 222 km'],
    dimensions: 'One radar-based shape model in JPL’s database gives dimensions of about 278 × 238 × 171 km. The dimensions depend on the model used.',
    discovery: ['1852', 'Annibale de Gasparis discovered Psyche on 17 March 1852 in Naples, Italy. It was the sixteenth asteroid discovered.'],
    composition: 'Radar, spectra, and density point to a mixture of metal and silicate rock. One hypothesis is that Psyche includes material from a partly stripped planetary core. Its actual metal fraction and origin remain open questions.',
    orbit: [2.926, 2.531, 3.320, 0.135, 3.10, 5.00],
    orbitNote: 'Psyche orbits in the main asteroid belt along a slightly inclined, moderately eccentric path.',
    missions: [
      ['Psyche', 'NASA · Launched 2023, orbital mission planned for 2029', 'Will map the asteroid and measure its composition, gravity, and magnetic field. These measurements will test ideas about how Psyche formed and whether it contains material from a planetary core.', mission + 'psyche/']
    ]
  },
  halley: {
    designation: '1P',
    size: ['Nucleus dimensions', 'About 15 × 8 km'],
    dimensions: 'Giotto’s flyby images revealed a dark, elongated solid nucleus surrounded by a much larger coma.',
    discovery: ['Recorded by 240 BCE', 'Chinese records describe a confirmed appearance in 240 BCE. Edmond Halley recognized its periodic orbit in 1705. Johann Georg Palitzsch recovered it in 1758, confirming Halley’s prediction.'],
    composition: 'The nucleus contains water ice, other volatile ices, dust, and rocky grains. A dark surface reflects only a few percent of sunlight. Heating releases gases and dust from active areas as the comet approaches the Sun.',
    orbit: [17.93, 0.575, 35.28, 0.968, 162.2, 75.9],
    orbitNote: 'Halley travels around the Sun in a retrograde direction. It comes inside Venus’s orbit and travels beyond Neptune’s distance from the Sun. Last perihelion was in 1986, and the next is expected in 2061.',
    missions: [
      ['Giotto', 'ESA · Close flyby in March 1986', 'Passed about 600 km from the nucleus and returned close-up images of its dark surface and jets of gas and dust.', mission + 'giotto/'],
      ['Vega 1 and Vega 2', 'Soviet Union · Flybys in March 1986', 'Imaged the nucleus, measured the dust and plasma environment, and improved the comet’s position estimates for Giotto’s approach.', halleyOverview],
      ['Suisei and Sakigake', 'Japan · Encounters in March 1986', 'Suisei used ultraviolet observations to study the hydrogen cloud. Sakigake tracked the solar wind and plasma around the comet from farther away.', halleyOverview],
      ['International Cometary Explorer (ICE)', 'International mission · Distant observations in 1986', 'Measured how the solar wind interacted with Halley from a more distant vantage point than the close-flyby spacecraft.', halleyOverview]
    ]
  },
  '67p': {
    designation: '67P',
    size: ['Nucleus size', 'About 4 km across'],
    dimensions: 'Rosetta imaged two unequal lobes connected by a narrow neck. JPL lists a mean diameter of about 3.4 km.',
    discovery: ['1969', 'Klim Churyumov identified the comet on 22 October 1969 in a photographic plate that Svetlana Gerasimenko had taken on 11 September at the Alma-Ata Observatory.'],
    composition: 'A porous mix of dust and ice. Rosetta identified exposed water ice, carbon-bearing organic compounds, and gases including carbon dioxide, carbon monoxide, molecular oxygen, and molecular nitrogen.',
    orbit: [3.462, 1.243, 5.681, 0.641, 7.04, 6.44],
    orbitNote: '67P is a Jupiter-family comet. It travels from about 1.24 AU at perihelion to beyond Jupiter’s mean orbital distance. Jupiter’s gravity can alter its path during close encounters.',
    missions: [
      ['Rosetta', 'ESA with NASA participation · Rendezvous in 2014', 'Orbited 67P through its 2015 perihelion, mapped its nucleus, and measured how warming changed its gas and dust output. The mission ended with a controlled descent in September 2016.', rosetta],
      ['Philae', 'ESA-led Rosetta lander · Landed November 2014', 'Made the first soft landing on a comet. It bounced before settling in a shadowed location and collected images and chemical measurements from the surface.', rosetta]
    ]
  }
};
