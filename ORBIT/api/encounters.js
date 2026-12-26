// Keep JPL requests sequential and share results across visitors.
module.exports=async function encounters(req,res){
 const data={checked:Date.now()};
 async function get(path){
   const response=await fetch('https://ssd-api.jpl.nasa.gov/'+path,{signal:AbortSignal.timeout(4200)});
   if(!response.ok)throw Error('JPL unavailable');
   return response.json();
 }
 try{
   const cad=await get('cad.api?date-max=%2B91&dist-max=0.05&diameter=true&kind=a');
   data.passes=(cad.data||[]).map(row=>{
     const {des,jd,dist,v_rel,diameter,t_sigma_f}=Object.fromEntries(cad.fields.map((key,i)=>[key,row[i]]));
     return {des,time:Math.round((jd-2440587.5)*86400000),km:Math.round(dist*149597870.7),speed:+v_rel,diameter,sigma:t_sigma_f};
   }).sort((a,b)=>a.time-b.time);
 }catch{data.passes=null}
 try{
   const risk=await get('sentry.api?ps-min=-4');
   data.risk=(risk.data||[]).sort((a,b)=>b.ps_cum-a.ps_cum).slice(0,6).map(({des,range,ip,ps_cum})=>({des,range,ip,ps_cum}));
 }catch{data.risk=null}
 res.setHeader('Cache-Control','public, s-maxage=900, stale-while-revalidate=120');
 res.status(data.passes||data.risk?200:503).json(data);
};

module.exports = require('../server/public-cache.cjs').cachePublic('encounters', module.exports);
