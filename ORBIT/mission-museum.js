// Archive data are positional snapshots of GCAT and Human Spaceflight Lists.
// Normalise text only for search, preserving source spelling in the profiles.
const $=id=>document.getElementById(id);
const norm=s=>String(s).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\d]/gu,'');
const matches=(q,s)=>q.trim().split(/\s+/).every(word=>s.includes(norm(word)));
const load=async url=>{
 const response=await fetch(url,{signal:AbortSignal.timeout(25000)});
 if(!response.ok)throw Error('Unavailable');
 return response.json();
};
function el(parent,tag,text,cls){
 const node=document.createElement(tag);
 if(cls)node.className=cls;
 if(text!=null)node.textContent=text;
 parent.append(node);return node;
}
function link(parent,title,url){
 const a=el(parent,'a',title+' ↗');a.href=url;return a;
}
function button(parent,text,action){
 const b=el(parent,'button',text);b.onclick=action;return b;
}
function fields(parent,rows){
 const dl=el(parent,'dl');
 for(const [key,value] of rows)if(value){el(dl,'dt',key);el(dl,'dd',value)}
}
function heading(parent,kicker,title){
 el(parent,'small',kicker);el(parent,'h3',title);
}
const dates=new Map();
function date(s){
 if(!dates.has(s)){
   const [year,month,day]=s.replace(/\?/g,'').split(/\s+/);
   dates.set(s,Date.UTC(+year,Math.max(0,'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').indexOf(month)),Number(day)||1)||0);
 }
 return dates.get(s);
}
function duration(value){
 const parts=value.replace('*','').split(':');
 return parts.map((v,i)=>v+['d','h','m','s'][i]).join(' ')+(value.includes('*')?' *':'');
}
// Render one profile and a short page of choices at a time.
function shelf(container,items,label,profile,preferred){
 const host=$(container);host.replaceChildren();
 if(!items.length){el(host,'p','No matches. Clear the search or choose a different filter.');return}
 const section=el(host,'div',null,'shelf'),left=el(section,'div'),book=el(section,'article',null,'book');
 const count=el(left,'small'),list=el(left,'div',null,'list'),paging=el(left,'div',null,'paging');
 const limit=18;
 let start=Math.max(0,items.indexOf(preferred));
 const prev=button(paging,'← Previous',()=>{start=Math.max(0,start-limit);page()});
 const next=button(paging,'Next →',()=>{start+=limit;page()});
 function choose(item,b,focus){
   for(const node of list.children)node.setAttribute('aria-pressed',node===b);
   book.replaceChildren();profile(book,item);book.scrollTop=0;
   if(focus&&matchMedia('(max-width:780px)').matches)book.scrollIntoView({block:'start'});
 }
 function page(){
   list.replaceChildren();
   const subset=items.slice(start,start+limit);
   count.textContent=(start+1)+'–'+(start+subset.length)+' / '+items.length.toLocaleString('en-IN')+' records';
   for(const item of subset){
     const [name,caption]=label(item);
     const b=button(list,name,()=>choose(item,b,true));el(b,'span',caption);
   }
   list.scrollTop=0;
   prev.disabled=!start;next.disabled=start+limit>=items.length;
   paging.hidden=items.length<=limit;paging.style.display=paging.hidden?'none':'flex';
   choose(subset[0],list.firstChild,false);
 }
 page();
}
function dossier(parent,id){
 if(!/^\d{4}-\d{3}[A-Z]{1,3}$/.test(id))return;
 const details=el(parent,'details');
 el(details,'summary','NASA archive · read mission history');
 const copy=el(details,'p','Checking NASA’s catalog…','narrative');
 link(details,'NASA NSSDCA · '+id,'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id='+id);
 details.ontoggle=async()=>{
   if(!details.open||details.dataset.ready)return;
   details.dataset.ready='yes';
   try{
     const data=await load('/api/mission-record?id='+id);
     copy.textContent=[data.facts,data.description].filter(Boolean).join('\n\n');
   }catch{
     copy.textContent='No text available here. Check the catalog link for this identifier.';
     delete details.dataset.ready;
   }
 };
}
const events={OI:'Orbit insertion',EN:'Encounter',L:'Landing',AL:'Attached during landing',REL:'Release',DEP:'Deployment',TX:'Transmission ends',O:'Orbit',R:'Reentry',DK:'Docking',UDK:'Undocking',EO:'Departure',D:'Decay',N:'Lost contact'};
const featured=['1977-076','2006-001','2023-098','1975-075','2005-029','2011-070','2013-060','2013-063','2018-042','2020-052','1973-085','2004-030','1989-033','2005-045','1999-068','1989-084','2011-040','1997-061'];
const timelineName=tag=>$('flight').options[featured.indexOf(tag)]?.text||'';
const scienceNotes={
 '2023-098':[
 'The propulsion module carried SHAPE to study the spectrum and polarization of light from Earth. The mission tested autonomous navigation and a controlled descent near the lunar south pole.',
 'Vikram carried ChaSTE to measure temperatures below the surface, ILSA to detect vibrations and a Langmuir probe for near-surface plasma. A passive laser reflector supports ranging.',
 'Pragyan used a laser spectrometer and an alpha-particle X-ray spectrometer. Measurements confirmed sulphur in the south polar region. The lander and rover entered sleep in September 2023.'
 ],
 '2019-042':[
 'The orbiter, Vikram lander and Pragyan rover launched together on 22 July 2019. The orbiter used cameras, radar and spectrometers to investigate lunar topography, minerals and water.',
 'The lander separated before its September descent. The rover was carried inside Vikram and could not deploy. A successful orbiter and a failed landing are recorded separately.'
 ],
 '2013-060':[
 'After launch on a PSLV, a series of Earth orbits raised the spacecraft’s apogee. The main engine placed it in Mars orbit on 24 September 2014.',
 'The Mars Colour Camera, Thermal Infrared Imaging Spectrometer and Methane Sensor for Mars studied the planet remotely. The Lyman Alpha Photometer and MENCA investigated the upper atmosphere.'
 ]
};
const missions={
 '2023-098':['Chandrayaan-3','ISRO launched 3,900 kg on LVM3. The 2,148 kg propulsion module carried a 1,752 kg lander module including the 26 kg Pragyan rover. Vikram touched down on 23 August 2023. The rover used LIBS and APXS to investigate elements in the soil. The 1,726 kg lander-only figure below is calculated by subtraction.','https://www.isro.gov.in/Chandrayaan3_Details.html'],
 '2019-042':['Chandrayaan-2','The orbiter reached lunar orbit. Contact with Vikram was lost during descent and the lander and rover were lost. The orbiter continued its separate science mission.','https://www.isro.gov.in/Chandrayaan2.html'],
 '2013-060':['Mangalyaan','India’s first interplanetary spacecraft reached Mars on 24 September 2014. Its five instruments included a colour camera and a methane sensor. A long eclipse in 2022 preceded the loss of communications.','https://www.isro.gov.in/MarsOrbiterMissionSpacecraft.html'],
 '1977-076':['Voyager 2','Gravity assists carried Voyager 2 past Jupiter, Saturn, Uranus and Neptune. It discovered active geysers on Triton and crossed the heliopause in 2018.','https://science.nasa.gov/mission/voyager/voyager-2/'],
 '1969-059':['Apollo 11','Neil Armstrong and Buzz Aldrin landed in Eagle while Michael Collins remained in lunar orbit in Columbia. The crew returned lunar samples to Earth on 24 July 1969.','https://www.nasa.gov/mission/apollo-11/']
};
function craftCard(box,r){
 const [name,launch,id,worlds,owner,state,mass,dry,total,program,category,result,comment,maker,bus,motor,key,tag,alias,phases,end]=r;
 heading(box,launch+' · '+worlds.join(' / '),name);
 const feature=missions[tag];
 if(feature){el(box,'p',feature[1]);link(box,feature[0],feature[2])}
 if(comment)el(box,'p',comment);
 if(key.startsWith('F'))el(box,'p','Launch failure · the intended destination was not reached.');
 fields(box,[['Object mass',mass?mass+' kg':'Unreported'],['Dry mass',dry&&dry+' kg'],['Attached total',total&&total+' kg'],['Launch ID',id],['Other name',alias!==name&&alias],['Operator / state',[owner,state].filter(Boolean).join(' · ')],['Programme',program],['Manufacturer',maker],['Bus / engine',[bus,motor].filter(Boolean).join(' · ')],['Record',key+' · '+category],['Early operations',({S:'Success',F:'Failure',U:'Uncertain',N:'No test'})[result]],['Catalog operations end',end&&end!=='*'&&end]]);
 if(scienceNotes[tag]){
   const science=el(box,'details');el(science,'summary','ISRO · instruments and mission history');
   for(const text of scienceNotes[tag])el(science,'p',text);
 }else dossier(box,id);
 if(timelineName(tag)){
   button(box,'Play through '+timelineName(tag)+' ↑',()=>{
     $('flight').selectedIndex=featured.indexOf(tag);
     $('flight').dispatchEvent(new Event('change'));
     $('flight-log').scrollIntoView({block:'start'});
     $('replay').click();
   });
 }
 if(phases.length){
   const timeline=el(box,'details');timeline.open=true;
   el(timeline,'summary','Encounter & surface log ('+phases.length+')');
   for(const [world,from,to,code,site,lon,lat] of phases){
     const line=el(timeline,'p');
     el(line,'strong',world+' · '+(site===undefined?events[code]||'Phase '+code:code));
     el(line,'br');line.append([from,to].filter(Boolean).join(' → '));
     if(site||lon||lat)el(line,'span',' · '+[site,lon,lat].filter(Boolean).join(' '));
   }
 }
}
async function register(){
 const catalog=await load('planet-register.json');
 const select=$('worlds'),q=$('craftQuery'),sort=$('sortYear');
 const earth='Earth / launch';
 const labels=[...new Set(catalog.flatMap(r=>r[3]))].sort();
 for(const w of [...labels,earth])select.add(new Option(w,w));
 const shortcuts=['Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto','Sun',earth];
 for(const w of shortcuts)button($('destinations'),w,()=>{select.value=w;q.value='';update()});
 let earthData,revision=0;
 const indexed=new WeakMap();
 function profile(parent,item){
   const world=select.value||item[3][0];
   if(shortcuts.includes(world)&&world!==earth){
     const img=el(parent,'img');img.alt=world;img.className='world-icon';
     img.onerror=()=>img.remove();img.src='assets/'+world.toLowerCase()+'.webp';
   }
   craftCard(parent,item);
   if(!item[17])return;
   const others=(world===earth?[]:catalog).filter(r=>r!==item&&r[17]===item[17]);
   if(others.length){
     const panel=el(parent,'details');panel.open=true;
     el(panel,'summary','Same launch · '+item[17]);
     for(const other of others)button(panel,other[0],()=>{
       parent.replaceChildren();profile(parent,other);parent.scrollTop=0;
     });
   }
 }
 function index(r){
   if(!indexed.has(r))indexed.set(r,norm([...r.slice(0,6),...r.slice(9,19),missions[r[17]]?.[0],timelineName(r[17]),r[16]==='S57320'?'Vikram':'',r[15]==='IN'?'India':''].join(' ')));
   return indexed.get(r);
 }
 async function update(prefer=false){
   const current=++revision,w=select.value;
   for(const b of $('destinations').children)b.setAttribute('aria-pressed',b.textContent===w);
   let rows=catalog;
   if(w===earth){
     $('craftShelf').textContent='Loading Earth payloads and launch attempts…';
     try{rows=await(earthData??=load('earth-register.json'))}
     catch{earthData=null;if(current===revision)$('craftShelf').textContent='Earth archive unavailable. Select Earth again to retry.';return}
   }
   if(current!==revision)return;
   const filtered=rows.filter(r=>(!w||r[3].includes(w))&&(!q.value||matches(q.value,index(r))));
   const direction=sort.selectedIndex?1:-1;
   filtered.sort((a,b)=>direction*(date(a[1])-date(b[1])));
   const first=prefer===true&&filtered.find(r=>r[2]==='2023-098A');
   if(first)filtered.unshift(...filtered.splice(filtered.indexOf(first),1));
   shelf('craftShelf',filtered,r=>[r[0],r[1]+' · '+r[4]+(r===first?' · Featured':'')],profile);
 }
 let timer;
 q.oninput=()=>{clearTimeout(timer);timer=setTimeout(update,200)};
 select.onchange=sort.onchange=update;
 select.value='Moon';update(true);
}
register().catch(()=>$('craftShelf').textContent='Spacecraft archive unavailable. Reload to retry.');

const fatal={
 '1967-037':'Soyuz 1 · Vladimir Komarov died when the parachute system failed during descent.',
 '1971-053':'Soyuz 11 · The capsule lost pressure during return from Salyut 1. All three crew members died.',
 '1986-F01':'Challenger · The shuttle broke apart shortly after liftoff. All seven crew members died before reaching space.',
 '2003-003':'Columbia · Damage to the left wing during launch led to breakup on reentry. All seven crew members died.'
};
const issPhotos={
 "AS-00579": "https://images-assets.nasa.gov/image/jsc2025e067906_alt/jsc2025e067906_alt~large.jpg?w=1920&h=1279&fit=clip&crop=faces%2Cfocalpoint",
 "AS-00784": "https://images-assets.nasa.gov/image/jsc2024e015919/jsc2024e015919~large.jpg?w=1536&h=1920&fit=clip&crop=faces%2Cfocalpoint",
 "AS-00639": "https://images-assets.nasa.gov/image/jsc2025e067809_alt/jsc2025e067809_alt~large.jpg?w=1920&h=1536&fit=clip&crop=faces%2Cfocalpoint",
 "AS-00622": "https://www.nasa.gov/wp-content/uploads/2023/03/jsc2022e016923.jpg?w=150&h=150&crop=1",
 "AS-00785": "https://images-assets.nasa.gov/image/jsc2026e413251/jsc2026e413251~large.jpg?w=1536&h=1920&fit=clip&crop=faces%2Cfocalpoint",
 "AS-00786": "https://images-assets.nasa.gov/image/jsc2026e413250/jsc2026e413250~large.jpg?w=1536&h=1920&fit=clip&crop=faces%2Cfocalpoint",
 "AS-00787": "https://images-assets.nasa.gov/image/jsc2026e413252/jsc2026e413252~large.jpg?w=1536&h=1920&fit=clip&crop=faces%2Cfocalpoint"
};
const animalPhotos=[
 [
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ea/Laika_in_1957.jpg/250px-Laika_in_1957.jpg",
  "Laika in 1957 · Museum of Cosmonautics / Moscow Main Archive · CC BY 4.0"
 ],
 [
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/95/Drosophila_melanogaster_Proboscis.jpg/250px-Drosophila_melanogaster_Proboscis.jpg",
  "Fruit fly · species reference · Sanjay Acharya · CC BY-SA 4.0"
 ],
 [
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/80/Albert_II_V2_launch.jpg/250px-Albert_II_V2_launch.jpg",
  "Albert II’s V-2 launch · Air Research and Development Command · public domain"
 ],
 [
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/64/Russian_space_dog_box.jpg/250px-Russian_space_dog_box.jpg",
  "Space dog cabin · reference photo · Bricktop · CC BY-SA 3.0"
 ],
 [
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/43/1-%D0%BF%D1%83%D1%81%D0%BA%D1%83-%D0%BF%D0%BE%D1%81%D0%B2%D1%8F%D1%89%D0%B0%D0%B5%D1%82%D1%81%D1%8F_1S.jpg/500px-1-%D0%BF%D1%83%D1%81%D0%BA%D1%83-%D0%BF%D0%BE%D1%81%D0%B2%D1%8F%D1%89%D0%B0%D0%B5%D1%82%D1%81%D1%8F_1S.jpg",
  "R-1 rocket model · Russian Ministry of Defence · CC BY 4.0"
 ],
 [
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c9/Gordo_before_launch.jpg/250px-Gordo_before_launch.jpg",
  "Gordo before launch · US Army · public domain"
 ],
 [
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cb/Miss_Baker_in_her_bio-pack.jpg/250px-Miss_Baker_in_her_bio-pack.jpg",
  "Baker in her carrier · NASA · public domain"
 ],
 [
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/df/Vostok_spacecraft.jpg/330px-Vostok_spacecraft.jpg",
  "Vostok spacecraft · reference photo · HPH · CC BY-SA 3.0"
 ],
 [
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/ff/Belka_space_dog.jpg/250px-Belka_space_dog.jpg",
  "Belka, museum exhibit · Museum of Cosmonautics · CC0"
 ],
 [
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6d/Vostok_spacecraft-_cabin_layout.jpg/250px-Vostok_spacecraft-_cabin_layout.jpg",
  "Vostok cabin · reference photo · Tempe · CC BY-SA 3.0"
 ],
 [
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c9/Ham_the_chimp_%28cropped%29.jpg/250px-Ham_the_chimp_%28cropped%29.jpg",
  "Ham · NASA · public domain"
 ],
 [
  "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/57/Chimpanzee_Enos_before_the_flight_of_Mercury-Atlas_5.jpg/250px-Chimpanzee_Enos_before_the_flight_of_Mercury-Atlas_5.jpg",
  "Enos before flight · NASA · public domain"
 ]
];
function photo(parent,src,alt){
 const img=new Image();
 img.loading='lazy';img.alt=alt;img.referrerPolicy='no-referrer';
 img.onerror=()=>img.remove();img.src=src;parent.prepend(img);
}
function commons(src){
 return 'https://commons.wikimedia.org/wiki/File:'+src.split('/').at(-2);
}
let portraitIndex;
const portraits=new Map();
async function archivePortrait(box,id,name){
 const holder=el(box,'figure',null,'archivePhoto');
 try{
   if(issPhotos[id]){
     photo(holder,issPhotos[id],name);
     link(holder,'NASA · Expedition 75','https://www.nasa.gov/mission/expedition-75/');
     return;
   }
   portraitIndex??=load('portrait-index.json');
   const title=(await portraitIndex)[id];
   if(!title||!holder.isConnected)return holder.remove();
   if(!portraits.has(id))portraits.set(id,load('https://en.wikipedia.org/api/rest_v1/page/summary/'+title));
   const data=await portraits.get(id);
   const src=data.thumbnail?.source?.split('?')[0];
   if(!holder.isConnected||!src?.includes('/commons/thumb/')||!/(astronaut|cosmonaut|spaceflight|taikonaut|space tourist|space traveller|space traveler)/i.test(data.extract))return holder.remove();
   photo(holder,src,name);link(holder,'Photo & license',commons(src));
 }catch{portraits.delete(id);holder.remove()}
}
function personCard(box,[id,p]){
 const [name,country,born,died,time,evas,rides,native,origin,count]=p;
 archivePortrait(box,id,name);
 heading(box,country+' · '+id,name);
 fields(box,[['Born',born],['Died',died],['Also listed as',native!==name&&native],['Origin code',origin],['Flights',count],['Time in space',duration(time)],['EVA entries',String(evas)]]);
 const loss=rides.find(r=>fatal[r[6]]);
 if(loss)el(box,'p',fatal[loss[6]]);
 else if(died)el(box,'p','This is a biographical death date. It does not indicate a death during spaceflight.');
 el(box,'h4','Flight history');
 for(const [ship,role,start,length,station,type,tag] of rides){
   const line=el(box,'p');
   el(line,'strong',ship+' · '+role);
   el(line,'br');line.append([start,station,type==='ABORT'?'Launch attempt':duration(length)].filter(Boolean).join(' · '));
   if(tag)button(box,'Flight record ↘',()=>{$('humanQuery').value=tag;$('humanQuery').oninput();$('humanShelf').scrollIntoView({block:'start'})});
 }
}
async function humanArchive(){
 const {people,flights}=await load('flight-people.json');
 const persons=Object.entries(people),nation=$('nation'),view=$('personView'),query=$('personQuery');
 const aliases={'AS-00001':'Yuri Gagarin','AS-00460':'Sunita Williams Suni Williams','AS-00742':'Shubhanshu Shukla'};
 const fatalCrew=new Set(flights.filter(f=>fatal[f[1]]).flatMap(f=>f[12].map(r=>r[0])));
 const search=new Map(persons.map(([id,p])=>[id,norm([id,p[0],p[1],p[7],p[8],aliases[id],...p[6].flat()].join(' '))]));
 for(const country of [...new Set(persons.map(([,p])=>p[1]))].sort())nation.add(new Option(country,country));
 function showPeople(){
   const filtered=persons.filter(([id,p])=>
     (!nation.value||nation.value===p[1])&&matches(query.value,search.get(id))&&
     [true,p[6].some(r=>r[4]==='ISS'),!!p[3],fatalCrew.has(id),p[5]>0][view.selectedIndex]);
   shelf('personShelf',filtered,([id,p])=>[p[0],p[1]+' · '+p[9]+' flight(s)'+(p[3]?' · Deceased':'')],personCard);
 }
 function focusPerson(id){
   nation.value='';view.selectedIndex=0;query.value=id;showPeople();
   $('personQuery').scrollIntoView({block:'center'});
 }
 nation.onchange=view.onchange=query.oninput=showPeople;showPeople();
 function flightCard(box,f){
   const [key,tag,name,start,end,time,count,call,station,operator,program,type,crew]=f;
   heading(box,tag+' · '+(type==='ABORT'?'Launch attempt':'Spaceflight'),name);
   if(fatal[tag])el(box,'p',fatal[tag]);
   if(missions[tag])el(box,'p',missions[tag][1]);
   fields(box,[['Launch UTC',start],['End UTC',end||'Open at snapshot'],['Duration',duration(time)],['Call sign',call],['Programme',program],['Station',station],['Operator',operator]]);
   el(box,'h4','Crew manifest · '+crew.length);
   for(const [id,person,role] of crew){
     const line=el(box,'p');
     if(people[id])button(line,person,()=>focusPerson(id));else el(line,'strong',person);
     line.append(' · '+role);
   }
 }
 const flightSearch=$('humanQuery');
 flightSearch.oninput=()=>shelf('humanShelf',flights.filter(f=>matches(flightSearch.value,norm(f.join(' ')))).reverse(),f=>[f[2],f[3]+' · '+(f[7]||f[10])],flightCard);
 flightSearch.oninput();
 async function crew(){
   if(document.hidden)return;
   let data;
   try{data=await load('/api/mission-record?crew=iss')}
   catch{
     if($('crewNow').childElementCount)return;
     data={asOf:'8 Dec 2026 · saved roster',crew:flights.filter(f=>f[8]==='ISS'&&!f[4]).flatMap(f=>f[12].map(([id,n,r])=>[id,n,f[2],r]))};
   }
   $('crewStamp').textContent='ISS assignments · '+data.asOf+' · '+data.crew.length+' people. Select a name to view their record.';
   const host=$('crewNow');host.replaceChildren();
   for(const [id,name,ship,role] of data.crew){
     const label=name+' · '+ship;
     if(people[id]){
       const tile=button(host,'',()=>focusPerson(id));
       if(issPhotos[id])photo(tile,issPhotos[id],name);
       el(tile,'strong',name);el(tile,'span',ship);el(tile,'span',role);
     }else el(host,'span',label+' / '+role);
   }
 }
 crew();setInterval(crew,3600000);
}
humanArchive().catch(()=>{$('personShelf').textContent=$('crewStamp').textContent='Crew archive unavailable. Reload to retry.'});

const animals=[
 ['1957 · Sputnik 2','Laika','Dog','Flight loss','The first animal to orbit Earth was a stray dog from Moscow. Sensors tracked her breathing and heartbeat. The spacecraft had no recovery system. Laika died from overheating within hours. The spacecraft remained in orbit until April 1958.'],
 ['1947 · V-2','Fruit flies','Insects','Recovered','Researchers used a short flight above the atmosphere to study radiation exposure. A parachute returned the capsule and the flies survived.'],
 ['1949 · V-2','Albert II','Rhesus monkey','Flight loss','The rocket reached about 134 km. Albert survived ascent but died on impact after the recovery parachute failed.'],
 ['1951 · R-1','Dezik & Tsygan','Dogs','Recovered','The dogs survived a suborbital rocket flight in a sealed cabin. Their successful parachute return showed that animals could survive this type of flight.'],
 ['1951 · R-1','Dezik & Lisa','Dogs','Flight loss','Dezik flew again, this time with Lisa. Both died after the parachute failed on descent.'],
 ['1958 · Jupiter','Gordo','Squirrel monkey','Flight loss','Telemetry recorded respiration and heartbeat. A flotation failure prevented recovery in the Atlantic. The capsule was never found.'],
 ['1959 · Jupiter','Able & Baker','Rhesus and squirrel monkeys','After recovery','Both survived the flight. Able died four days later during surgery to remove an electrode. Baker lived until 1984.'],
 ['1960 · Vostok prototype','Bars & Lisichka','Dogs','Flight loss','A launch vehicle failure killed both dogs during ascent. The spacecraft never reached orbit.'],
 ['1960 · Sputnik 5','Belka & Strelka','Dogs','Recovered','The dogs orbited with other animals and plants. They survived reentry and recovery, an important step toward crewed Vostok flights.'],
 ['1960 · Sputnik 6','Pchyolka & Mushka','Dogs','Flight loss','Their flight reached orbit but the capsule was destroyed after a reentry problem. Neither dog survived.'],
 ['1961 · Mercury-Redstone 2','Ham','Chimpanzee','Recovered','Ham performed trained tasks during a suborbital flight. The capsule took on water after splashdown but Ham was rescued alive.'],
 ['1961 · Mercury-Atlas 5','Enos','Chimpanzee','Recovered','A technical problem shortened the planned mission to two orbits. Enos survived splashdown and died from illness the following year.']
];
function showAnimals(filter){
 const host=$('animals');host.replaceChildren();
 for(const b of $('animalFilters').children)b.setAttribute('aria-pressed',b.textContent===filter);
 for(const [index,[date,name,species,outcome,story]] of animals.entries()){
   if(filter!=='All flights'&&filter!==outcome)continue;
   const card=el(host,'article');
   const [src,credit]=animalPhotos[index];
   const fig=el(card,'figure');
   photo(fig,src,credit.split(' · ')[0]);
   link(el(fig,'figcaption'),credit,commons(src));
   heading(card,date,name);
   el(card,'strong',species+' · '+outcome);el(card,'p',story);
 }
}
for(const label of ['All flights','Flight loss','After recovery','Recovered'])button($('animalFilters'),label,()=>showAnimals(label));
showAnimals('All flights');
