const bulletin = code => 'https://www.lpi.usra.edu/meteor/metbull.php?code=' + code;

export const meteorites = [
  {
    id: 'Allende', name: 'Allende', category: 'meteorite', type: 'CV3 carbonaceous chondrite',
    description: 'Fragments fell near Pueblito de Allende, Chihuahua, Mexico, in 1969. Calcium–aluminum-rich inclusions in Allende preserve some of the oldest solids to have condensed in the young Solar System.',
    facts: { 'Observed fall': '8 February 1969', 'Location': 'Chihuahua, Mexico', 'Class': 'CV3 carbonaceous chondrite' },
    significance: 'The meteorite contains chondrules and calcium–aluminum-rich inclusions embedded in a dark matrix. Laboratory measurements of the inclusions help date early Solar System events.',
    source: bulletin(2278),
  },
  {
    id: 'Murchison', name: 'Murchison', category: 'meteorite', type: 'CM2 carbonaceous chondrite',
    description: 'Murchison fell in Victoria, Australia, in 1969. Its water-altered minerals and diverse organic compounds preserve evidence of chemical processes on a small parent body.',
    facts: { 'Observed fall': '28 September 1969', 'Location': 'Victoria, Australia', 'Class': 'CM2 carbonaceous chondrite' },
    significance: 'Researchers have found amino acids and presolar grains in Murchison. These findings document organic chemistry and older stellar material incorporated into Solar System solids.',
    source: bulletin(16875),
  },
  {
    id: 'Hoba', name: 'Hoba', category: 'meteorite', type: 'IVB iron meteorite',
    description: 'Found near Grootfontein, Namibia, Hoba is the largest known intact meteorite on Earth. Its fall was not observed.',
    facts: { 'Found': '1920', 'Location': 'Otjozondjupa, Namibia', 'Class': 'IVB iron', 'Approximate mass': '60 metric tonnes' },
    significance: 'The iron–nickel alloy records metal segregation and cooling inside an early parent body.',
    source: bulletin(11890),
  },
  {
    id: 'Chelyabinsk', name: 'Chelyabinsk', category: 'meteorite', type: 'LL5 ordinary chondrite',
    description: 'A small asteroid broke apart above Russia’s Chelyabinsk region in 2013. The airburst generated a shock wave that damaged buildings, and surviving pieces were recovered on the ground.',
    facts: { 'Observed fall': '15 February 2013', 'Location': 'Chelyabinsk Oblast, Russia', 'Class': 'LL5 ordinary chondrite' },
    significance: 'Camera recordings helped reconstruct the entry trajectory. Recovered fragments preserve shock features from impacts that occurred before the atmospheric entry.',
    source: bulletin(57165),
  },
];
