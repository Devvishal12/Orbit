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
<div id="directory" role="navigation" aria-label="All pages" hidden>${pages.map(link).join('')}<a href="solar-system.html#space-lab">Space Lab</a><a href="solar-system.html#explore">Full catalog</a></div>`;
const menu=bar.querySelector('.sections'),directory=bar.querySelector('#directory');
function toggle(open){
 directory.hidden=!open;menu.setAttribute('aria-expanded',open);menu.textContent=open?'Close ×':'Menu ☰';
}
menu.onclick=()=>toggle(directory.hidden);
directory.onclick=()=>toggle(false);
document.addEventListener('pointerdown',e=>{if(!bar.contains(e.target))toggle(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!directory.hidden){toggle(false);menu.focus()}});
bar.addEventListener('focusout',e=>{if(e.relatedTarget&&!bar.contains(e.relatedTarget))toggle(false)});
const theme=bar.querySelector('.palette');
function apply(){
 const light=localStorage.getItem('orbit-theme')==='light';
 document.body.classList.toggle('light',light);
 theme.textContent=light?'☾':'☀';
}
theme.onclick=()=>{localStorage.setItem('orbit-theme',document.body.classList.contains('light')?'dark':'light');apply()};
apply();window.addEventListener('pageshow',apply);
const ist=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',timeStyle:'medium'});
function tick(){bar.querySelector('time').textContent=ist.format(Date.now())+' IST'}
tick();setInterval(tick,1000);
