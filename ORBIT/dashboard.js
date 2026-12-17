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
const setTheme=v=>{document.body.classList.toggle('light',v==='light');$('#theme').textContent=v==='light'?'☾':'☀'};
setTheme(localStorage.getItem('orbit-theme'));
$('#theme').onclick=()=>{const v=document.body.classList.contains('light')?'dark':'light';setTheme(v);localStorage.setItem('orbit-theme',v)};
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
async function select(b){
 if(!planets.includes(b))return;
 planet=b;texture=null;
 $('.planet').src='assets/'+b.id+'.webp';$('.planet').alt=b.name;$('.planet').hidden=false;canvas.style.opacity=0;
 $('.tag').textContent='0'+(planets.indexOf(b)+1)+' / '+b.name;
 moons.forEach((m,i)=>{const id=satellites[b.id]?.[i];m.hidden=!id;if(id){m.src='assets/'+id+'.webp';m.alt=id}});
 if(!gl)return;
 try{const tex=await gl.load(b.id);if(b!==planet)return;texture=tex;canvas.style.opacity=1;$('.planet').hidden=true;draw(performance.now())}catch{}
}
canvas.onpointerdown=e=>{drag=e;canvas.setPointerCapture(e.pointerId)};
canvas.onpointermove=e=>{if(drag){yaw+=(e.clientX-drag.clientX)*.012;pitch=Math.max(-1,Math.min(1,pitch+(e.clientY-drag.clientY)*.01));drag=e;draw(performance.now())}};
canvas.onlostpointercapture=()=>drag=null;
new ResizeObserver(()=>{canvas.width=canvas.height=Math.min(1400,canvas.clientWidth*devicePixelRatio);draw(performance.now())}).observe(scene);
new IntersectionObserver(([e])=>{visible=e.isIntersecting;draw(performance.now())}).observe(scene);
for(const target of [motion,document])target.addEventListener(target===motion?'change':'visibilitychange',()=>draw(performance.now()));
for(const name of ['Earth','Mars','Saturn','Jupiter'])$('#quick').append(button(name,()=>select(planets.find(p=>p.name===name))));
$('.tag').replaceWith(Object.assign(button('',()=>profile(planet)),{className:'tag'}));
let day;
function daily(){
 const n=Math.floor((Date.now()-1800000)/86400000);
 if(n===day)return;day=n;select(planets[n%8]);
}
daily();setInterval(daily,30000);
