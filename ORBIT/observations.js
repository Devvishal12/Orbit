import * as A from './vendor/astronomy.js';
const el=id=>document.getElementById(id);
const indianTime=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});
const ist=t=>indianTime.format(new Date(t))+' IST';
function rows(id,items){
 el(id).replaceChildren(...items.map(([label,value])=>{
  const row=document.createElement('div'),detail=document.createElement('span');
  row.className='reading';row.textContent=label;detail.textContent=value;row.append(detail);return row;
 }));
}
const rad=Math.PI/180;
function clocks(){
 const now=new Date();
 rows('dist',['Mercury','Venus','Earth','Mars','Jupiter','Saturn','Uranus','Neptune'].map(name=>{
  const km=name==='Earth'?0:A.GeoVector(name,now,true).Length()*149.59787;
  const {x,y,z}=A.HelioVector(name,now);
  const axis=A.RotationAxis(name,now),r=axis.ra*15*rad,d=axis.dec*rad;
  // Project planet-to-Sun vector onto the body's equatorial basis.
  const angle=Math.atan2((x*Math.cos(r)+y*Math.sin(r))*Math.sin(d)-z*Math.cos(d),x*Math.sin(r)-y*Math.cos(r))/rad;
  const minutes=Math.floor((((axis.spin-angle+180)%360+360)%360)*4);
  return [name,(km?km.toFixed(1)+' M km':'Here')+'  ·  '+String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0')];
 }));
}
function calendar(){
 const now=new Date(),items=[];
 for(const [label,search] of [['Solar eclipse',A.SearchGlobalSolarEclipse],['Lunar eclipse',A.SearchLunarEclipse]]){
  const e=search(now);items.push([label+' · '+e.kind,e.peak.date]);
 }
 const showers=[['Quadrantids',283.16],['Lyrids',32.32],['Eta Aquariids',45.5],['Perseids',140],['Orionids',208],['Leonids',235.27],['Geminids',262.2],['Ursids',270.7]];
 const sun=A.SunPosition(now).elon;
 const [name,lon]=showers.sort((a,b)=>(a[1]-sun+360)%360-(b[1]-sun+360)%360)[0];
 const peak=A.SearchSunLongitude(lon,now,100);
 if(peak)items.push([name+' · estimated peak',peak.date]);
 let best=Infinity,pair;
 for(const [a,b] of [['Venus','Mercury'],['Venus','Mars'],['Venus','Jupiter'],['Venus','Saturn'],['Mercury','Mars'],['Mercury','Jupiter'],['Mercury','Saturn'],['Mars','Jupiter'],['Mars','Saturn'],['Jupiter','Saturn']]){
  const diff=t=>A.PairLongitude(a,b,new Date(t))-180;
  let prev=diff(+now);
  for(let t=+now+86400000;t<Math.min(best+86400000,+now+366*86400000);t+=86400000){
   const v=diff(t);
   if(Math.abs(v-prev)>180){
    let lo=t-86400000,hi=t;
    while(hi-lo>30000){const mid=(lo+hi)/2;if(diff(mid)*prev>0)lo=mid;else hi=mid}
    if(hi<best){best=hi;pair=a+' + '+b+' conjunction'}break;
   }
   prev=v;
  }
 }
 if(pair)items.push([pair,best]);
 rows('sky',items.sort((a,b)=>a[1]-b[1]).map(([title,t])=>[title,ist(t)]));
}
let launch;
function countdown(){
 if(!launch)return;
 const s=Math.floor((Date.parse(launch.net)-Date.now())/1000);
 el('launch').textContent=launch.name+' · '+(s>0?Math.floor(s/86400)+'d '+new Date(s%86400*1000).toISOString().slice(11,19)+' · provisional':'Awaiting schedule update');
}
function poll(id,url,period,render){
 if(!el(id))return;
 async function update(){
  if(document.hidden)return;
  try{
   const response=await fetch(url,{signal:AbortSignal.timeout(9000)});
   if(!response.ok)throw Error();
   render(await response.json());
  }catch{if(id==='launch')launch=null;el(id).textContent='Feed unavailable · retrying automatically'}
 }
 update();setInterval(update,period);
}
poll('iss','https://api.wheretheiss.at/v1/satellites/25544',15000,d=>{
 const p=document.createElement('a');
 p.href='https://www.openstreetmap.org/?mlat='+d.latitude+'&mlon='+d.longitude+'#map=4/'+d.latitude+'/'+d.longitude;
 p.textContent=d.latitude.toFixed(2)+'°, '+d.longitude.toFixed(2)+'° ↗';
 el('iss').replaceChildren(p,' · '+Math.round(d.altitude)+' km · '+ist(d.timestamp*1000));
});
poll('solar','https://services.swpc.noaa.gov/json/goes/primary/xray-flares-latest.json',120000,([d])=>{
 el('solar').textContent=d.current_class+' · '+ist(d.time_tag)+(d.max_class?' · Latest flare peak '+d.max_class+' at '+ist(d.max_time):'');
});
poll('launch','https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=5',900000,d=>{
 launch=d.results.find(l=>Date.parse(l.net)>Date.now());if(!launch)throw Error();countdown();
});
if(el('launch'))setInterval(countdown,1000);
if(el('dist')){clocks();setInterval(clocks,30000)}
if(el('sky')){calendar();setInterval(calendar,3600000)}
