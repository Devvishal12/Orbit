import './atlas-theme.js?v=cloud-shell-2';
import "./site-interactions.js";
const pages=[
 ['index','Dashboard'],['solar-system','3D Solar System'],['planets','Planets'],['moons','Moons'],['sun','Sun'],
 ['asteroids-comets','Asteroids & Comets'],['missions','Space Missions'],['satellites','Live Satellites'],
 ['space-weather','Space Weather'],['time-machine','Time Machine']
];
const current=location.pathname.split('/').pop().replace(/\.html$/,'')||'index';
const bar=document.querySelector('.orbit-bar');
const link=([path,label])=>`<a href="${path}.html" ${path===current?'aria-current="page"':''}>${label}</a>`;
bar.innerHTML=`<a class="wordmark" href="index.html"><img src="assets/icon.svg" alt="">ORBIT</a>
<div class="primary">${pages.slice(0,3).map(link).join('')}<a href="solar-system.html#space-lab">Space Lab</a></div>
<time aria-label="Indian Standard Time"></time>
<button class="palette" aria-label="Switch theme"></button>
<button class="sections" aria-controls="directory" aria-expanded="false">Menu ☰</button>
<div id="directory" role="navigation" aria-label="All pages" hidden>${pages.map(link).join('')}<a href="solar-system.html#space-lab">Space Lab</a><a href="solar-system.html#explore">Full catalog</a><a href="solar-system.html?search=1#system" data-atlas-search>Search solar system</a></div>`;
const menu=bar.querySelector('.sections'),directory=bar.querySelector('#directory');
function toggle(open){
 directory.hidden=!open;menu.setAttribute('aria-expanded',open);menu.textContent=open?'Close ×':'Menu ☰';
}
menu.onclick=()=>toggle(directory.hidden);
directory.onclick=event=>{
 const search=event.target.closest('[data-atlas-search]');
 const localTrigger=document.querySelector('.search-trigger');
 if(search&&localTrigger&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){
   event.preventDefault();
   toggle(false);
   menu.focus();
   localTrigger.click();
   return;
 }
 toggle(false);
};
document.addEventListener('pointerdown',e=>{if(!bar.contains(e.target))toggle(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!directory.hidden){toggle(false);menu.focus()}});
bar.addEventListener('focusout',e=>{if(e.relatedTarget&&!bar.contains(e.relatedTarget))toggle(false)});
const theme=bar.querySelector('.palette');
function apply(){
 let choice;
 try{choice=localStorage.getItem('orbit-theme')}catch{}
 const cloudPage=document.body.matches('#dashboard, [data-topic], [data-atlas-shell]');
 const light=choice?choice==='light':!cloudPage&&!system.matches;
 document.documentElement.dataset.atlas=light?'light':'dark';
 theme.setAttribute('aria-pressed',String(!light));
 document.body.classList.toggle('light',light);
 theme.textContent=light?'☾':'☀';
 window.dispatchEvent(new Event('atlas-theme'));
}
const system=matchMedia('(prefers-color-scheme: dark)');
system.addEventListener('change',apply);
theme.onclick=()=>{
 const next=document.body.classList.contains('light')?'dark':'light';
 try{localStorage.setItem('orbit-theme',next);apply()}catch{
   document.body.classList.toggle('light',next==='light');
   document.documentElement.dataset.atlas=next;
   theme.textContent=next==='light'?'☾':'☀';
 }
};
apply();window.addEventListener('pageshow',apply);
window.addEventListener('storage',event=>{
 if(event.key==='orbit-theme'||event.key===null)apply();
});
function markRoute(){
 if(current!=='solar-system')return;
 const hash=location.hash;
 const section=document.getElementById(hash.slice(1))?.closest('main > section');
 const isLab=hash==='#space-lab'||section?.id==='space-lab'||hash.endsWith('-lab');
 const isCatalog=hash==='#explore'||section?.id==='explore';
 const active=isLab?'#space-lab':isCatalog?'#explore':'';
 document.body.toggleAttribute('data-atlas-content', Boolean(active));
 for(const a of bar.querySelectorAll('a[href^="solar-system.html"]')){
   if(a.hash===active)a.setAttribute('aria-current','page');
   else a.removeAttribute('aria-current');
 }
 toggle(false);
}
markRoute();
window.addEventListener('hashchange',markRoute);
const ist=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',timeStyle:'medium'});
const clock=bar.querySelector('time');
let clockTimer;
function tick(){
 clearTimeout(clockTimer);
 if(document.hidden)return;
 clock.textContent=ist.format(Date.now())+' IST';
 clockTimer=setTimeout(tick,1000-Date.now()%1000);
}
document.addEventListener('visibilitychange',tick);
tick();

const lookup=document.getElementById('lookup');
if(lookup){
 const search=lookup.querySelector('input');
 search.setAttribute('aria-keyshortcuts','/');
 document.addEventListener('keydown',e=>{
   if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target.closest('input,textarea,select,[contenteditable]')&&!document.querySelector('dialog[open]')){
     e.preventDefault();search.focus();
   }
 });
}
const cover=document.querySelector('.topic-cover>div');
const sections=Array.from(document.querySelectorAll('main>.block,main>#atlas,main>.luna:not(#lunar-view)'));
if(cover&&sections.length){
 const links=document.createElement('div');
 links.className='atlas-jumps';
 sections.forEach((section,i)=>{
   const heading=section.querySelector('h2');
   if(!heading)return;
   section.id||='chapter-'+i;
   const anchor=document.createElement('a');
   anchor.href='#'+section.id;anchor.textContent=heading.textContent+' ↓';links.append(anchor);
 });
 cover.append(links);
}

if (document.body.hasAttribute('data-topic')) {
  import('./topic-motion.js').catch(() => {});
  import('./home-hero-reveal.js').catch(() => {});
}
