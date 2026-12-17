import {additionalJourneys} from './lab-missions.js';
const isro = 'https://www.isro.gov.in/Chandrayaan3_Details.html';
const nasa = 'https://science.nasa.gov/mission/';
const trips = [
  {name:'Voyager 2', href:nasa+'voyager/', stops:[
    ['1977-08-20','Earth','Launch','प्रक्षेपण',[-.9,.3,.25],'earth'],
    ['1979-07-09','Jupiter','Jupiter flyby','बृहस्पति के पास से गुज़रा',[-.58,-.1,-.2],'jupiter'],
    ['1981-08-26','Saturn','Saturn flyby','शनि के पास से गुज़रा',[-.15,.27,.17],'saturn'],
    ['1986-01-24','Uranus','Uranus flyby','अरुण के पास से गुज़रा',[.3,-.35,-.07],'uranus'],
    ['1989-08-25','Neptune','Neptune flyby','वरुण के पास से गुज़रा',[.82,.21,-.3],'neptune']]},
  {name:'New Horizons', href:nasa+'new-horizons/', stops:[
    ['2006-01-19','Earth','Launch','प्रक्षेपण',[-.8,.4,.35],'earth'],
    ['2007-02-28','Jupiter','Gravity assist','बृहस्पति से गुरुत्वीय सहायता',[-.3,-.19,-.18],'jupiter'],
    ['2015-07-14','Pluto','Pluto flyby','प्लूटो के पास से गुज़रा',[.4,.28,-.2],'pluto'],
    ['2019-01-01','Arrokoth','Arrokoth flyby','अरोकॉथ के पास से गुज़रा',[.85,-.34,.1],null]]},
  {name:'Chandrayaan-3', href:isro, stops:[
    ['2023-07-14','Earth','Launch','प्रक्षेपण',[-.82,.42,.05],'earth'],
    ['2023-08-05','Moon','Lunar orbit insertion','चंद्र कक्षा में प्रवेश',[.33,.37,-.3],'moon'],
    ['2023-08-17','Vikram','Lander separates','लैंडर अलग हुआ',[.72,-.35,.25],null],
    ['2023-08-23','Moon','Vikram soft landing','विक्रम की सॉफ्ट लैंडिंग',[.38,-.08,-.05],'moon']]}
];
trips.push(...additionalJourneys);

const goals=[
 'Voyager 2 used planetary gravity assists to visit four giant planets. It remains the only spacecraft to have flown past Uranus and Neptune.',
 'Jupiter’s gravity helped New Horizons reach Pluto. Its images revealed mountains of water ice and a vast plain of nitrogen ice.',
 'India’s Vikram lander touched down in the Moon’s southern high latitudes. The Pragyan rover then measured the chemistry of the lunar soil.',
 'Viking 1 photographed the Martian surface and tested soil for signs of biological activity.',
 'High-resolution images reveal layered deposits, new impact craters and possible rover landing sites.',
 'Curiosity found evidence that ancient lakes in Gale crater once offered conditions suitable for microbial life.',
 'India’s first Mars mission demonstrated interplanetary navigation and photographed the planet with its Mars Colour Camera.',
 'MAVEN investigated how the solar wind strips gases from the Martian upper atmosphere.',
 'InSight recorded marsquakes to investigate the crust, mantle and core.',
 'Perseverance collected rock samples in Jezero crater. Ingenuity made the first powered, controlled flight on another planet.',
 'Mariner 10 used Venus to redirect its flight toward Mercury and discovered a magnetic field around the small planet.',
 'The first spacecraft to orbit Mercury mapped its chemistry and found evidence for polar ice.',
 'Radar pierced the clouds of Venus to map volcanic plains and mountains.',
 'ESA’s Venus Express studied the planet’s clouds, fast winds and escaping atmosphere.',
 'Terra combines five instruments to observe how land, oceans, atmosphere and ice interact.',
 'Galileo released an atmospheric probe into Jupiter and gathered evidence of an ocean beneath Europa’s ice.',
 'Juno uses gravity and magnetic measurements to probe beneath Jupiter’s cloud bands.',
 'Cassini explored Saturn’s rings and moons. The Huygens probe descended through Titan’s atmosphere to its surface.'
];
const get=id=>document.getElementById(id);
const selector=get('flight'),play=get('replay'),photo=get('target-photo');
const cards=[...get('entries').children];
const records=trips.map((trip,i)=>({...trip,goal:goals[i],card:cards[i],worlds:[...new Set(trip.stops.slice(1).map(s=>s[1]).filter(w=>w!=='Vikram'))]}));
records.forEach(({name},i)=>selector.add(new Option(name,i)));
let selected,step=0,hindi=false,timer;
function pause(){
 clearInterval(timer);timer=null;play.textContent='Play timeline';
}
function show(index){
 step=index;
 const [date,world,en,hi,,asset]=selected.stops[index];
 const image=asset||(world==="Vikram"?"lab/vikram":null);
 photo.hidden=!image;
 get("kuiper").hidden=!!image;
 photo.style.display=image?'block':'none';
 if(image){photo.src='assets/'+image+'.webp';photo.alt=world}
 get('event-label').textContent=world+' · '+(hindi?hi:en)+' · '+Math.round((Date.parse(date)-Date.parse(selected.stops[0][0]))/86400000)+' days from launch';
 [...get('stops').children].forEach((button,i)=>button.setAttribute('aria-pressed',i===step));
}
function select(index=0){
 pause();selected=records[selector.value];
 get('flight-name').textContent=selected.name;
 get('objective').textContent=selected.goal;
 get('journey').href=selected.card.href;get('source').href=selected.href;
 get('stops').replaceChildren();
 selected.stops.forEach(([date,world,en,hi],i)=>{
   const btn=document.createElement('button');
   btn.textContent=date+' · '+world+' / '+(hindi?hi:en);
   btn.onclick=()=>{pause();show(i)};
   get('stops').append(btn);
 });
 show(index);
}
selector.value=2;select(3);
selector.onchange=()=>select();
get('language').onclick=()=>{hindi=!hindi;get('language').textContent=hindi?'English':'हिंदी';select(step)};
play.onclick=()=>{
 if(timer)return pause();
 if(step===selected.stops.length-1)show(0);
 play.textContent='Pause';
 timer=setInterval(()=>{show(step+1);if(step===selected.stops.length-1)pause()},3200);
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
get('flight-log').hidden=false;
const filter=get('world-filter'),search=get('find-mission'),order=get('order');
[...new Set(records.flatMap(r=>r.worlds))].sort().forEach(w=>filter.add(new Option(w,w)));
function update(){
 let count=0;
 const query=search.value.trim().toLowerCase();
 const sorted=[...records].sort((a,b)=>order.value*a.stops[0][0].localeCompare(b.stops[0][0]));
 for(const {worlds,name,card} of sorted){
   card.hidden=!!((filter.value&&!worlds.includes(filter.value))||![name,...worlds].join(' ').toLowerCase().includes(query));
   if(!card.hidden)count++;
   get('entries').append(card);
 }
 get('matches-count').textContent=count?count+' of '+records.length+' missions · Select a card to open Space Lab':'No match. Try another destination or clear the search.';
}
filter.onchange=order.onchange=search.oninput=update;update();
