import {withButtonFeedback} from './action-feedback.js';
const $=id=>document.getElementById(id);
const ist=new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hour12:false});
const stamp=row=>Date.parse(row.time_tag.replace(/Z?$/,'Z'));
const hour=3600000;
const feeds=[
 'json/rtsw/rtsw_wind_1m.json','json/rtsw/rtsw_mag_1m.json',
 'products/noaa-planetary-k-index.json','json/goes/primary/xrays-7-day.json',
 'products/noaa-planetary-k-index-forecast.json'
];
let selected=0,days=1;
const metrics=[
 [0,'proton_speed','Solar wind','km/s','Faster plasma streams can disturb Earth’s magnetic field.'],
 [0,'proton_density','Proton density','cm⁻³','More particles at the same speed put more pressure on the shield.'],
 [1,'bz_gsm','Magnetic Bz','nT','Negative values mean the interplanetary field points south in GSM coordinates.'],
 [2,'Kp','Planetary Kp','/ 9','Kp measures global magnetic disturbance. Storm levels begin at 5.'],
 [3,'flux','GOES X-rays','W/m²','Soft X-rays at 0.1–0.8 nm. An M-class flare peaks at or above 10⁻⁵ W/m² and an X-class flare reaches 10⁻⁴ W/m².']
].map(([source,key,title,unit,info],i)=>{
 const button=document.createElement('button');
 button.onclick=()=>{selected=i;draw()};
 $('readings').append(button);
 return {source,key,title,unit,info,button,rows:[],format:v=>(key==='flux'?v.toExponential(2):Number(v.toFixed(2)))+' '+unit};
});
function draw(){
 const m=metrics[selected];
 if(m.source<2)days=1;
 $('week').hidden=m.source<2;
 $('day').setAttribute('aria-pressed',days===1);
 $('week').setAttribute('aria-pressed',days===7);
 for(const item of metrics){
  const last=item.rows.at(-1);
  const stale=last && Date.now()-last.t>(item.key==='Kp'?6:.5)*hour;
  item.button.setAttribute('aria-pressed',item===m);
  item.button.innerHTML=item.title+'<strong>'+(last?item.format(last.v):'—')+'</strong><small>'+
   (last?ist.format(last.t)+' IST':'')+(item.failed?' · Refresh failed':stale?' · Delayed':!last?'Waiting for data':'')+'</small>';
 }
 $('metric').textContent=m.title;
 $('meaning').textContent=m.info;
 const rows=m.rows.filter(r=>r.t>Date.now()-days*24*hour);
 const cursor=$('cursor');
 cursor.disabled=!rows.length;
 $('trace').setAttribute('d','');
 $('span').textContent='';
 if(!rows.length){$('sample').textContent=m.failed?'Feed unavailable':'No recent samples';return}
 const start=rows[0].t,end=rows.at(-1).t;
 const vals=rows.map(r=>r.v),lo=Math.min(...vals),hi=Math.max(...vals);
 $('trace').setAttribute('d',rows.map(({t,v},i)=>{
  const gap=!i||t-rows[i-1].t>(m.key==='Kp'?4:.15)*hour;
  return (gap?'M':'L')+Math.round(800*(t-start)/(end-start||1))+' '+(hi===lo?75:Math.round(138-126*(v-lo)/(hi-lo)));
 }).join(' '));
 const stats=[ist.format(start)+' → '+ist.format(end)+' IST','Min '+m.format(lo),'Max '+m.format(hi)];
 $('span').replaceChildren(...stats.map(text=>{
  const label=document.createElement('span');
  label.textContent=text;
  return label;
 }));
 cursor.max=String(rows.length-1);
 cursor.value=cursor.max;
 cursor.oninput=()=>{
  const r=rows[cursor.value];
  $('sample').textContent=ist.format(r.t)+' IST · '+m.format(r.v);
 };
 cursor.oninput();
}
async function refresh(){
 if($('update').disabled)return;
 $('update').disabled=true;
 let failed=false;
 await Promise.all(feeds.map(async (path,i)=>{
  const items=metrics.filter(m=>m.source===i);
  try{
   const res=await fetch('https://services.swpc.noaa.gov/'+path,{signal:AbortSignal.timeout(18000)});
   if(!res.ok)throw Error();
   const data=await res.json();
   if(i===4){
    const future=data.filter(r=>r.observed==='predicted'&&stamp(r)+3*hour>Date.now()&&Number.isFinite(r.kp));
    if(!future.length)throw Error();
    $('outlook').replaceChildren(...future.map(r=>{
     const el=document.createElement('div');
     el.innerHTML=ist.format(stamp(r))+' IST<strong>Kp '+r.kp+'</strong>'+(r.kp>=5?'Storm range':'Below storm level');
     return el;
    }));
   }
   for(const m of items){
    const rows=data.filter(r=>r.active!==false&&(i!==3||r.energy==='0.1-0.8nm')&&Number.isFinite(r[m.key]))
     .map(r=>({t:stamp(r),v:r[m.key]})).filter(r=>r.t<=Date.now()).sort((a,b)=>a.t-b.t);
    if(!rows.length)throw Error();
    m.rows=rows;m.failed=false;
   }
  }catch{
   failed=true;
   items.forEach(m=>m.failed=true);
   if(i===4)$('outlook').textContent='Forecast unavailable. Check NOAA below.';
  }
  draw();
 }));
 $('update').disabled=false;
 return !failed;
}
$('day').onclick=()=>{days=1;draw()};
$('week').onclick=()=>{days=7;draw()};
$('update').onclick=()=>withButtonFeedback($('update'),refresh);
draw();refresh();
setInterval(()=>{if(!document.hidden)refresh()},300000);
const effects=['Quiet conditions. The solar wind still flows around Earth.','Weak grid fluctuations and minor satellite effects are possible.','High-latitude grids may see voltage alarms. Satellite drag can increase.','Navigation errors and intermittent radio disruption are possible.','Satellite orientation and power systems may need corrective action.','Widespread voltage problems and prolonged navigation disruption are possible.'];
$('scenario').onchange=()=>$('impact').textContent='Simulation · '+effects[$('scenario').value];
$('scenario').onchange();
import('./space-shield.js').catch(()=>{
 $('shield').hidden=true;
 $('modelNote').textContent='3D unavailable. Select a scenario to explore potential effects.';
});
