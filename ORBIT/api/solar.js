// Fixed upstreams only. Cache a common observing window for all visitors.
module.exports=async function solar(req,res){
 const fetchJSON=async url=>{
   const response=await fetch(url,{signal:AbortSignal.timeout(6500)});
   if(!response.ok)throw Error('Unavailable');
   return response.json();
 };
 const api='https://api.helioviewer.org/v2/';
 const swpc='https://services.swpc.noaa.gov/';
 const cache=()=>res.setHeader('Cache-Control','public, s-maxage=300, stale-while-revalidate=600');
 if(req.query.history==='1'){
   const [events,cycle,forecast]=await Promise.allSettled([
     fetchJSON(swpc+'json/goes/primary/xray-flares-7-day.json'),
     fetchJSON(swpc+'json/solar-cycle/observed-solar-cycle-indices.json'),
     fetchJSON(swpc+'products/noaa-planetary-k-index-forecast.json')
   ]);
   cache();
   return res.json({
     events:events.value?.filter(e=>e.max_time&&e.max_class).map(({max_time,max_class})=>[max_time,max_class]).reverse(),
     cycle:cycle.value?.slice(-264).filter(e=>e.ssn>=0).map(e=>[e['time-tag'],e.ssn]),
     forecast:forecast.value?.filter(e=>e.observed==='predicted').map(e=>[e.time_tag+'Z',e.kp])
   });
 }
 const band=String(req.query.band||171);
 const source=new Map([['171',10],['193',11],['211',12],['304',13]]).get(band);
 const when=Number(req.query.at||Date.now());
 if(!source||!Number.isFinite(when)||Math.abs(Date.now()-when)>9*86400000)return res.status(400).json({});
 const date=new Date(when).toISOString().slice(0,19)+'Z';
 const [image,goes]=await Promise.allSettled([
   fetchJSON(api+'getClosestImage/?sourceId='+source+'&date='+date),
   req.query.band?null:fetchJSON('https://services.swpc.noaa.gov/json/goes/primary/xray-flares-latest.json')
 ]);
 const data={};
 if(image.value?.date&&image.value.name==='AIA '+band){
   const utc=image.value.date.replace(' ','T').slice(0,19)+'Z';
   if(Number.isFinite(Date.parse(utc))&&(!req.query.at||Math.abs(Date.parse(utc)-when)<900000)){
     data.observed=utc;
     data.image=api+'takeScreenshot/?date='+utc+'&imageScale=3&layers=%5B'+source+',1,100%5D&x1=-1152&x2=1152&y1=-1152&y2=1152&display=true';
   }
 }
 const reading=goes.value?.[0];
 if(reading?.time_tag){
   const {time_tag,satellite,current_class,max_time,max_class}=reading;
   data.flux={time_tag,satellite,current_class,max_time,max_class};
 }
 res.setHeader('Cache-Control','public, s-maxage=300, stale-while-revalidate=600');
 res.status(data.image||data.flux?200:503).json(data);
};

module.exports = require('../server/public-cache.cjs').cachePublic('solar', module.exports);
