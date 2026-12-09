const nasa = 'https://science.nasa.gov/mission/';
const launch = ['Launch', 'प्रक्षेपण'];
const orbit = ['Orbit insertion', 'कक्षा में प्रवेश'];
const land = ['Landing', 'लैंडिंग'];
const flyby = ['Flyby', 'पास से गुज़रा'];

function journey(name, source, date, destination, label, milestones) {
  const stops = [[date, 'Earth', ...launch, [-.82,.36,.25], 'earth']];
  for (const [index, [day, event]] of milestones.entries()) {
    const progress = (index + 1) / milestones.length;
    stops.push([day, label, ...event, [-.82 + progress * 1.62, index % 2 ? .22 : -.28, index % 2 ? .3 : -.18], destination]);
  }
  return {name, href: source.startsWith('https://') ? source : nasa + source + '/', stops};
}

export const additionalJourneys = [
  journey('Viking 1','viking','1975-08-20','mars','Mars',[['1976-06-19',orbit],['1976-07-20',land]]),
  journey('Mars Reconnaissance Orbiter','mars-reconnaissance-orbiter','2005-08-12','mars','Mars',[['2006-03-10',orbit]]),
  journey('Curiosity','msl-curiosity','2011-11-26','mars','Mars',[['2012-08-06',land]]),
  journey('Mangalyaan (Mars Orbiter Mission)','https://www.isro.gov.in/MarsOrbiterMissionSpacecraft.html','2013-11-05','mars','Mars',[['2014-09-24',orbit]]),
  journey('MAVEN','maven','2013-11-18','mars','Mars',[['2014-09-22',orbit]]),
  journey('InSight','insight','2018-05-05','mars','Mars',[['2018-11-26',land]]),
  journey('Perseverance and Ingenuity','mars-2020-perseverance','2020-07-30','mars','Mars',[['2021-02-18',land],['2021-04-19',['Ingenuity first flight','इंजेन्युइटी की पहली उड़ान']]]),
  journey('Mariner 10','mariner-10','1973-11-03','mercury','Mercury',[['1974-03-29',flyby],['1974-09-21',flyby],['1975-03-16',flyby]]),
  journey('MESSENGER','messenger','2004-08-03','mercury','Mercury',[['2008-01-14',flyby],['2011-03-18',orbit]]),
  journey('Magellan','magellan','1989-05-04','venus','Venus',[['1990-08-10',orbit]]),
  journey('Venus Express','venus-express','2005-11-09','venus','Venus',[['2006-04-11',orbit]]),
  journey('Terra','terra','1999-12-18','earth','Earth',[['2000-02-24',['First science data','पहला वैज्ञानिक डेटा']]]),
  journey('Galileo','galileo','1989-10-18','jupiter','Jupiter',[['1995-12-07',orbit]]),
  journey('Juno','juno','2011-08-05','jupiter','Jupiter',[['2016-07-05',orbit]]),
  journey('Cassini–Huygens','cassini','1997-10-15','saturn','Saturn',[['2004-07-01',orbit]])
];
