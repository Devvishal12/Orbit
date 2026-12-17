// Mean radius (km), gravity (m/s²), orbital distance (AU), sidereal rotation (hours).
export const metrics={
 mercury:[2440,3.7,.387,1407.6],venus:[6052,8.87,.723,-5832.5],earth:[6371,9.81,1,23.934],
 mars:[3390,3.71,1.524,24.623],jupiter:[69911,24.79,5.203,9.925],saturn:[58232,10.44,9.537,10.7],
 uranus:[25362,8.69,19.19,-17.24],neptune:[24622,11.15,30.07,16.11]
};
// Selected satellites: semimajor axis in km and signed period in Earth days.
export const orbits={
 earth:[['Moon',384400,27.322]],
 mars:[['Phobos',9375,.3187],['Deimos',23457,1.2625]],
 jupiter:[['Io',421800,1.769],['Europa',671100,3.551],['Ganymede',1070400,7.156],['Callisto',1882700,16.69]],
 saturn:[['Enceladus',238400,1.37],['Rhea',527200,4.518],['Titan',1221900,15.945],['Iapetus',3561700,79.33]],
 uranus:[['Miranda',129846,1.413],['Ariel',190929,2.52],['Umbriel',265986,4.144],['Titania',436298,8.706],['Oberon',583511,13.46]],
 neptune:[['Proteus',117700,1.123],['Triton',354800,-5.877]]
};
export const layers={
 mercury:['Surface | Impacts and sunlight liberate atoms from rock.','Exosphere | Atoms follow ballistic paths and rarely collide. There are no ordinary weather layers.','Escape | Solar radiation pressure pushes sodium into a long tail.'],
 venus:['Lower atmosphere · 0–48 km | Dense carbon dioxide traps heat. Pressure at the ground is about 92 times that on Earth.','Clouds · ~48–70 km | Sulfuric acid droplets reflect sunlight. Winds circle the planet much faster than its surface rotates.','Upper haze and ionosphere | Sunlight breaks molecules apart. Charged particles interact with the solar wind.'],
 earth:['Troposphere · 0–12 km | Air generally cools upward. Water condenses and drives rain and storms.','Stratosphere · ~12–50 km | Ozone absorbs ultraviolet sunlight, warming the upper layers.','Mesosphere · ~50–85 km | Temperatures fall again. Many meteors burn up here.','Thermosphere · ~85–600 km | Sparse gas absorbs energetic radiation. Auroras illuminate oxygen and nitrogen.','Exosphere · above ~600 km | Light atoms can travel immense distances between collisions.'],
 mars:['Lower atmosphere | Thin carbon dioxide carries dust and seasonal water ice clouds. Surface pressure averages roughly 6 millibars.','Middle atmosphere | Gravity waves transfer momentum upward. Carbon dioxide ice clouds sometimes form in very cold regions.','Upper atmosphere | Ultraviolet radiation ionizes gas. MAVEN studies atmospheric loss to space.'],
 jupiter:['Water clouds · several bars | Deep convection drives lightning and lifts material toward the visible clouds.','Ammonium hydrosulfide · ~2 bars | Ammonia and hydrogen sulfide can react in this intermediate cloud deck.','Ammonia ice · ~0.7 bar | Cold crystals scatter sunlight above the darker belts.','Upper atmosphere | Energetic particles excite hydrogen around the magnetic poles.'],
 saturn:['Deep water clouds | Powerful thunderstorms can erupt from depths hidden below the hazes.','Intermediate clouds | Models predict ammonium hydrosulfide where pressure reaches several bars.','Upper ammonia clouds | A veil of haze softens the appearance of fast east–west jets.','Thermosphere | Charged particles energize polar hydrogen and create ultraviolet auroras.'],
 uranus:['Deep troposphere | Hydrogen sulfide condenses beneath the methane deck. There is no hard surface here.','Methane clouds · ~1–2 bars | Methane absorbs red wavelengths. Rising air cools and can make bright ice clouds.','Stratosphere | Sunlight breaks methane apart and builds a hydrocarbon haze.'],
 neptune:['Deep troposphere | Internal heat feeds convection. Hydrogen sulfide clouds are expected beneath visible layers.','Methane clouds · ~1–2 bars | Rising gas cools near dark vortices and bright companion clouds form.','Stratosphere | Methane chemistry produces hydrocarbons and a thin haze above the storms.']
};
export const history={
 mercury:['A metal-rich interior separates from a rocky mantle.','Impacts excavate basins such as Caloris. Lava floods low terrain.','Cooling shrinks the crust, leaving long thrust faults. Ice survives in polar shadows.'],
 venus:['A rocky planet grows near the young Sun. Its early water inventory is uncertain.','Volcanism renews broad plains. The timing and extent of ancient oceans remain debated.','A dense greenhouse atmosphere covers volcanic terrain. Radar reveals recent vent changes.'],
 earth:['A giant impact helps form the Moon. A hot silicate surface gradually cools.','Oceans persist. Photosynthetic organisms eventually raise atmospheric oxygen.','Moving plates recycle the crust. Liquid water, life and weather reshape continents.'],
 mars:['Impacts form large southern basins. An early dynamo magnetizes parts of the crust.','Rivers build deltas and lakes leave layers of mudstone. Atmospheric escape changes the climate.','Water is stored mostly as ice. Wind moves dunes across dry basins.'],
 jupiter:['A growing core captures nebular gas before the disk disperses.','A hot contracting giant radiates heat. A disk around the planet supplies its major moons.','Slow cooling continues. Internal heat drives convection beneath the belts.'],
 saturn:['A core gathers hydrogen and helium from the solar nebula.','The planet contracts. Cooling allows helium to separate from hydrogen at depth.','Helium settling may supply extra heat. The age of the bright rings remains debated.'],
 uranus:['Icy and rocky material accumulates along with nebular gas.','A major impact or a sequence of encounters may explain the extreme tilt.','Weak internal heat and long seasons shape the atmosphere.'],
 neptune:['Solids and gas accumulate beyond the snow line.','Gravitational encounters move Neptune outward and reshape the Kuiper belt.','Heat escapes from the interior. Triton follows a retrograde orbit, evidence of capture.']
};
export const hazards={
 mercury:'Vacuum and solar radiation require a pressure suit and shielding. Sunlit rock can reach 430 °C. Seek a thermally controlled habitat.',
 venus:'At about 465 °C and 92 Earth atmospheres, ordinary spacesuits fail. A cooled pressure vessel would be essential. Acid clouds complicate descent.',
 earth:'Sea-level air supplies oxygen. At extreme altitude the falling oxygen partial pressure can cause hypoxia. A summit expedition needs acclimatization.',
 mars:'The thin CO₂ atmosphere cannot sustain breathing or body pressure. A sealed habitat must also limit radiation exposure and abrasive dust.',
 jupiter:'No solid landing site. The radiation belts threaten electronics and people before atmospheric entry. Pressure and temperature rise during descent.',
 saturn:'No solid ground at the visible clouds. A probe must endure cold, high winds and crushing pressure as it descends.',
 uranus:'A hydrogen-rich sky offers no oxygen. Extreme cold challenges batteries and seals. Deeper layers rapidly increase in pressure.',
 neptune:'Supersonic winds and cold methane clouds challenge flight. There is no solid platform at the cloud tops or breathable air.'
};
export const weather={
 mercury:['Sodium escape','No rain or air currents. Sunlight and particle impacts release neutral atoms that stream away from the Sun.'],
 venus:['Superrotation','Cloud-top winds can circle Venus in about four Earth days. The surface takes about 243 days to rotate once.'],
 earth:['Tropical cyclone','Warm ocean water powers moist updrafts. Rotation organizes rain bands around a calmer eye.'],
 mars:['Dust lifting','Daytime heating lifts fine dust. Some regional storms merge and obscure much of the globe.'],
 jupiter:['Great Red Spot','An anticyclone persists between opposing jets. Its shape, color and size change with time.'],
 saturn:['Polar hexagon','A meandering jet near 78° north maintains six sides around the polar vortex.'],
 uranus:['Methane cloud bands','Cold methane ice clouds trace winds in opposite directions at different latitudes.'],
 neptune:['Dark vortex','Bright methane clouds form as air rises over a storm. Winds elsewhere can exceed 2,000 km/h.']
};
export const aurora={
 mercury:'Particles can strike surface minerals and trigger X-ray fluorescence. The thin exosphere cannot sustain an Earth-like visible curtain.',
 venus:'Solar particles can excite oxygen in the upper atmosphere. With no internal dipole the glow need not form a polar oval.',
 earth:'Oxygen emits green near 110 km and red higher up. Nitrogen adds blue and violet near the lower edge.',
 mars:'Localized crustal fields guide particles into patches. MAVEN also detects diffuse ultraviolet auroras during solar events.',
 jupiter:'Rotation and plasma from Io power strong ultraviolet ovals. A separate bright footprint follows Io’s magnetic connection.',
 saturn:'Solar wind and rotating plasma energize polar hydrogen. Much of the emission is ultraviolet.',
 uranus:'Hubble detected ultraviolet spots far from the rotation poles. The offset magnetic axis sweeps through a wide arc.',
 neptune:'Webb identified infrared emission from H₃⁺ at unexpected latitudes. The tilted field shifts particle precipitation away from geographic poles.'
};
