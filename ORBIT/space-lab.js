import {mountSandbox} from "./lab-sandbox.js";
import {mountLaunch} from "./lab-launch.js?v=cloud-shell-2";
import {mountAsteroid} from "./lab-asteroid.js";
import {mountGalaxy} from "./lab-galaxy.js?v=cloud-shell-2";
import {mountNova} from "./lab-nova.js?v=cloud-shell-2";
import {mountHole} from "./lab-hole.js?v=cloud-shell-2";
import {mountPhysics} from "./lab-physics.js?v=cloud-shell-2";
import {mountOrbitExperiment,worlds} from "./lab-orbit.js?v=cloud-shell-2";
import {bodies} from './data.js';
import {planetDetails} from './planets.js';
import {tr} from './lab-language.js';
import {additionalJourneys} from './lab-missions.js';
import {eclipseSimulatorMarkup, eclipseCatalogMarkup, mountEclipses} from './lab-eclipses.js';
import {atomicClockMarkup, mountAtomicClock} from './atomic-clock.js';

const planets = bodies.filter(body => body.category === 'Planets');
const physical = planets.map(p=>worlds.find(w=>w[0].toLowerCase()===p.id));
const diameters = physical.map(w=>Math.round(2*w[2]));
const gravities = physical.map(w=>(1000*w[3]/w[2]**2).toFixed(3));
const days = ['176','116.8','1','1.03','0.41','0.45','0.72','0.67'];
const years = ['88','224.7','365.25','687','4,333','10,759','30,687','60,190'];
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
const destinations = [...planets.map(({id,name})=>[id,name]), ['moon','Moon'], ['pluto','Pluto']];
const gallery = [
  ['pluto','Pluto','प्लूटो','New Horizons · Ralph/MVIC · 2015','NASA / JHUAPL / SwRI','https://science.nasa.gov/dwarf-planets/pluto/'],
  ['bennu','Bennu','बेन्नू','OSIRIS-REx · PolyCam · 2018','NASA / Goddard / University of Arizona','https://science.nasa.gov/solar-system/asteroids/101955-bennu/'],
  ['europa','Europa','यूरोपा','Galileo · Solid-State Imaging','NASA / JPL-Caltech / SETI Institute','https://science.nasa.gov/jupiter/moons/europa/'],
  ['vikram','Vikram lander','विक्रम लैंडर','Chandrayaan-3','ISRO',isro]
];
const lab = document.querySelector('#space-lab');
const title = (en, hi) => `<h3>${tr(en,hi)}</h3>`;
const option = (value, text) => `<option value="${value}">${text}</option>`;
const link = (url, label) => `<a class="source-link" href="${url}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`;
let stopAtomicClock;
let stopExperiment;
let stopPhysics;

function mount() {
  stopAtomicClock?.();
  stopExperiment?.();
  stopPhysics?.();
  const prev = Object.fromEntries([...lab.querySelectorAll('input,select')].map(e=>[e.id,e.value]));
  lab.innerHTML = `<div class="lab-intro"><div class="section-heading"><h2 id="lab-title">${tr('Space Lab','अंतरिक्ष प्रयोगशाला')}<span>.</span></h2><p>${tr('Compare worlds, follow spacecraft, and find celestial alignments.','ग्रहों की तुलना करें, मिशन देखें और खगोलीय संरेखण खोजें।')}</p></div>
  <div class="lab-controls"><a class="source-link" href="#sandbox-lab">${tr("Solar sandbox","सौर प्रयोग")} ↓</a><a class="source-link" href="#gravity-lab">${tr("Gravity","गुरुत्वाकर्षण")} ↓</a><a class="source-link" href="#collision-lab">${tr("Planet collision","ग्रहों की टक्कर")} ↓</a><a class="source-link" href="#black-hole-lab">${tr("Black hole","ब्लैक होल")} ↓</a><a class="source-link" href="#supernova-lab">${tr("Supernova","सुपरनोवा")} ↓</a><a class="source-link" href="#galaxy-lab">${tr("Galaxy collision","आकाशगंगा टक्कर")} ↓</a><a class="source-link" href="#asteroid-lab">${tr("Asteroid impact","क्षुद्रग्रह टक्कर")} ↓</a><a class="source-link" href="#launch-lab">${tr("Rocket launch","रॉकेट प्रक्षेपण")} ↓</a><a class="source-link" href="#orbital-lab">${tr("Orbit simulator","कक्षा सिम्युलेटर")} ↓</a></div></div>
  ${atomicClockMarkup()}
  <section id="orbital-lab" class="lab-panel atlas-surface"></section>
  <div id="physics-lab"></div>
  <div class="lab-grid">
    <section class="lab-panel atlas-surface">${title('Compare planets','ग्रहों की तुलना')}
      <div class="lab-controls">${['a','b'].map((id,i)=>`<label>${i===0?tr('Planet 1','ग्रह 1'):tr('Planet 2 / mission destination','ग्रह 2 / मिशन का गंतव्य')}<select id="compare-${id}">${planets.map((p,j)=>option(j,p.name)).join('')}</select></label>`).join('')}</div>
      <div id="lab-compare" aria-live="polite"></div>
      ${link('https://nssdc.gsfc.nasa.gov/planetary/factsheet/',tr('NASA planetary fact sheet','NASA ग्रह तथ्य'))}
    </section>
    <section class="lab-panel atlas-surface">${title('Mission journeys','मिशन यात्राएँ')}
      <div class="lab-controls"><label>${tr('Destination','गंतव्य')}<select id="lab-destination">${option('all',tr('All destinations','सभी गंतव्य'))}${destinations.map(([id,name])=>option(id,name)).join('')}</select></label><label>${tr('Mission','मिशन')}<select id="lab-mission"></select></label><button type="button" id="lab-play" class="filter">${tr('Play','चलाएँ')}</button></div>
      <p id="lab-mission-count" class="lab-note" aria-live="polite"></p>
      <canvas id="lab-trajectory" width="720" height="330" aria-label="${tr('Schematic three-dimensional mission path','मिशन पथ का त्रिआयामी चित्र')}" role="img"></canvas>
      <label class="lab-slider">${tr('Mission timeline','मिशन समयरेखा')}<input id="lab-journey" type="range" min="0" max="400" value="0"></label>
      <div id="lab-stop"></div><p class="lab-note">${tr('Route geometry and playback intervals are schematic. Milestone dates are historical.','पथ और प्लेबैक अंतराल सांकेतिक हैं। पड़ावों की तारीखें ऐतिहासिक हैं।')}</p>
    </section>
    ${eclipseSimulatorMarkup()}
    <section class="lab-panel atlas-surface">${title('Guided tours','निर्देशित भ्रमण')}<p id="lab-tour-text"></p><div class="lab-controls"><button class="filter" id="lab-tour-next" type="button">${tr('Next stop','अगला पड़ाव')}</button><a class="button outline" id="lab-tour-link" href="#planet-explorer">${tr('Open stop','पड़ाव खोलें')}</a></div></section>
  </div>
  ${eclipseCatalogMarkup()}
  <section class="lab-gallery"><div class="section-heading"><h3>${tr('Mission gallery','मिशन गैलरी')}</h3><p>NASA · ISRO</p></div><div class="lab-gallery-grid">${gallery.map(([id,en,hi,instrument,credit,url])=>`<figure class="atlas-surface"><a href="assets/lab/${id}.webp" target="_blank" rel="noopener"><img src="assets/lab/${id}.webp" alt="${tr(en,hi)}" loading="lazy"></a><figcaption><strong>${tr(en,hi)}</strong><p>${instrument}</p><small>${credit}</small>${link(url,tr('Original source','मूल स्रोत'))}</figcaption></figure>`).join('')}</div></section>`;
  const q = id => document.getElementById(id);
  stopAtomicClock = mountAtomicClock(q);
  stopExperiment = mountOrbitExperiment(q("orbital-lab"),prev);
  const physics=mountPhysics(q("physics-lab"),prev);
  const hole=mountHole(q("physics-lab"),prev);
  const nova=mountNova(q("physics-lab"),prev);
  const galaxy=mountGalaxy(q("physics-lab"),prev);
  const asteroid=mountAsteroid(q("physics-lab"),prev);
  const launch=mountLaunch(q("physics-lab"),prev);
  const sandbox=mountSandbox(q("physics-lab"),prev);
  stopPhysics=()=>{physics();hole();nova();galaxy();asteroid();launch();sandbox()};
  q('compare-a').value = '2'; q('compare-b').value = '4';
  for (const [id,value] of Object.entries(prev)) {
    if (q(id) && !id.startsWith('sb-') && id !== 'lab-mission' && id !== 'lab-journey') q(id).value = value;
  }
  function compare(){
    const pair = [q('compare-a').value,q('compare-b').value];
    const max = Math.max(...pair.map(i=>diameters[i]));
    q('lab-compare').innerHTML = `<div class="lab-scale">${pair.map(i=>`<div><img src="assets/${planets[i].art}.webp" alt="" style="width:${(diameters[i]/max)*(i==='5'?114:82)}%"><strong>${planets[i].name}</strong></div>`).join('')}</div><p class="lab-note">${tr('Globe diameters use the same scale. Saturn’s rings extend beyond its globe.','ग्रहों के व्यास एक ही पैमाने पर हैं। शनि के छल्ले उसके गोले से बाहर तक हैं।')}</p><table><thead><tr><th>${tr('Measurement','माप')}</th>${pair.map(i=>`<th>${planets[i].name}</th>`).join('')}</tr></thead><tbody>${[
      [tr('Mean diameter (km)','औसत व्यास (किमी)'),i=>diameters[i].toLocaleString('en')],
      [tr('GM/R² at mean radius (m/s²)','औसत त्रिज्या पर GM/R² (मी/से²)'),i=>gravities[i]],
      [tr('Solar day (Earth days)','सौर दिन (पृथ्वी दिन)'),i=>days[i]],
      [tr('Year (Earth days)','वर्ष (पृथ्वी दिन)'),i=>years[i]],
      [tr('Mean temperature','औसत तापमान'),i=>planetDetails[planets[i].id].temperature]
    ].map(([label,get])=>`<tr><th scope="row">${label}</th>${pair.map(i=>`<td>${get(i)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }
  q('compare-a').onchange=compare;
  q('compare-b').onchange=()=>{
    compare();
    q('lab-destination').value=planets[q('compare-b').value].id;
    filterJourneys();
  };
  compare();

  let playing = false, frame = 0, prevTime;
  const journey = q('lab-journey');
  function plot(canvas, objects, lines=[]){
    const ctx=canvas.getContext('2d');
    ctx.clearRect(0,0,canvas.width,canvas.height);
    function project([x,y,z]){
      const depth=1+z*.24;
      return [canvas.width*(.5+x*.46*depth),canvas.height*(.5+y*.69*depth),depth];
    }
    for (const line of lines) {
      ctx.strokeStyle='#bf779d';ctx.lineWidth=2;ctx.beginPath();
      line.map(project).forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();
    }
    for(const [point,r,color,label] of [...objects].sort((a,b)=>a[0][2]-b[0][2])){
      const [x,y,d]=project(point);
      ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r*d,0,Math.PI*2);ctx.fill();
      if(label){ctx.font='17px system-ui';ctx.textAlign='center';ctx.fillStyle='#f6e7f1';ctx.fillText(label,x,Math.min(canvas.height-10,y+r*d+22));}
    }
  }
  function drawJourney(){
    const m=trips[q('lab-mission').value];
    if (!m) {
      plot(q('lab-trajectory'),[]);
      q('lab-stop').textContent=tr('No journeys are listed for this destination.','इस गंतव्य के लिए कोई यात्रा सूचीबद्ध नहीं है।');
      return;
    }
    const points=m.stops.map(s=>s[4]), index=journey.valueAsNumber/100;
    const stop=Math.min(m.stops.length-1,Math.floor(index));
    const a=points[stop], b=points[stop+1]||a;
    const craft=a.map((value,i)=>value+(b[i]-value)*(index-stop));
    const [date,world,en,hi,,id]=m.stops[stop];
    plot(q('lab-trajectory'),[...points.map((pt,i)=>[pt,10,'#a46d98',m.stops[i][1]]),[craft,6,'#fff1be','']], [points]);
    q('lab-stop').innerHTML=`<strong>${date} · ${tr(en,hi)} · ${world}</strong><div>${link(m.href,tr('Mission source','मिशन स्रोत'))}${id?` <button type="button" class="filter" data-object="${id}">${tr('Open profile','प्रोफ़ाइल खोलें')}</button>`:''}</div>`;
    journey.setAttribute('aria-valuetext',date+' '+tr(en,hi));
  }
  const play=q('lab-play');
  function pause(){playing=false;cancelAnimationFrame(frame);play.textContent=tr('Play','चलाएँ');play.setAttribute('aria-pressed','false');}
  function tick(time){
    if(!playing || !journey.isConnected)return;
    journey.value=Math.min(Number(journey.max),journey.valueAsNumber+Math.max(1,Math.round((prevTime==null?16:Math.min(time-prevTime,100))/13)));
    prevTime=time;drawJourney();
    if(journey.value===journey.max)pause();else frame=requestAnimationFrame(tick);
  }
  play.onclick=()=>{if(playing){pause();return;}if(journey.value===journey.max)journey.value=0;playing=true;prevTime=null;play.textContent=tr('Pause','रोकें');play.setAttribute('aria-pressed','true');frame=requestAnimationFrame(tick);};
  journey.oninput=()=>{pause();drawJourney();};
  function setJourney(reset){
    pause();
    const mission=trips[q('lab-mission').value];
    play.disabled=journey.disabled=!mission;
    journey.max=mission?(mission.stops.length-1)*100:0;
    if(reset)journey.value=0;
    drawJourney();
  }
  function filterJourneys(preferred = q('lab-mission').value, position = null){
    const destination=q('lab-destination').value;
    const matches=trips.map((mission,index)=>({mission,index})).filter(({mission})=>
      destination==='all' || mission.stops.some((stop,i)=>stop[5]===destination && (i>0 || destination==='earth' && mission.stops.every(step=>step[5]==='earth')))
    );
    q('lab-mission').innerHTML=matches.map(({mission,index})=>option(index,mission.name)).join('');
    if(matches.some(({index})=>String(index)===preferred))q('lab-mission').value=preferred;
    q('lab-mission').disabled=!matches.length;
    q('lab-mission-count').textContent=tr(
      `${matches.length} ${matches.length===1?'journey':'journeys'} · Planet 2 updates the destination filter.`,
      `${matches.length} मिशन · ग्रह 2 चुनने पर गंतव्य बदलता है।`
    );
    setJourney(true);
    if (position != null && q('lab-mission').value===preferred) {
      journey.value=position;
      drawJourney();
    }
  }
  q('lab-mission').onchange=()=>setJourney(true);
  q('lab-destination').onchange=()=>filterJourneys();
  filterJourneys(prev['lab-mission'],prev['lab-journey']);

  mountEclipses(q);

  const tours=[
    [tr('Spin the Earth and zoom in to find the Himalayas.','पृथ्वी घुमाएँ और हिमालय खोजने के लिए ज़ूम करें।'),'#planet-explorer'],
    [tr('Pick Jupiter and a moon in the orbit map. Try a past UTC date.','कक्षा मानचित्र में बृहस्पति और एक चंद्रमा चुनें। पिछली UTC तारीख आज़माएँ।'),'#system'],
    [tr('Find the next solar eclipse and move the hours slider around its peak.','अगला सूर्य ग्रहण खोजें और अधिकतम समय के आसपास स्लाइडर चलाएँ।'),'#lab-event-form']
  ];
  let tour=0;
  function showTour(){q('lab-tour-text').textContent=tours[tour][0];q('lab-tour-link').href=tours[tour][1];}
  q('lab-tour-next').onclick=()=>{tour=(tour+1)%tours.length;showTour();};showTour();
}
document.addEventListener('orbit-language', mount);
mount();
import("./home-hero-reveal.js").catch(() => {});
import("./topic-motion.js").catch(() => {});
