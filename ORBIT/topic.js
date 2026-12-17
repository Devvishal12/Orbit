import {bodies} from './data.js';
import {additionalJourneys} from './lab-missions.js';

const page=document.body.dataset.topic;
const entries=document.querySelector('#entries');
function card(label,title,href,image){
  const link=document.createElement('a');
  link.href=href;
  if(image){
    const img=new Image();
    img.alt='';img.loading='lazy';img.src='assets/'+image+'.webp';
    link.append(img);
  }
  const small=document.createElement('small'),name=document.createElement('strong');
  small.textContent=label;name.textContent=title;
  link.append(small,name);entries.append(link);
}
const categories={planets:['Planets'],moons:['Moons'],'asteroids-comets':['Asteroids','Comets']};
for(const body of bodies.filter(b=>categories[page]?.includes(b.category))){
  card(body.type,body.name,'solar-system.html?body='+body.id+'#explore',body.id);
}
if(page==='sun'){
  card('01 / Star','Solar layers','solar-system.html#sun','sun');
  card('02 / Forecasts','Space weather','space-weather.html','earth');
  card('03 / Spacecraft','Solar missions','https://science.nasa.gov/sun/missions/','mercury');
}
if(page==='missions'){
  for(const [name,world] of [['Voyager 2','neptune'],['New Horizons','pluto'],['Chandrayaan-3','moon']]){
    card('Space Lab',name,'solar-system.html?mission='+encodeURIComponent(name)+'#space-lab',world);
  }
  for(const trip of additionalJourneys){
    card(trip.stops[0][0],trip.name,'solar-system.html?mission='+encodeURIComponent(trip.name)+'#space-lab',trip.stops.at(-1).at(-1));
  }
}
if(page==='time-machine'){
  for(const [mode,label,image] of [['live','Live now','earth'],['date','Choose a date','mars'],['timeline','Time-lapse','saturn'],['demo','Demo motion','jupiter']]){
    card('Orbit map',label,'solar-system.html?mode='+mode+'#system',image);
  }
}
if(page==='satellites'||page==='space-weather'){
  const iss=page==='satellites';
  const article=document.createElement('article'),value=document.createElement('p');
  article.textContent=iss?'International Space Station · Where the ISS at?':'GOES X-ray flux · NOAA';
  value.id=iss?'iss':'solar';value.textContent='Connecting…';value.setAttribute('role','status');
  article.append(value);entries.className='tiles';entries.append(article);
  import('./observations.js').catch(()=>value.textContent='Feed unavailable');
}
