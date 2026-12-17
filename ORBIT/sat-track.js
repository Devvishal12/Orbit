const $=id=>document.getElementById(id);
const fleet=[
 [25544,'ISS','International Space Station · microgravity research'],
 [48274,'Tiangong','Tianhe core module · China’s space station'],
 [20580,'Hubble','Space telescope · visible, ultraviolet and infrared astronomy'],
 [39084,'Landsat 8','Earth imaging · land cover and surface temperature'],
 [40697,'Sentinel-2A','Multispectral imaging · vegetation and coasts'],
 [43013,'NOAA-20','Polar weather observations · clouds and atmospheric profiles']
];
const cities=[['Muzaffarpur',26.12,85.39],['Delhi',28.61,77.21],['Patna',25.59,85.14],['Mumbai',19.08,72.88],['Bengaluru',12.97,77.59],['Kolkata',22.57,88.36],['Chennai',13.08,80.27],['Custom coordinates']];
const pick=$('satPick'),city=$('citySat'),offset=$('previewSat'),status=$('satStatus');
fleet.forEach(([id,name])=>pick.add(new Option(name+' · '+id,id)));
cities.forEach(([name],i)=>city.add(new Option(name,i)));
const labels=[...document.querySelectorAll('#readouts strong')];
const format=new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
const rad=Math.PI/180;
let sat,record,observer,revision=0,lastPath=0,lastPass=0,visible=false;
function position(t){
 const d=new Date(t),state=sat.propagate(record,d);
 if(!state?.position||!state.velocity)throw Error();
 return {state,angle:sat.gstime(d)};
}
function point(t){
 const {state,angle}=position(t);
 const {latitude,longitude,height}=sat.eciToGeodetic(state.position,angle);
 const {x,y,z}=state.velocity;
 return {x:500+longitude*500/Math.PI,y:250-latitude*500/Math.PI,lat:latitude/rad,lon:longitude/rad,height,speed:Math.hypot(x,y,z)};
}
function track(t,start,end){
 let path='',prev;
 for(let i=start;i<=end;i+=.5){
   const p=point(t+i*60000);
   path+=(!prev||Math.abs(p.x-prev.x)>500?'M':'L')+p.x.toFixed(2)+' '+p.y.toFixed(2);
   prev=p;
 }
 return path;
}
function look(t){
 const {state,angle}=position(t);
 return sat.ecfToLookAngles(observer,sat.eciToEcf(state.position,angle));
}
function predict(){
 const list=$('passList');list.replaceChildren();
 if(!record||!observer)return;
 const now=Date.now();lastPass=now;
 let pass;
 for(let i=0;i<=2880;i++){
   const time=now+i*30000;
   const elevation=look(time).elevation/rad;
   if(elevation>=10){
     pass??={start:time,peak:0};
     if(elevation>pass.peak){pass.peak=elevation;pass.at=time}
   }
   if(pass&&(elevation<10||i===2880)){
     const row=document.createElement('div');
     row.textContent=(pass.start===now?'In progress':format.format(pass.start))+' → '+(elevation>=10?'continues beyond window':format.format(time-30000))+' · Peak '+pass.peak.toFixed(1)+'° at '+format.format(pass.at);
     list.append(row);pass=null;
   }
 }
 if(!list.childElementCount)list.textContent='No pass above 10° in the next 24 hours.';
}
function render(force=false){
 if(!record||document.hidden||(!visible&&!force))return;
 try{
   const now=Date.now(),t=now+offset.value*60000,p=point(t);
   $('clockSat').textContent=format.format(t)+' IST · '+(+offset.value?'Preview':'Current estimate');
   $('orbiter').setAttribute('transform','translate('+p.x+' '+p.y+')');
   [p.lat.toFixed(3)+'°',p.lon.toFixed(3)+'°',Math.round(p.height)+' km',p.speed.toFixed(2)+' km/s'].forEach((value,i)=>labels[i].textContent=value);
   $('below').href='https://www.openstreetmap.org/?mlat='+p.lat+'&mlon='+p.lon+'#map=4/'+p.lat+'/'+p.lon;
   if(observer){
     const a=look(t);
     $('sight').textContent='At map time · elevation '+(a.elevation/rad).toFixed(1)+'° · bearing '+(a.azimuth/rad).toFixed(1)+'° · '+Math.round(a.rangeSat)+' km from observer';
   }
   if(force||now-lastPath>=15000){
     $('past').setAttribute('d',track(t,-30,0));$('future').setAttribute('d',track(t,0,90));lastPath=now;
   }
   if(now-lastPass>300000)predict();
 }catch{clearMap();status.textContent='Orbit calculation unavailable. Select another satellite or retry later.'}
}
function clearMap(){
 record=null;lastPass=0;
 for(const label of labels)label.textContent='—';
 $('clockSat').textContent=$('sight').textContent=$('passList').textContent='';
 $('past').removeAttribute('d');$('future').removeAttribute('d');
 $('orbiter').setAttribute('transform','translate(-50 -50)');$('below').removeAttribute('href');
}
async function refresh(){
 const id=++revision;
 clearMap();status.textContent='Updating orbital elements…';
 $('purpose').textContent=fleet[pick.selectedIndex][2];
 try{
   sat=window.satellite;
   if(!sat)throw Error();
   const response=await fetch('/api/orbit-elements?id='+pick.value,{signal:AbortSignal.timeout(15000)});
   const {a,b,source}=await response.json();
   if(id!==revision)return;
   const orbit=sat.twoline2satrec(a,b);
   const epoch=(orbit.jdsatepoch-2440587.5)*86400000;
   if(!Number.isFinite(epoch)||Math.abs(Date.now()-epoch)>7*86400000)throw Error();
   record=orbit;
   status.textContent=source+' · Orbital epoch '+format.format(epoch)+' IST · SGP4 prediction';
   render(true);
 }catch{if(id===revision)status.textContent='Recent orbital elements or calculation library unavailable. Try a different spacecraft.'}
}
function locationChange(){
 const lat=$('northSat'),lon=$('eastSat');
 if(!lat.reportValidity()||!lon.reportValidity())return;
 observer={latitude:lat.value*rad,longitude:lon.value*rad,height:0};
 $('observerDot').setAttribute('transform','translate('+(500+lon.value*1000/360)+' '+(250-lat.value*500/180)+')');
 lastPass=0;render(true);
}
city.onchange=()=>{
 if(city.selectedIndex===cities.length-1){$('northSat').focus();return}
 const [,lat,lon]=cities[city.selectedIndex];
 $('northSat').value=lat;$('eastSat').value=lon;locationChange();
};
$('northSat').oninput=$('eastSat').oninput=()=>{city.selectedIndex=cities.length-1};
$('predictSat').onclick=locationChange;
pick.onchange=refresh;
let frame;
offset.oninput=()=>{
 $('delta').textContent=+offset.value?(offset.value>0?'+':'')+offset.value+' min':'Now';
 cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>render(true));
};
$('returnNow').onclick=()=>{offset.value=0;offset.oninput()};
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;render()}).observe($('tracking'));
city.onchange();
if(document.readyState==='complete')refresh();
else window.addEventListener('load',refresh,{once:true});
setInterval(()=>render(),1000);
setInterval(()=>{if(!document.hidden)refresh()},7200000);
