const systems={
 jupiter:[
  ['Great Red Spot','South tropical belt · 22° S','Two opposing jet streams confine a long-lived anticyclone. Watch the oval turn counterclockwise in this north-up view. Its diameter and color change over time.','oval'],
  ['North polar cyclones','Juno · infrared view','Eight cyclones surround a central cyclone in Juno’s northern observations. Switch poles to compare the arrangement.','north'],
  ['South polar cyclones','Juno · first polar maps','Five large storms formed a pentagon around the southern cyclone in the initial maps. Later observations showed that this configuration can change.','south'],
  ['Belts and zones','Zonal circulation','Bright ammonia clouds mark many zones. The darker belts reveal different cloud layers. Adjacent jets shear the boundaries in opposite directions.','jets']
 ],
 saturn:[
  ['Hexagonal jet','North pole · about 78° N','The six-sided boundary is a wave in a fast jet. Follow the moving tracers around the almost stationary outline and compare their motion with the vortex at its center.','hex'],
  ['Equatorial jet','Cassini · cloud tracking','Saturn’s broad equatorial current can approach 500 m/s. Haze makes the surrounding bands less distinct than those of Jupiter.','jets'],
  ['Great White Spot','Northern midlatitudes · 2010–11','Deep convection carried bright clouds upward. The head of the eruption left a spreading turbulent wake that eventually wrapped around the planet.','plume']
 ],
 uranus:[
  ['Polar haze','Northern summer approach','The bright polar cap changes with the seasons. The axis is tipped about 98° to the orbital normal, so each pole experiences decades of daylight and darkness.','cap'],
  ['Reversing winds','Equator to high latitudes','Near the equator winds blow west relative to the interior. At higher latitudes they reverse. Track the direction of the thin white cloud streaks.','jets'],
  ['Methane ice','Midlatitude clouds','Rising methane-rich gas cools and condenses into bright clouds. Infrared images reveal detail that is faint at visible wavelengths.','plume']
 ],
 neptune:[
  ['Great Dark Spot','Voyager 2 · 1989 · about 20° S','This southern vortex disappeared before Hubble looked again in 1994. Bright companion clouds form where air rises over the disturbance and methane freezes.','oval'],
  ['Westward jet','Equatorial winds','Cloud tracking reveals an intense westward current at low latitudes. Winds on Neptune can exceed 2,000 km/h. The arrows of motion here indicate relative drift.','jets'],
  ['Scooter','Voyager 2 · 1989 · about 42° S','A bright cloud system raced around the planet in about 16 hours. It traced a different current from the larger dark vortex.','plume']
 ]
};
const tau=2*Math.PI;
export function giantWeather(id,ctx,sphere,control,message,source){
 const rows=systems[id],pick=control('Weather system',rows.map(r=>r[0]));
 const speed=control('Playback speed',{min:.5,max:3,step:.5},1);
 const names={jupiter:'Juno',saturn:'Cassini',uranus:'Voyager 2',neptune:'Voyager 2'};
 const slug={jupiter:'juno',saturn:'cassini',uranus:'voyager'};
 source.href='https://science.nasa.gov/mission/'+(slug[id]||'voyager')+'/';
 source.textContent='NASA · '+names[id]+' ↗';
 const colors={jupiter:'#dda67d',saturn:'#ecce91',uranus:'#8fdedc',neptune:'#4570cf'};
 let start=0,elapsed=0;
 function vortex(x,y,w,h,shade,t){
   ctx.save();ctx.translate(x,y);ctx.scale(w,h);
   const g=ctx.createRadialGradient(0,0,0,0,0,1);
   g.addColorStop(0,shade);g.addColorStop(.77,shade+'ef');g.addColorStop(1,shade+'00');
   ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);
   ctx.lineWidth=.024;
   for(let k=0;k<36;k++){
     const r=.11+.023*k,a=k*2.4+t*(1.9-r);
     ctx.strokeStyle=k%3?'#fff4de82':'#ffce9290';
     ctx.beginPath();ctx.arc(0,0,r,a,a+.55+k%5*.24);ctx.stroke();
   }
   ctx.restore();
 }
 function explain(){
   const [,region,note]=rows[pick()];
   message(region+' · '+speed()+'×',note+'\n\nIllustrative flow • sizes and speeds exaggerated. No live feed.');
 }
 function scene(time){
   elapsed+=Math.max(0,time-start)*speed();start=time;
   const t=elapsed,key=rows[pick()][3],color=colors[id];
   const polar=['north','south','hex'].includes(key);
   ctx.save();ctx.translate(400,232);
   if(polar){
     const bg=ctx.createRadialGradient(0,0,20,0,0,200);
     bg.addColorStop(0,'#142339');bg.addColorStop(.75,color+'94');bg.addColorStop(1,'#111b2e');
     ctx.fillStyle=bg;ctx.beginPath();ctx.arc(0,0,200,0,tau);ctx.fill();
     const hex=key==='hex',n=hex?6:key==='north'?8:5;
     vortex(0,0,hex?62:55,hex?62:55,'#452923',-t);
     for(let i=0;i<n;i++){
       const a=i*tau/n;
       if(!hex){
         const r=n===8?49:66;
         vortex(125*Math.cos(a),125*Math.sin(a),r,r,'#572d20',-t*(.68+.04*i));
       }else{
         ctx.save();ctx.rotate(a);
         for(let j=0;j<55;j++){
           const k=(j/55+t*.45)%1;
           ctx.fillStyle=j%3?'#ffe1a6':'#bfddcd';
           ctx.fillRect(140+5*Math.cos(j*7),155*(.5-k),2,6);
         }
         ctx.restore();
       }
     }
   }else{
     sphere(id,0,0,200,t*.008);
     ctx.beginPath();ctx.arc(0,0,200,0,tau);ctx.clip();
     const ice=id==='uranus'||id==='neptune';
     for(let i=0;i<330;i++){
       const y=i*73%390-195,w=Math.sqrt(40000-y*y);
       const lat=Math.asin(y/200);
       const drift=ice?(.45-1.15*Math.cos(3*lat)):id==='saturn'?(.28+1.2*Math.exp(-lat*lat*16)):.75*Math.sin(13*lat);
       const x=((i*.618+t*drift*.12)%1+1)%1*2*w-w;
       ctx.fillStyle=i%4?'#fff9ee88':color;
       ctx.fillRect(x,y,4+14*Math.abs(drift),1.6);
     }
     if(key==='oval'){
       const blue=id==='neptune';
       vortex(-22,70,blue?78:67,40,blue?'#101c59':'#b54422',-t);
       if(blue)vortex(13,25,62,10,'#cde9ff',t*.3);
     }
     if(key==='cap'){
       const cap=ctx.createLinearGradient(0,-200,0,-60);
       cap.addColorStop(0,'#f5fffdfa');cap.addColorStop(1,'#b2ffff00');
       ctx.fillStyle=cap;ctx.fillRect(-200,-200,400,140);
     }
     if(key==='plume'){
       const y=id==='neptune'?133:-110;
       for(let i=0;i<70;i++){
         const x=((t*54+340-i*3)%340)-170;
         ctx.fillStyle='rgba(255,255,247,'+(.75-i*.01)+')';
         ctx.beginPath();ctx.ellipse(x,y+Math.sin(i*.5+t)*6,12,3+i%7,0,0,tau);ctx.fill();
       }
     }
   }
   ctx.restore();ctx.textAlign='center';ctx.fillStyle='#fff';ctx.font='21px system-ui';
   ctx.fillText(polar?'Polar projection · schematic':rows[pick()][0],400,463);
 }
 return {scene,explain};
}

export const moonNotes={
 Io:'Tidal flexing heats Io and powers active volcanoes. Io circles Jupiter four times while Europa makes two orbits and Ganymede makes one.',
 Europa:'Jupiter’s tides flex the fractured ice shell. Magnetic measurements support a salty ocean beneath it.',
 Ganymede:'The largest moon in the Solar System has its own magnetic field within the field of Jupiter.',
 Callisto:'Its ancient cratered surface records heavy bombardment. It lies outside the inner three moons’ 4:2:1 resonance.',
 Enceladus:'South polar fractures vent water vapor and ice from a subsurface ocean into Saturn’s E ring.',
 Rhea:'Rhea is an icy, heavily cratered world. Long bright markings trace fractured terrain.',
 Titan:'Liquid methane and ethane gather in lakes under a thick nitrogen atmosphere.',
 Iapetus:'A dark leading hemisphere contrasts with bright ice on the trailing side. A ridge follows its equator.',
 Miranda:'Cliffs and enormous grooved regions called coronae cut into older cratered terrain.',
 Ariel:'Canyons and smooth valley floors point to past internal activity.',
 Umbriel:'A bright ring of material in Wunda crater contrasts with the dark surrounding surface.',
 Titania:'Large faults suggest that this icy moon expanded as its interior evolved.',
 Oberon:'Dark deposits fill some large craters. Bright rays extend across its ancient terrain.',
 Proteus:'Its irregular outline and large Pharos crater survived a major impact.',
 Triton:'Its backward orbit suggests capture. Voyager 2 saw dark plumes above its nitrogen ice.'
};
