const $=id=>document.getElementById(id);
const ist=t=>new Date(t).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'})+' IST';
function node(parent,tag,text,cls){
 const child=document.createElement(tag);child.textContent=text||'';
 if(cls)child.className=cls;
 parent.append(child);return child;
}
function link(parent,name,url){node(parent,'a',name+' ↗').href=url}
function openPerson(id){
 $('nation').value='';$('personView').selectedIndex=0;
 $('personQuery').value=id;$('personQuery').dispatchEvent(new Event('input'));
 $('personQuery').scrollIntoView({block:'center'});
}

const costs=[
 // Name, project USD millions, flight mass, launch, encounter, travel reference, source
 ['Mars 2020 · Perseverance',2700,'3,965 kg · launch stack','2020-07-30','2021-02-18','Mars landing · about 472 million km flown','perseverance'],
 ['New Horizons',780.6,'478 kg · spacecraft','2006-01-19','2015-07-14','Pluto flyby · about 4.8 billion km flown','new-horizons'],
 ['OSIRIS-REx',1020,'2,110 kg · including return capsule','2016-09-08','2018-12-03','Bennu arrival · about 2.2 billion km flown','osiris-rex'],
 ['DART',324.5,'610 kg · spacecraft','2021-11-24','2022-09-26','Dimorphos impact · about 11 million km from Earth at impact, not path length','dart']
];
let exchange;
const converters=[0,1].map(i=>{
 const pane=node($('comparison'),'article','','sheet');
 const pick=node(pane,'select');pick.setAttribute('aria-label','Mission '+(i+1));
 costs.forEach(([name],j)=>pick.add(new Option(name,j)));pick.selectedIndex=i;
 const detail=node(pane,'div');
 function paint(){
   const [,usd,mass,start,end,path,source]=costs[pick.selectedIndex];
   detail.replaceChildren();
   node(detail,'output','$'+usd.toLocaleString('en-US')+' million');
   node(detail,'div','','bar').style.width=100*usd/2700+'%';
   if(exchange)node(detail,'strong','≈ ₹'+Math.round(usd*exchange.rate/10).toLocaleString('en-IN')+' crore');
   node(detail,'p',mass);
   node(detail,'p',start+' → '+end+' · '+Math.round((Date.parse(end)-Date.parse(start))/86400000)+' days');
   node(detail,'p',path);
   link(detail,'Project budget','https://www.planetary.org/space-policy/cost-of-'+source);
 }
 pick.onchange=paint;paint();return paint;
});

let launches=[],ranges=[];
function clock(){
 const now=Date.now(),next=launches.find(r=>Date.parse(r[1])>now);
 if(next){
   const s=Math.ceil((Date.parse(next[1])-now)/1000);
   $('launchClock').textContent=next[0]+' · '+(next[3]==='Minute'||next[3]==='Second'?
     'T− '+Math.floor(s/86400)+'d '+Math.floor(s/3600)%24+'h '+Math.floor(s/60)%60+'m '+s%60+'s':'Tentative window · '+ist(next[1]));
 }else $('launchClock').textContent='Awaiting the next launch window';
 for(const {day,au,out} of ranges){
   const t=(now-Date.parse(day))/86400000;
   if(t<0||t>1){out.textContent='Waiting for today’s prediction';continue}
   const km=(au[0]+(au[1]-au[0])*t)*149597870.7,minutes=Math.round(km/299792.458/60);
   out.textContent=Math.round(km).toLocaleString('en-IN')+' km · '+Math.floor(minutes/60)+' h '+minutes%60+' min';
 }
}
const panels={
 station(data,checked){
   $('stationStories').replaceChildren();
   $('stationStamp').textContent='NASA · Checked '+ist(checked)+' · Refreshes every 10 minutes';
   for(const {date,title,href,summary} of data){
     const story=node($('stationStories'),'article','','sheet');
     node(story,'small',ist(date));link(story,title,href);
     if(summary)node(story,'p',summary);
   }
 },
 launch(data,checked){
   launches=data;$('launchList').replaceChildren();
   node($('launchList'),'small','Checked '+ist(checked));
   for(const [name,date,status,precision] of data.slice(0,5)){
     const p=node($('launchList'),'p');node(p,'strong',name);node(p,'br');p.append(ist(date)+' · '+status+' · '+(precision||'Approximate'));
   }
   clock();
 },
 voyager(data){
   $('signals').replaceChildren();
   ranges=data.map(row=>{
     node($('signals'),'small','Voyager '+(-row.id-30)+' · '+row.day+' UTC');
     return {...row,out:node($('signals'),'output')};
   });clock();
 },
 fx(data){
   exchange=data;$('exchange').textContent='USD 1 ≈ ₹'+data.rate.toFixed(2)+' · '+ist(data.date);
   converters.forEach(fn=>fn());
 },
 news(data,checked){
   $('reports').replaceChildren();
   $('reportStamp').textContent='Checked '+ist(checked)+' · Agency publication dates';
   for(const item of data){
     const card=node($('reports'),'article','','sheet');
     node(card,'small',item.name+' · '+new Date(item.date).toLocaleDateString('en-IN',{dateStyle:'medium',timeZone:'UTC'}));
     link(card,item.title,item.href);
   }
 }
};
const deadlines={};
async function update(){
 if(document.hidden)return;
 for(const feed of Object.keys(panels)){
   if(deadlines[feed]>Date.now())continue;
   deadlines[feed]=Date.now()+({station:10,launch:10,voyager:60,news:30,fx:360})[feed]*60000;
   try{
     const res=await fetch('/api/flight-desk?feed='+feed,{signal:AbortSignal.timeout(18000)});
     if(!res.ok)throw Error();
     const {data,checked}=await res.json();panels[feed](data,checked);
   }catch{
     deadlines[feed]=Date.now()+120000;
     const host=$(({station:'stationStamp',launch:'launchList',voyager:'signals',news:'reportStamp',fx:'exchange'})[feed]);
     if(!host.childElementCount)host.textContent='Feed delayed · retrying automatically';
   }
 }
}
update();setInterval(update,60000);document.addEventListener('visibilitychange',update);
setInterval(()=>{if(!document.hidden)clock()},1000);
const fleet=[
 ['Parker Solar Probe','Solar orbit · coronal plasma','parker-solar-probe',-96],
 ['Europa Clipper','Cruise toward Jupiter · Europa investigation','europa-clipper',-159],
 ['Lucy','Asteroid encounters · Trojan populations','lucy',-49],
 ['New Horizons','Outer solar system · Kuiper Belt','new-horizons',-98],
 ['OSIRIS-APEX','Cruise toward asteroid Apophis','osiris-apex',-64]
];
const guide=$('activeGuide'),targetPick=node(guide,'select');
targetPick.setAttribute('aria-label','Spacecraft distance from Earth');
fleet.forEach(([name],i)=>targetPick.add(new Option(name,i)));
const targetText=node(guide,'p'),rangeText=node(guide,'output'),targetLink=node(guide,'a');
let request=0;
async function locate(){
 const token=++request;
 const [name,target,path,id]=fleet[targetPick.selectedIndex];
 targetText.textContent=target;targetLink.href='https://science.nasa.gov/mission/'+path+'/';
 targetLink.textContent=name+' · NASA ↗';
 rangeText.textContent='Checking JPL…';
 try{
   const response=await fetch('/api/flight-desk?feed='+id,{signal:AbortSignal.timeout(12000)});
   const {data}=await response.json();
   if(token!==request)return;
   const fraction=(Date.now()-Date.parse(data.day))/86400000;
   if(!(fraction>=0&&fraction<=1))throw Error();
   const km=(data.au[0]+fraction*(data.au[1]-data.au[0]))*149597870.7;
   rangeText.textContent='≈ '+Math.round(km).toLocaleString('en-IN')+' km from Earth · '+ist(Date.now());
 }catch{if(token===request)rangeText.textContent='Range unavailable. See the mission page.'}
}
targetPick.onchange=locate;
new IntersectionObserver(([entry],observer)=>{
 if(entry.isIntersecting){observer.disconnect();locate();setInterval(()=>{if(!document.hidden)locate()},3600000)}
}).observe(guide);

const portraits=[
 ['Kalpana Chawla',373,'NASA','Aerospace engineering · University of Colorado Boulder, PhD','Born in Karnal, she flew on STS-87 and STS-107. Her work included microgravity research. She died with the Columbia crew during reentry in 2003.'],
 ['Rakesh Sharma',145,'Subhav Sharma','National Defence Academy · Indian Air Force test pilot','In 1984, Soyuz T-11 carried the first Indian citizen in space to Salyut 7. Sharma worked on Earth photography and human adaptation.'],
 ['Shubhanshu Shukla',742,'Prime Minister’s Office, India · GODL-India','National Defence Academy · Indian Air Force test pilot','As pilot of Axiom Mission 4 in 2025, he became the first Indian citizen to visit the ISS and performed Indian microgravity experiments.'],
 ['Sunita Williams',460,'NASA','US Naval Academy · physical science. Florida Institute of Technology · engineering management','A naval helicopter pilot and test pilot, Williams commanded the ISS and carried out maintenance spacewalks. Her third flight began aboard Starliner and returned on Dragon.'],
 ['Neil Armstrong',30,'NASA','Purdue University · aeronautical engineering','Armstrong commanded Gemini 8 during the first docking of two spacecraft in orbit. As Apollo 11 commander he made the first human steps on the Moon.'],
 ['Peggy Whitson',426,'NASA / Joel Kowsky','Rice University · biochemistry, PhD','Whitson became the first woman to command the ISS, then led private astronaut missions including Axiom Mission 4.']
];
const photos=[
 "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9c/Kalpana_Chawla%2C_NASA_photo_portrait_in_orange_suit.jpg/330px-Kalpana_Chawla%2C_NASA_photo_portrait_in_orange_suit.jpg",
 "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3a/Rakesh_Sharma.jpg/330px-Rakesh_Sharma.jpg",
 "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3a/Wing_Commander_Shubhanshu_Shukla.jpg/330px-Wing_Commander_Shubhanshu_Shukla.jpg",
 "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4e/Sunita_Williams_in_2018.jpg/330px-Sunita_Williams_in_2018.jpg",
 "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0d/Neil_Armstrong_pose.jpg/330px-Neil_Armstrong_pose.jpg",
 "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/62/Peggy_Whitson_Friday_at_the_Smithsonian%27s_National_Air_and_Space_Museum_on_March_2%2C_2018_%28cropped%29.jpg/330px-Peggy_Whitson_Friday_at_the_Smithsonian%27s_National_Air_and_Space_Museum_on_March_2%2C_2018_%28cropped%29.jpg"
];
function person(id){openPerson('AS-'+String(id).padStart(5,'0'))}
function show(i){
 const [name,id,by,study,bio]=portraits[i];
 [...$('portraitMenu').children].forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
 $('face').src=photos[i];$('face').alt=name;
 $('credit').textContent=by+' ↗';$('credit').href='https://commons.wikimedia.org/wiki/File:'+photos[i].split('/').at(-2);
 $('portraitTag').textContent='SELECTED BIOGRAPHY / 0'+(i+1);
 $('personTitle').textContent=name;$('education').textContent=study;$('career').textContent=bio;
 $('fullPerson').onclick=()=>person(id);
 $('biography').href='https://en.wikipedia.org/wiki/'+name.replaceAll(' ','_');
}
portraits.forEach(([name],i)=>node($('portraitMenu'),'button',name).onclick=()=>show(i));show(0);
for(const [id,name,record] of [[214,'Valeri Polyakov','Longest single stay · nearly 438 days on Mir, 1994–95'],[482,'Oleg Kononenko','Cumulative time · more than 1,110 days over five flights'],[212,'Anatoly Solovyev','Most spacewalks · 16, totaling over 82 hours'],[14,'Valentina Tereshkova','First woman in space · Vostok 6, 1963']]){
 const p=node($('recordHolders'),'p');node(p,'button',name).onclick=()=>person(id);p.append(' '+record);
}
for(const [date,name,crew,story] of [
 ['27 Jan 1967','Apollo 1','Gus Grissom, Ed White, Roger Chaffee','A cabin fire during a ground test led to major changes in hatch design, materials and procedures.'],
 ['24 Apr 1967','Soyuz 1','Vladimir Komarov','Failure of the parachute system prevented a safe landing.'],
 ['30 Jun 1971','Soyuz 11','Georgy Dobrovolsky, Vladislav Volkov, Viktor Patsayev','Cabin pressure was lost during return from Salyut 1. Subsequent crews wore pressure suits for critical phases.'],
 ['28 Jan 1986','Challenger','Francis Scobee, Michael Smith, Judith Resnik, Ellison Onizuka, Ronald McNair, Gregory Jarvis, Christa McAuliffe','A solid rocket booster joint failed during ascent. The investigation also exposed failures in launch decision-making.'],
 ['1 Feb 2003','Columbia','Rick Husband, William McCool, Michael Anderson, Kalpana Chawla, David Brown, Laurel Clark, Ilan Ramon','Foam damaged the left wing during launch. During reentry hot gas entered through the damaged thermal protection.']
]){
 const d=node($('memorialList'),'details');
 node(d,'summary',date+' · '+name);node(d,'strong',crew);node(d,'p',story);
}

const world=[
 [1957,'Sputnik 1','The first artificial Earth satellite broadcast radio pulses from orbit.'],
 [1961,'Vostok 1','Yuri Gagarin completed one orbit and returned to Earth.'],
 [1965,'Voskhod 2','Alexei Leonov stepped outside the spacecraft for the first spacewalk.'],
 [1969,'Apollo 11','Armstrong and Aldrin landed in the Sea of Tranquility while Collins orbited the Moon.'],
 [1976,'Viking 1','The lander returned images from Chryse Planitia and tested Martian soil.'],
 [1977,'Voyager launches','Two probes began the journeys that would take both into interstellar space.'],
 [1981,'STS-1','Columbia tested a reusable winged orbiter on the first shuttle flight.'],
 [1990,'Hubble','Discovery deployed the observatory. A later servicing flight corrected its optical problem.'],
 [1998,'ISS assembly','Zarya and Unity became the first two station elements.'],
 [2000,'Expedition 1','Permanent occupation of the International Space Station began.'],
 [2015,'New Horizons','The first close view of Pluto revealed glaciers and mountains.'],
 [2021,'James Webb Space Telescope','The infrared observatory launched toward the Sun–Earth L2 region.'],
 [2022,'DART','A spacecraft deliberately struck Dimorphos and changed its orbital period.'],
 [2023,'OSIRIS-REx','A capsule returned material from asteroid Bennu to Utah.'],
 [2024,'Europa Clipper','The spacecraft began its journey to study conditions on Jupiter’s icy moon.'],
 [2025,'Axiom Mission 4','The crew included India’s first ISS visitor, Shubhanshu Shukla.'],
 [2026,'Artemis II','Four astronauts flew around the Moon in Orion and returned to Earth in April.']
];
const india=[
 [1975,'Aryabhata','India’s first satellite launched from the Soviet Union. It carried experiments in X-ray astronomy, aeronomy and solar physics.'],
 [1980,'Rohini RS-1','SLV-3 placed Rohini in orbit from Sriharikota, demonstrating an Indian launch capability.'],
 [1984,'Rakesh Sharma','An Indian pilot joined a Soviet crew on Salyut 7.'],
 [1994,'PSLV-D2','PSLV successfully placed IRS-P2 into polar orbit for Earth observation.'],
 [2008,'Chandrayaan-1','The mission carried the Moon Mineralogy Mapper, which found evidence for water and hydroxyl on the lunar surface.'],
 [2013,'Mars Orbiter Mission','Mangalyaan launched on PSLV and reached Mars in September 2014.'],
 [2015,'AstroSat','A multiwavelength space observatory began monitoring ultraviolet and X-ray sources.'],
 [2019,'Chandrayaan-2','The lander was lost during descent. Its companion orbiter continued mapping the Moon.'],
 [2023,'Chandrayaan-3','Vikram landed and Pragyan explored the southern high latitudes of the Moon.'],
 [2023,'Gaganyaan TV-D1','An uncrewed abort test demonstrated crew module separation and recovery.'],
 [2024,'Aditya-L1','India’s first dedicated solar observatory entered a halo orbit near Sun–Earth L1.'],
 [2025,'SpaDeX','Two satellites demonstrated autonomous docking, a step toward assembling spacecraft in orbit.'],
 [2025,'Axiom Mission 4','Shubhanshu Shukla visited the ISS and conducted Indian experiments.'],
 ['Programme','Gaganyaan','The programme aims to demonstrate independent human spaceflight, including crew escape, life support and safe sea recovery.']
];
let events=world,timer;
function pause(){clearInterval(timer);timer=null;$('historyPlay').textContent='Play history'}
function era(i){
 const [year,name,story]=events[i];
 $('historyRange').value=i;$('yearLabel').textContent=year;$('eventName').textContent=name;$('historyText').textContent=story;
 $('previousEra').disabled=!i;$('nextEra').disabled=i===events.length-1;
 $('historySource').href=events===world?'https://www.nasa.gov/history/':year==='Programme'?'https://www.isro.gov.in/Gaganyaan.html':'https://www.isro.gov.in/SpacecraftMissions.html';
 if(i===events.length-1)pause();
}
function change(rows){
 pause();events=rows;$('historyRange').max=rows.length-1;era(0);
 $('globalEra').setAttribute('aria-pressed',rows===world);$('indiaEra').setAttribute('aria-pressed',rows===india);
}
$('indiaEra').onclick=()=>change(india);$('globalEra').onclick=()=>change(world);
$('previousEra').onclick=()=>{pause();era(+$('historyRange').value-1)};
$('nextEra').onclick=()=>{pause();era(+$('historyRange').value+1)};
$('historyRange').oninput=()=>{pause();era(+$('historyRange').value)};
$('historyPlay').onclick=()=>{
 if(timer)return pause();
 if($('nextEra').disabled)era(0);
 $('historyPlay').textContent='Pause';timer=setInterval(()=>era(+$('historyRange').value+1),5000);
};
change(world);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
