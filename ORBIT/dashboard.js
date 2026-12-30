import {withButtonFeedback} from './action-feedback.js';
import {bodies} from './data.js';
import {moonsByPlanet} from './moons.js';
import {additionalJourneys} from './lab-missions.js';
import {createPlanetRenderer} from './planet-renderer.js';
const $=s=>document.querySelector(s), motion=matchMedia('(prefers-reduced-motion: reduce)');
const planets=bodies.filter(b=>b.category==='Planets'), canvas=$('#world'), scene=$('.scene');
const trips=[...additionalJourneys,...['Voyager 2','New Horizons','Chandrayaan-3'].map(name=>({name,href:'solar-system.html#space-lab'}))];
const catalog=[...bodies,...trips.map(t=>({...t,type:'Mission'}))];
for(const [host,rows] of Object.entries(moonsByPlanet)){
 for(const [name,id,year] of rows){
   if(!catalog.some(b=>b.name===(name||id)))catalog.push({name:name||id,type:'Moon of '+host,description:[id,year].filter(Boolean).join(' · '),href:'solar-system.html#moon-directory'});
 }
}
function button(text,action){
 const el=document.createElement('button');el.textContent=text;el.onclick=action;return el;
}
function profile(b){
 const a=$('dialog article');a.replaceChildren();
 for(const [tag,value] of [['small',b.type],['h2',b.name],['p',b.description||b.stops?.map(s=>s[0]+' · '+s[2]).join(' / ')]]){
 if(value){const el=document.createElement(tag);el.textContent=value;a.append(el)}
 }
 const link=document.createElement('a');link.href=b.href||'solar-system.html?body='+b.id+'#explore';
 link.textContent=b.href?.startsWith('https')?'Mission source ↗':'Open in explorer ↗';a.append(link);
 $('dialog').showModal();
}
const input=$('#lookup input'),hits=$('#hits');
input.oninput=()=>{
 const q=input.value.trim().toLowerCase();hits.hidden=!q;hits.replaceChildren();
 if(!q)return;
 const matches=catalog.filter(b=>[b.name,b.category,b.type].some(v=>v?.toLowerCase().includes(q))).sort((a,b)=>Number(b.name.toLowerCase().startsWith(q))-Number(a.name.toLowerCase().startsWith(q)));
 for(const b of matches.slice(0,12))hits.append(button(b.name+' · '+b.type,()=>{hits.hidden=true;select(b);profile(b)}));
 if(!matches.length)hits.textContent='No matches in this catalog.';
};
input.onfocus=input.oninput;
input.onkeydown=e=>{if(e.key==='Enter')hits.firstElementChild?.click();if(e.key==='Escape')hits.hidden=true};
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#lookup'))hits.hidden=true});
$('#random').onclick=()=>{const b=bodies[Math.floor(Math.random()*bodies.length)];select(b);profile(b)};
let gl,planet,texture,frame,last=0,visible=true,drag,yaw=0,pitch=.16;
try{gl=createPlanetRenderer(canvas)}catch{}
const satellites={earth:['moon'],mars:['phobos','deimos'],jupiter:['europa','io'],saturn:['titan','enceladus'],uranus:['titania'],neptune:['triton']};
const moons=[$('.moon'),$('.io')];
function draw(t){
 cancelAnimationFrame(frame);
 if(!visible||document.hidden||!texture)return;
 if(!drag&&!motion.matches)yaw+=Math.min(80,t-last)*.00014;
 last=t;gl.draw(planet,texture,{zoom:1.22,yaw,pitch});
 moons.forEach((m,i)=>{
 if(m.hidden)return;
 const a=(motion.matches?0:t)/(5400+i*2500)+2.7+i*3;
 const x=57*Math.cos(a),z=Math.sin(a);
 m.style.transform='translate(-50%,-50%) translate('+canvas.clientWidth*x/100+'px,'+canvas.clientHeight*(17*z-x*.38)/100+'px) scale('+(1+.18*z)+')';
 m.style.zIndex=z<0?1:3;
 });
 if(!motion.matches)frame=requestAnimationFrame(draw);
}
async function select(b, confirmImage=false){
 if(!planets.includes(b))return;
 planet=b;texture=null;
 $('.planet').src='assets/'+b.id+'.webp';$('.planet').alt=b.name;$('.planet').hidden=false;canvas.style.opacity=0;
 $('.tag').textContent=(planets[day%8]===b?'Today · ':'')+'0'+(planets.indexOf(b)+1)+' / '+b.name;
 moons.forEach((m,i)=>{const id=satellites[b.id]?.[i];m.hidden=!id;if(id){m.src='assets/'+id+'.webp';m.alt=id}});
 if(gl){
  try{const tex=await gl.load(b.id);if(b!==planet)return false;texture=tex;canvas.style.opacity=1;$('.planet').hidden=true;draw(performance.now());return true}catch{}
 }
 if(confirmImage){
  try{await $('.planet').decode();return b===planet}catch{return false}
 }
}
canvas.onpointerdown=e=>{drag=e;canvas.setPointerCapture(e.pointerId)};
canvas.onpointermove=e=>{if(drag){yaw+=(e.clientX-drag.clientX)*.012;pitch=Math.max(-1,Math.min(1,pitch+(e.clientY-drag.clientY)*.01));drag=e;draw(performance.now())}};
canvas.onlostpointercapture=()=>drag=null;
new ResizeObserver(()=>{canvas.width=canvas.height=Math.min(1400,canvas.clientWidth*devicePixelRatio);draw(performance.now())}).observe(scene);
new IntersectionObserver(([e])=>{visible=e.isIntersecting;draw(performance.now())}).observe(scene);
for(const target of [motion,document])target.addEventListener(target===motion?'change':'visibilitychange',()=>draw(performance.now()));
for(const name of ['Earth','Mars','Saturn','Jupiter']){
 const world=planets.find(p=>p.name===name);
 const control=button(name,()=>withButtonFeedback(control,()=>select(world,true)));
 $('#quick').append(control);
}
$('.field-guide').addEventListener('orbit:guide-planet', event => {
 const body=planets.find(candidate=>candidate.name===event.detail);
 if(body&&body!==planet)select(body);
});
$('.tag').replaceWith(Object.assign(button('',()=>profile(planet)),{className:'tag'}));
let day;
function daily(){
 const n=Math.floor((Date.now()-1800000)/86400000);
 if(n===day)return;const initial=day===undefined;day=n;select(planets[n%8]);if(!initial)story(n);
}
daily();setInterval(daily,30000);

const stories=bodies.filter(b=>b.art&&b.description);
let slide=day;
function story(i){
 slide=i;
 const box=$('#story article'),index=((i%stories.length)+stories.length)%stories.length,b=stories[index];
 box.querySelector('small').textContent=b.category+' / '+(index+1)+' of '+stories.length;
 box.querySelector('h2').textContent=b.name;
 box.querySelector('p').textContent=b.description;
 box.querySelector('button').onclick=()=>profile(b);
 const image=box.querySelector('img');
 image.src='assets/'+b.id+'.webp';image.alt=b.name;
 if(!motion.matches)box.animate([{opacity:.45,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:210});
}
story(day);
$('#previous').onclick=()=>story(slide-1);
$('#next').onclick=()=>story(slide+1);
let start;
$('#story').ontouchstart=e=>start=e.touches[0].clientX;
$('#story').ontouchend=e=>{const dx=e.changedTouches[0].clientX-start;if(Math.abs(dx)>52)story(slide-Math.sign(dx))};
const diameter=[4879,12104,12742,6779,139820,116460,50724,49244];
const choices=[2,4].map((index,i)=>{
 const box=document.createElement('div'),select=document.createElement('select'),img=new Image(),size=document.createElement('span');
 select.setAttribute('aria-label','Planet '+(i+1));
 planets.forEach(p=>select.add(new Option(p.name)));
 select.selectedIndex=index;select.onchange=compare;
 box.append(select,img,size);$('#sizes').append(box);
 return {select,img,size};
});
function compare(){
 const values=choices.map(c=>diameter[c.select.selectedIndex]);
 choices.forEach(({select,img,size},i)=>{
   img.src='assets/planet-textures/'+planets[select.selectedIndex].id+'.webp';
   img.alt=select.value;img.style.width=92*values[i]/Math.max(...values)+'%';
   size.textContent=values[i].toLocaleString()+' km';
 });
 const larger=values[0]>=values[1]?0:1;
 $('#ratio').textContent=choices[larger].select.value+' / '+choices[1-larger].select.value+' · '+(values[larger]/values[1-larger]).toFixed(2)+'× mean diameter';
}
compare();
const archive=additionalJourneys.flatMap(t=>t.stops.map(s=>[s[0],t.name+' · '+s[2],t.href]));
archive.push(['1969-07-20','Apollo 11 lands on the Moon','https://science.nasa.gov/mission/apollo-11/'],['1977-09-05','Voyager 1 launches','https://science.nasa.gov/mission/voyager/'],['2023-08-23','Chandrayaan-3 lands on the Moon','https://www.isro.gov.in/Chandrayaan3_Details.html']);
let dateKey;
async function historyToday(){
 const date=new Date(Date.now()+19800000).toISOString().slice(5,10);
 if(date===dateKey)return;
 dateKey=date;
 const box=$('#history');
 box.replaceChildren();
 function entry(label,text,url){
   const p=document.createElement('p'),a=document.createElement('a');
   a.textContent=label+' ↗';a.href=url;p.textContent=text+' ';p.append(a);box.append(p);
 }
 const nearest=archive.filter(([d])=>d.slice(5)===date);
 if(nearest.length){for(const [d,title,url] of nearest)entry(d,title,url);return}
 const line=document.createElement('p');line.textContent='Checking the archive…';box.append(line);
 try{
   const res=await fetch('https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday/events/'+date.replace('-','/'),{signal:AbortSignal.timeout(7000)});
   const {events}=await res.json();
   const event=events.find(e=>/\b(spacecraft|astronaut|cosmonaut|space shuttle|space station|space probe|lunar module|NASA|ISRO|SpaceX|Soyuz|spaceflight)\b/i.test(e.text));
   if(event){line.remove();entry(event.year+' · Wikipedia',event.text,event.pages[0].content_urls.desktop.page);return}
 }catch{}
 line.textContent='No verified entry available for '+date+'. From the mission archive';
 for(const [d,title,url] of archive.filter(([d])=>d.slice(5,7)===date.slice(0,2)).slice(0,2))entry(d,title,url);
}
historyToday();setInterval(historyToday,60000);
