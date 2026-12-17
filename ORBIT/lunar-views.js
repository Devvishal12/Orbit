import {RotationAxis,Illumination,MoonPhase,SearchMoonPhase} from './vendor/astronomy.js';

const rad=Math.PI/180;
let epoch,angles;
export function phaseAngle(day,duration){
 const pos=Math.min(60,day*60/duration),i=Math.min(59,Math.floor(pos));
 return angles[i]+(angles[i+1]-angles[i])*(pos-i);
}
export function sunlight(now){
 const {ra,dec,spin}=RotationAxis('Moon',now);
 const {hc,phase_fraction}=Illumination('Moon',now);
 // Resolve the Moon-to-Sun vector along the lunar node, equator and north pole.
 const a=ra*15*rad,d=dec*rad,w=spin*rad;
 const x=-hc.x,y=-hc.y,z=-hc.z;
 const along=x*Math.cos(a)+y*Math.sin(a);
 const node=y*Math.cos(a)-x*Math.sin(a);
 const equator=z*Math.cos(d)-along*Math.sin(d);
 const north=along*Math.cos(d)+z*Math.sin(d);
 const last=SearchMoonPhase(0,now,-32),next=SearchMoonPhase(0,now,32);
 const duration=(next.date-last.date)/86400000;
 // Sample the current lunation once, keeping ephemeris work out of the animation loop.
 if(last.date.toISOString().slice(0,10)!==epoch){
   epoch=last.date.toISOString().slice(0,10);
   angles=Array.from({length:61},(_,i)=>i===0?0:i===60?360:MoonPhase(new Date(+last.date+duration*i*1440000)));
 }
 return {
   duration,direction:[node*Math.cos(w)+equator*Math.sin(w),equator*Math.cos(w)-node*Math.sin(w),north],
   fraction:phase_fraction,angle:MoonPhase(now),age:(now-last.date)/86400000
 };
}

export function switcher(moons,restore){
 const get=id=>document.getElementById(id);
 const select=get('moon-select'),photo=get('portrait'),globe=get('earth-globe');
 const heading=document.querySelector('.moon-copy h1'),intro=heading.nextElementSibling;
 const original=heading.innerHTML,summary=intro.textContent;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let animation;
 for(const m of moons)select.add(new Option(m.name+' · '+m.facts.Orbits,m.id));
 function change(direction){
   const m=moons[select.selectedIndex],home=m.id==='moon';
   animation?.cancel();
   globe.hidden=!home;photo.hidden=home;
   for(const id of ['finder','shortcuts'])get(id).hidden=!home;
   if(home){
     heading.innerHTML=original;intro.textContent=summary;restore();
   }else{
     photo.alt=m.name+' orbiting '+m.facts.Orbits;photo.src='assets/'+m.id+'.webp';
     heading.textContent=m.name;
     intro.textContent=m.line+' '+m.highlight;
     get('site-title').textContent=m.facts.Orbits+' · '+m.type;
     get('site-note').textContent=m.description;
     const link=get('mission-note');
     link.hidden=false;link.href='https://science.nasa.gov/'+m.source;link.textContent='NASA profile ↗';
   }
   if(!reduced.matches)animation=(home?globe:photo).animate([
     {opacity:0,transform:'translateX('+direction*46+'px) scale(.92)'},
     {opacity:1,transform:'none'}
   ],{duration:600,easing:'cubic-bezier(.2,.7,.2,1)'});
 }
 select.onchange=()=>change(1);
 for(const [id,dir] of [['prev-moon',-1],['next-moon',1]])get(id).onclick=()=>{
   select.selectedIndex=(select.selectedIndex+dir+moons.length)%moons.length;change(dir);
 };
}
