const journeys=[
 ['Apollo 11','https://www.nasa.gov/mission/apollo-11/',[
 ['1969-07-16T13:32Z','Launch','Saturn V lifted off from Kennedy Space Center. The third stage later sent the crew toward the Moon.'],
 ['1969-07-19T17:22Z','Lunar orbit','Columbia and Eagle entered orbit around the Moon after a braking burn.'],
 ['1969-07-20T20:17Z','Tranquility Base','Armstrong and Aldrin landed in Eagle while Collins orbited in Columbia.'],
 ['1969-07-21T02:56Z','First step','Armstrong stepped onto the lunar surface. The crew collected samples and deployed experiments.'],
 ['1969-07-24T16:50Z','Pacific splashdown','The crew returned with about 21.6 kg of lunar material.']]],
 ['Voyager 2','https://science.nasa.gov/mission/voyager/voyager-2/',[
 ['1977-08-20','Launch','A Titan IIIE launched the probe toward the giant planets.'],
 ['1979-07-09','Jupiter','A gravity assist redirected the spacecraft toward Saturn. Its images showed fine structure in Europa’s icy surface.'],
 ['1981-08-25','Saturn','The probe studied the rings and used Saturn’s gravity to continue toward Uranus.'],
 ['1986-01-24','Uranus','Voyager revealed a strongly tilted magnetic field and Miranda’s complex terrain.'],
 ['1989-08-25','Neptune','Images revealed high winds and active plumes on Triton.'],
 ['2018-11-05','Interstellar space','Plasma measurements marked the crossing of the heliopause.']]],
 ['Chandrayaan-3','https://www.isro.gov.in/Chandrayaan3_Details.html',[
 ['2023-07-14','Launch','LVM3 carried the propulsion module, Vikram and Pragyan into Earth orbit from Sriharikota.'],
 ['2023-08-01','Translunar injection','A series of Earth orbit raises culminated in a burn toward the Moon.'],
 ['2023-08-05','Lunar capture','A braking manoeuvre placed the spacecraft in lunar orbit.'],
 ['2023-08-17','Separation','Vikram separated from the propulsion module before lowering its orbit.'],
 ['2023-08-23T12:33Z','Touchdown','Vikram achieved a soft landing near the lunar south pole. Pragyan later measured elements including sulphur.']]]
];
const history=[
 ['1957-10-04','Sputnik 1','The first artificial satellite transmitted radio pulses from Earth orbit.'],
 ['1961-04-12','Vostok 1','Yuri Gagarin became the first human to orbit Earth.'],
 ['1963-06-16','Vostok 6','Valentina Tereshkova became the first woman in space.'],
 ['1976-07-20','Viking 1','The lander returned the first clear pictures from the surface of Mars.'],
 ['1990-04-24','Hubble','Discovery launched the observatory above the distorting lower atmosphere.'],
 ['1998-11-20','ISS','The launch of Zarya began assembly of the International Space Station.'],
 ['2008-10-22','Chandrayaan-1','India’s first lunar mission carried instruments that found evidence of water molecules on the Moon.'],
 ['2014-09-24','Mars Orbiter Mission','India entered Martian orbit on its first attempt.'],
 ['2015-07-14','New Horizons','The first close flyby of Pluto revealed vast nitrogen ice plains.'],
 ['2021-12-25','James Webb','The infrared telescope launched toward its orbit around Sun–Earth L2.'],
 ['2024-10-14','Europa Clipper','NASA launched its investigation of Europa’s potential habitability.'],
 ['2025-07-30','NISAR','The joint NASA and ISRO radar mission launched to track changes in Earth’s surface.'],
 ...journeys.flatMap(([name,,steps])=>steps.map(([d,title,body])=>[d,name+' · '+title,body]))
].sort((a,b)=>a[0].localeCompare(b[0]));
const $=id=>document.getElementById(id);
export function archive({jump,stamp}){
 $('replay').insertAdjacentHTML('beforeend',`
 <div class="instrument" id="missionsLab"><small>07 / FLIGHT ARCHIVE</small><h3>Replay a mission</h3>
 <div class="tools"><select id="flightName" aria-label="Mission"></select><button id="runFlight">Play journey</button><button id="jumpFlight">View planetary positions</button></div>
 <canvas width="960" height="245" id="route"></canvas>
 <label>Mission stage<input id="leg" type="range" step=".001" min="0" value="0"></label>
 <output class="readout" id="milestone"></output><p id="missionNote"></p><a id="agency">Mission source ↗</a>
 <p class="note">Milestones are evenly spaced for playback. The route is a storyboard, not a measured spacecraft trajectory. Date-only events open at noon IST.</p></div>
 <div class="instruments"><div class="instrument"><small>08 / HISTORY</small><h3>From Sputnik onward</h3>
 <label>Search the timeline<input id="historyQuery" type="search" placeholder="Year, mission or destination"></label>
 <div class="log" id="historyRows"></div><a href="missions.html">Mission archive ↗</a></div>
 <div class="instrument"><small>09 / LOOKING AHEAD</small><h3>Upcoming milestones</h3><p>NASA planning targets can change. Follow the source for schedule revisions.</p>
 <div class="log" id="futureRows"></div></div></div>`);
 const name=$('flightName'),leg=$('leg'),run=$('runFlight'),ctx=$('route').getContext('2d');
 const dateOf=d=>Date.parse(d.length===10?d+'T06:30Z':d);
 const label=d=>d.length===10?d:stamp(dateOf(d));
 journeys.forEach(([title])=>name.add(new Option(title)));
 let frame,stage,steps;
 function paint(){
  const progress=leg.valueAsNumber;
  const xy=i=>[70+820*i/(steps.length-1),125+59*Math.cos(i*Math.PI)];
  ctx.clearRect(0,0,960,245);
  ctx.lineWidth=4;ctx.strokeStyle='#52749a';ctx.beginPath();
  for(let i=0;i<=500;i++)ctx.lineTo(...xy((steps.length-1)*i/500));
  ctx.stroke();
  steps.forEach((step,i)=>{
   const [x,y]=xy(i);
   ctx.fillStyle=i<=progress?'#ffb47e':'#98b9d6';
   ctx.beginPath();ctx.arc(x,y,11,0,7);ctx.fill();
   ctx.textAlign='center';ctx.font='22px sans-serif';ctx.fillText(step[0].slice(0,4),x,y+(i%2?-25:38));
  });
  ctx.strokeStyle='white';ctx.beginPath();ctx.arc(...xy(progress),20,0,7);ctx.stroke();
  const i=Math.floor(progress);
  if(stage===i)return;
  stage=i;
  const [date,title,note]=steps[i];
  $('milestone').textContent=(i+1)+' / '+steps.length+' · '+label(date)+' · '+title;
  $('missionNote').textContent=note;
 }
 function pause(){cancelAnimationFrame(frame);frame=0;run.textContent='Play journey'}
 name.onchange=()=>{
  pause();stage=-1;steps=journeys[name.selectedIndex][2];leg.max=steps.length-1;leg.value=0;
  $('agency').href=journeys[name.selectedIndex][1];paint();
 };
 name.onchange();
 leg.oninput=()=>{pause();paint()};
 run.onclick=()=>{
  if(frame){pause();return}
  if(leg.valueAsNumber>=steps.length-1)leg.value=0;
  const start=performance.now()-leg.valueAsNumber*4200;
  run.textContent='Pause';
  function tick(now){
   leg.value=(now-start)/4200;paint();
   if(leg.valueAsNumber>=steps.length-1)pause();else frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
 };
 new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)pause()}).observe($('route'));
 function launch(date,title){pause();jump(dateOf(date),title+' · '+label(date));$('replay').scrollIntoView()}
 $('jumpFlight').onclick=()=>launch(steps[stage][0],steps[stage][1]);
 $('historyQuery').oninput=()=>{
  const list=$('historyRows'),q=$('historyQuery').value.trim().toLowerCase();
  list.replaceChildren();
  for(const [date,title,body] of history){
   if(![date,title,body].join(' ').toLowerCase().includes(q))continue;
   const btn=document.createElement('button'),b=document.createElement('b');
   b.textContent=label(date)+' · '+title;btn.append(b,body);
   btn.onclick=()=>launch(date,title);list.append(btn);
  }
  if(!list.childElementCount)list.textContent='No milestones found.';
 };
 $('historyQuery').oninput();
 for(const [slug,title,desc] of [
  ['dragonfly','July 2028 or later · Dragonfly','Launch window for a rotorcraft designed to explore Titan’s organic chemistry. Arrival is targeted for late 2034.'],
  ['psyche','August 2029 · Psyche','Planned science operations at the metal-rich asteroid could reveal how rocky worlds formed.'],
  ['europa-clipper','April 2030 · Europa Clipper','Jupiter orbit insertion will set up repeated flybys of Europa to study its ice and ocean.']
 ]){
  const a=document.createElement('a'),p=document.createElement('p');
  a.href='https://science.nasa.gov/mission/'+slug+'/';a.textContent=title+' ↗';p.textContent=desc;
  $('futureRows').append(a,p);
 }
}
