// Fixed upstreams only. Cache a common observing window for all visitors.
module.exports=async function solar(req,res){
 const fetchJSON=async url=>{
   const response=await fetch(url,{signal:AbortSignal.timeout(6500)});
   if(!response.ok)throw Error('Unavailable');
   return response.json();
 };
 const api='https://api.helioviewer.org/v2/';
 const date=new Date().toISOString().slice(0,19)+'Z';
 const [image,goes]=await Promise.allSettled([
   fetchJSON(api+'getClosestImage/?sourceId=10&date='+date),
   fetchJSON('https://services.swpc.noaa.gov/json/goes/primary/xray-flares-latest.json')
 ]);
 const data={};
 if(image.value?.date&&image.value.name==='AIA 171'){
   const utc=image.value.date.replace(' ','T').slice(0,19)+'Z';
   if(Number.isFinite(Date.parse(utc))){
     data.observed=utc;
     data.image=api+'takeScreenshot/?date='+utc+'&imageScale=3&layers=%5B10,1,100%5D&x1=-1152&x2=1152&y1=-1152&y2=1152&display=true';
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
