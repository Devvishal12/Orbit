// NOAA SWPC real-time solar wind at L1. Retain the instrument time, never substitute server time.
module.exports=async function wind(req,res){
  try{
    const result=await fetch('https://services.swpc.noaa.gov/json/rtsw/rtsw_wind_1m.json',{signal:AbortSignal.timeout(7500)});
    if(!result.ok)throw Error();
    const rows=await result.json();
    const sample=rows.filter(r=>r.active&&r.proton_speed>0&&r.proton_density>0&&r.proton_speed<5000&&Date.parse(r.time_tag))
      .sort((a,b)=>Date.parse(b.time_tag)-Date.parse(a.time_tag))[0];
    if(!sample)throw Error();
    const {time_tag,source,proton_speed:speed,proton_density:density}=sample;
    res.setHeader('Cache-Control','public, s-maxage=60, stale-while-revalidate=120');
    res.status(200).json({time:Date.parse(time_tag),source,speed,density});
  }catch{
    res.setHeader('Cache-Control','no-store');
    res.status(503).json({error:'Solar wind unavailable'});
  }
};
