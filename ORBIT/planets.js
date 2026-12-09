export const planetFactSource = 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/';
const nasa = 'https://science.nasa.gov/mission/';

export const planetDetails = {
  mercury: {
    temperature: '167 °C',
    climate: 'The mean hides an extreme swing. Sunlit ground can reach about 430 °C, and nighttime ground can fall to around −180 °C. Some polar craters stay cold enough to preserve water ice.',
    atmosphere: 'A sparse exosphere contains oxygen, sodium, hydrogen, helium, and potassium. Solar radiation, the solar wind, and small impacts release particles from the surface. Mercury has almost no surface pressure.',
    missions: [
      ['Mariner 10', 'NASA · 1974–1975 flybys', 'Made the first spacecraft visits to Mercury, photographed nearly half its surface, and detected a global magnetic field.', nasa + 'mariner-10/'],
      ['MESSENGER', 'NASA · 2011–2015 in orbit', 'The first Mercury orbiter mapped the entire planet and found evidence of water ice in polar craters.', nasa + 'messenger/'],
      ['BepiColombo', 'ESA / JAXA · Launched 2018', 'Carries two orbiters designed to investigate Mercury’s surface, interior, magnetic field, and space environment.', nasa + 'bepicolombo/']
    ]
  },
  venus: {
    temperature: '464 °C',
    climate: 'A strong greenhouse effect keeps the surface hotter than Mercury’s on average. The dense atmosphere transports heat efficiently, so temperatures vary relatively little between day and night.',
    atmosphere: 'About 96.5% carbon dioxide and 3.5% nitrogen, with sulfuric acid clouds. Surface pressure is about 92 bar, roughly 90 times Earth’s at sea level.',
    missions: [
      ['Venera 7', 'Soviet Union · 1970 landing', 'Made the first successful landing on another planet and transmitted data from the Venusian surface.', 'https://science.nasa.gov/venus/exploration/'],
      ['Magellan', 'NASA · 1990–1994 in orbit', 'Used radar to map almost the entire surface through Venus’s opaque clouds.', nasa + 'magellan/'],
      ['Venus Express', 'ESA · 2006–2014 in orbit', 'Tracked atmospheric circulation, the polar vortices, and the escape of gases into space.', nasa + 'venus-express/'],
      ['Akatsuki', 'JAXA · Entered orbit in 2015', 'Observed cloud layers and weather patterns with ultraviolet and infrared cameras.', 'https://akatsuki.isas.jaxa.jp/en/'],
      ['DAVINCI', 'NASA · Planned mission', 'Will sample the atmosphere during descent and image the Alpha Regio highlands.', nasa + 'davinci/'],
      ['VERITAS', 'NASA · Planned mission', 'Will use radar to study the surface and look for geological activity.', nasa + 'veritas/']
    ]
  },
  earth: {
    temperature: '15 °C',
    climate: 'An approximate global surface mean. Ocean circulation, clouds, latitude, elevation, seasons, and greenhouse gases all affect temperatures. The long-term global average changes as the climate changes.',
    atmosphere: 'Dry air is about 78% nitrogen and 21% oxygen, with about 0.93% argon, variable water vapor, and trace gases including carbon dioxide. Standard sea-level pressure is about 1.013 bar.',
    missions: [
      ['Landsat', 'NASA / USGS · First launched 1972', 'A series of satellites tracks land use, forest cover, glaciers, agriculture, and water resources.', 'https://landsat.gsfc.nasa.gov/'],
      ['Terra', 'NASA · Launched 1999', 'Measures the atmosphere, land, and oceans together to study Earth’s climate system.', nasa + 'terra/'],
      ['Sentinel-6 Michael Freilich', 'International partnership · Launched 2020', 'Uses radar altimetry to measure ocean surface height and track changes in sea level.', nasa + 'sentinel-6/']
    ]
  },
  mars: {
    temperature: '−65 °C',
    climate: 'The thin atmosphere stores little heat. An equatorial afternoon can be near 20 °C, while winter polar temperatures can fall below −120 °C and freeze carbon dioxide onto the caps.',
    atmosphere: 'About 95% carbon dioxide, with nitrogen and argon making up most of the remainder. Mean surface pressure is around 6 millibars, less than 1% of Earth’s at sea level. Dust can stay suspended for weeks.',
    missions: [
      ['Mariner 4', 'NASA · 1965 flyby', 'Returned the first close-up images of Mars.', nasa + 'mariner-4/'],
      ['Viking 1 and 2', 'NASA · 1976 landings', 'Returned surface images and ran experiments on Martian soil with two landers.', nasa + 'viking/'],
      ['Mars Reconnaissance Orbiter', 'NASA · Entered orbit in 2006', 'Maps the surface at high resolution, studies buried ice, and relays data from surface missions.', nasa + 'mars-reconnaissance-orbiter/'],
      ['Curiosity', 'NASA · 2012 landing', 'Found evidence that Gale Crater once held a lake with conditions suitable for microbial life.', nasa + 'msl-curiosity/'],
      ['MAVEN', 'NASA · Entered orbit in 2014', 'Studies how the solar wind and other processes strip gas from the upper atmosphere.', nasa + 'maven/'],
      ['Perseverance and Ingenuity', 'NASA · 2021 landing', 'Perseverance collects rock samples in Jezero Crater. Ingenuity performed the first powered, controlled flights on another planet.', nasa + 'mars-2020-perseverance/'],
      ['Hope', 'UAE · Entered orbit in 2021', 'Studies daily and seasonal weather and how the lower and upper atmosphere interact.', 'https://lasp.colorado.edu/missions/emm-hope/'],
      ['Tianwen-1', 'CNSA · Reached Mars in 2021', 'China’s first independent Mars mission sent an orbiter and delivered the Zhurong rover to Utopia Planitia.', 'https://www.planetary.org/space-missions/tianwen-1']
    ]
  },
  jupiter: {
    temperature: '−110 °C at 1 bar',
    climate: 'This value is for an atmospheric level with roughly Earth’s sea-level pressure. Jupiter has no exposed solid surface. Temperatures rise deep below the clouds as pressure increases.',
    atmosphere: 'Mostly molecular hydrogen and helium, with traces of methane, ammonia, water, and other gases. Rapid rotation and strong jet streams organize the clouds into alternating belts and zones.',
    missions: [
      ['Pioneer 10 and 11', 'NASA · 1973–1974 flybys', 'Made the first reconnaissance of Jupiter and measured its intense radiation environment.', nasa + 'pioneer-10/'],
      ['Voyager 1 and 2', 'NASA · 1979 flybys', 'Revealed active volcanism on Io and discovered Jupiter’s faint ring.', nasa + 'voyager/'],
      ['Galileo', 'NASA · 1995–2003 in orbit', 'Dropped a probe into Jupiter’s atmosphere and found strong evidence for a salty ocean under Europa’s ice.', nasa + 'galileo/'],
      ['Juno', 'NASA · Entered orbit in 2016', 'Uses gravity, magnetic, and microwave measurements to study Jupiter’s deep structure, atmosphere, and poles.', nasa + 'juno/'],
      ['JUICE', 'ESA · Launched 2023', 'Will study Ganymede, Callisto, and Europa, with a planned orbit around Ganymede.', 'https://www.esa.int/Science_Exploration/Space_Science/Juice/Juice_factsheet'],
      ['Europa Clipper', 'NASA · Launched 2024', 'Will orbit Jupiter and make dozens of Europa flybys to assess the icy moon’s potential habitability.', nasa + 'europa-clipper/']
    ]
  },
  saturn: {
    temperature: '−140 °C at 1 bar',
    climate: 'Measured at a reference pressure in the atmosphere. The visible clouds are cold, though Saturn releases heat from its interior and temperatures increase with depth.',
    atmosphere: 'Mostly molecular hydrogen and helium, with traces of methane and ammonia. Jet streams shape cloud belts, and a persistent hexagonal jet surrounds the north pole.',
    missions: [
      ['Pioneer 11', 'NASA · 1979 flyby', 'Made the first spacecraft visit to Saturn and examined its rings and magnetic environment.', nasa + 'pioneer-11/'],
      ['Voyager 1 and 2', 'NASA · 1980–1981 flybys', 'Resolved fine structure in the rings and returned close views of the planet and several moons.', nasa + 'voyager/'],
      ['Cassini–Huygens', 'NASA / ESA / ASI · 2004–2017', 'Cassini orbited Saturn and studied rings, storms, and Enceladus’s plumes. Huygens landed on Titan in 2005.', nasa + 'cassini/'],
      ['Dragonfly', 'NASA · Planned Titan mission', 'A rotorcraft will sample materials at multiple sites on Titan to investigate its chemistry and habitability.', nasa + 'dragonfly/']
    ]
  },
  uranus: {
    temperature: '−195 °C at 1 bar',
    climate: 'The one-bar level lies in the atmosphere. Much colder temperatures occur near the tropopause. The planet’s strong axial tilt produces decades-long seasons at its poles.',
    atmosphere: 'Mostly molecular hydrogen and helium, with methane absorbing red light and giving the planet a blue-green tint. Hydrogen sulfide is present above the clouds.',
    missions: [
      ['Voyager 2', 'NASA · 1986 flyby', 'The only spacecraft to visit Uranus. It discovered moons and rings, measured the tilted magnetic field, and photographed Miranda’s varied terrain.', nasa + 'voyager/']
    ]
  },
  neptune: {
    temperature: '−200 °C at 1 bar',
    climate: 'The one-bar level is in the atmosphere. Neptune emits internal heat and supports fast-moving clouds and storms despite receiving little sunlight.',
    atmosphere: 'Mostly molecular hydrogen and helium with methane and other trace gases. Methane absorbs red light. High-altitude clouds and large dark storms mark a dynamic atmosphere.',
    missions: [
      ['Voyager 2', 'NASA · 1989 flyby', 'The only spacecraft to visit Neptune. It observed the Great Dark Spot and the rings, discovered moons, and saw active plumes on Triton.', nasa + 'voyager/']
    ]
  }
};
