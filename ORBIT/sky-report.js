const el=id=>document.getElementById(id);
const base='https://services.swpc.noaa.gov/';
const clock=new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});
const ist=t=>clock.format(new Date(t))+' IST';
async function request(url,plain=false){
 const res=await fetch(url,{signal:AbortSignal.timeout(15000)});
 if(!res.ok)throw Error();
 return plain?res.text():res.json();
}
async function report(id,path,render){
 const node=el(id);
 if(!node.textContent)node.textContent='Loading…';
 try{render(node,await request(base+path,path.endsWith('.txt')))}
 catch{node.textContent='NOAA data temporarily unavailable.'}
}
let spots=false;
function picture(id,url){
 const img=el(id);
 img.onerror=()=>{img.alt='Image temporarily unavailable. Retrying on next update.'};
 img.src=url;
}
function disk(){
 el('spots').setAttribute('aria-pressed',spots);
 el('corona').setAttribute('aria-pressed',!spots);
 el('band').textContent=spots?'Visible light reveals dark sunspot groups on the photosphere.':'Extreme ultraviolet reveals hot coronal loops and darker coronal holes.';
 picture('solarDisk','https://sdo.gsfc.nasa.gov/assets/img/latest/latest_512_'+(spots?'HMIIC':'0193')+'.jpg');
}
el('spots').onclick=()=>{spots=true;disk()};
el('corona').onclick=()=>{spots=false;disk()};
let grid,place,searchId=0;
function nearby(){
 const node=el('localOval');
 if(!place){node.textContent='';return}
 if(!grid){node.textContent='Local aurora forecast unavailable.';return}
 const x=(Math.round(place.longitude)+360)%360,y=Math.round(place.latitude);
 const point=grid.coordinates.find(([lon,lat])=>lon===x&&lat===y);
 const time=grid['Forecast Time'];
 node.textContent=point&&Number.isFinite(point[2])?
  (Date.parse(time)<Date.now()?'Past forecast':'Forecast')+' · '+ist(time)+' · Overhead aurora '+point[2]+'%':
  'No forecast for this location.';
}
async function selectPlace(city){
 place=city;nearby();
 const hours=el('sunHours');
 hours.textContent='Looking up daylight…';
 try{
  const {daily}=await request('https://api.open-meteo.com/v1/forecast?latitude='+city.latitude+'&longitude='+city.longitude+'&daily=sunrise,sunset&timezone=auto&forecast_days=1&timeformat=unixtime');
  if(city!==place)return;
  const event=t=>t?ist(t*1000):'No event reported';
  hours.textContent='Sunrise · '+event(daily.sunrise[0])+' / Sunset · '+event(daily.sunset[0]);
 }catch{if(city===place)hours.textContent='Daylight data unavailable.'}
}
el('placeForm').onsubmit=async e=>{
 e.preventDefault();
 const id=++searchId,menu=el('places'),status=el('sunHours');
 menu.hidden=true;place=null;nearby();status.textContent='Searching…';
 try{
  const {results}=await request('https://geocoding-api.open-meteo.com/v1/search?name='+encodeURIComponent(el('town').value.trim())+'&count=8');
  if(id!==searchId)return;
  if(!results?.length){status.textContent='No matches. Try a nearby town.';return}
  menu.replaceChildren(...results.map(c=>new Option([c.name,c.admin1,c.country].filter(Boolean).join(', '))));
  menu.hidden=false;
  menu.onchange=()=>selectPlace(results[menu.selectedIndex]);
  menu.onchange();
 }catch{if(id===searchId)status.textContent='City search unavailable. Please retry.'}
};
el('transit').oninput=()=>{
 const speed=Number(el('transit').value);
 el('velocity').value=speed+' km/s';
 el('arrival').textContent='Transit time ≈ '+(149600000/speed/3600).toFixed(1)+' hours';
};
el('transit').oninput();
function update(){
 disk();
 for(const pole of ['north','south'])picture(pole+'Map',base+'images/animations/ovation/'+pole+'/latest.jpg');
 request(base+'json/ovation_aurora_latest.json').then(data=>{grid=data}).catch(()=>{grid=null}).finally(nearby);
 report('regions','json/solar_regions.json',(node,data)=>{
  const date=data.map(r=>r.observed_date).sort().at(-1);
  const rows=data.filter(r=>r.observed_date===date&&r.region);
  el('regionDay').textContent=date?date+' UTC · '+rows.length+' reported regions':'';
  node.textContent=rows.map(r=>'AR '+r.region+' · '+r.location+' · '+(r.number_spots??'—')+' spots').join('\n')||'No regions reported.';
 });
 report('peaks','json/goes/primary/xray-flares-7-day.json',(node,data)=>{
  node.textContent=data.filter(r=>r.max_time&&r.max_class).sort((a,b)=>Date.parse(b.max_time)-Date.parse(a.max_time)).map(r=>r.max_class+' · '+ist(r.max_time)).join('\n')||'No peaks reported.';
 });
 report('warnings','products/alerts.json',(node,data)=>{
  node.replaceChildren(...data.slice(0,12).map(row=>{
   const item=document.createElement('details'),title=document.createElement('summary');
   const text=row.message.split(/\r?\n/).find(s=>/^(WATCH|WARNING|ALERT|SUMMARY|EXTENDED|CONTINUED|CANCEL)/i.test(s));
   title.textContent=(text||row.product_id)+' · '+ist(row.issue_datetime.replace(' ','T')+'Z');
   item.append(title,document.createTextNode(row.message));return item;
  }));
  if(!data.length)node.textContent='No recent bulletins.';
 });
 report('monthly','text/27-day-outlook.txt',(node,text)=>{
  node.textContent=text.split('\n').filter(line=>/^\d{4}/.test(line)).map(line=>{
   const [year,month,day,flux,a,kp]=line.trim().split(/\s+/);
   return day+' '+month+' '+year+' · Flux '+flux+' · A '+a+' · Kp '+kp;
  }).join('\n')||'Outlook unavailable.';
 });
 report('nextDay','products/noaa-planetary-k-index-forecast.json',(node,data)=>{
  const now=Date.now();
  const rows=data.filter(r=>r.observed==='predicted'&&Number.isFinite(r.kp)&&Date.parse(r.time_tag+'Z')+10800000>now&&Date.parse(r.time_tag+'Z')<now+86400000);
  const peak=rows.sort((a,b)=>b.kp-a.kp)[0];
  node.textContent=peak?'Next 24 hours · Highest forecast Kp '+peak.kp+' · Three-hour window starting '+ist(peak.time_tag+'Z'):'No upcoming forecast intervals available.';
 });
}
update();
setInterval(()=>{if(!document.hidden)update()},600000);
