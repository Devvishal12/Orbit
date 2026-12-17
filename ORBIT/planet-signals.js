const archive='https://space.physics.uiowa.edu/space-audio/';
const tracks={
 earth:['Earth chorus','Magnetospheric plasma waves produce rising chirps when played through a speaker.',archive+'sounds/EarthChorus/earchor.mp3',archive+'sounds/'],
 mars:['Perseverance · Sol 16','A microphone recorded the rover driving on Mars. These are edited highlights.','https://assets.science.nasa.gov/content/dam/science/psd/mars/downloadable_items/4/5/45857_FILTERED_HIGHLIGHTS_-_Sol16RoverDriveHighlights.mp3','https://science.nasa.gov/resource/sounds-of-perseverance-mars-rover-driving-sol-16-90-second-highlights/'],
 jupiter:['Jovian chorus','Compare the repeating tones of plasma waves with the turbulent crossing where the solar wind slows down.',archive+'sounds/JupiterChorus/jov-chor.mp3',archive+'sounds/'],
 saturn:['Cassini · Kilometric radiation','Electrons moving along Saturn’s magnetic field generate radio emissions. Cassini measurements were shifted into audible frequencies.',archive+'cassini/SKR1/SKR-03-324.wav',archive+'cassini/SKR1/'],
 venus:['Parker Solar Probe','The probe crossed the upper atmosphere and detected a radio signal from the ionosphere in July 2020.','z5vK6-wuoOE','https://www.nasa.gov/solar-system/nasas-parker-solar-probe-discovers-natural-radio-emission-in-venus-atmosphere/'],
 uranus:['Voyager 2 · January 1986','Follow the plasma wave instrument through the Uranus encounter, January 23–29. The audio represents electrical signals in the surrounding plasma.','JBFHG_Oraw0',archive],
 neptune:['Voyager 2 · August 1989','Follow the plasma wave instrument during the Neptune encounter, August 23–25. Look for changes as Voyager moves through the magnetosphere.','dJ8Dz5ZmqGM',archive]
};
export function signals(id,name,hours,media,tools,source,message){
 const [label,note,url,ref]=tracks[id]||['Rotation sonification','No verified Mercury recording is included. The synthesizer below uses Mercury’s rotation period.'];
 const heading=document.createElement('strong');
 heading.textContent=name+' / '+label;media.append(heading);
 const audio=document.createElement('audio');
 let context,video;
 const tone=document.createElement('button');
 const reset=()=>{context?.close();context=null;tone.textContent='Play data tone'};
 function stop(){audio.pause();video?.remove();video=null;reset()}
 reset();
 if(ref){
   source.href=ref;source.textContent=(ref.startsWith(archive)?'University of Iowa':'NASA')+' · source ↗';
   if(url.startsWith('https')){
     audio.controls=true;audio.preload='none';audio.src=url;
     audio.onplay=reset;
     const status=document.createElement('span');
     audio.onerror=()=>{status.textContent='Clip unavailable. Open the source below or play the data tone.'};
     if(id==='jupiter'){
       const menu=document.createElement('select');
       menu.setAttribute('aria-label','Jupiter recording');
       menu.add(new Option('Jovian chorus',url));
       menu.add(new Option('Bow shock crossing',archive+'sounds/JupiterBowShock/jovbow.mp3'));
       menu.onchange=()=>{stop();status.textContent='';heading.textContent=name+' / '+menu.selectedOptions[0].text;audio.src=menu.value};
       media.append(menu);
     }
     media.append(audio,status);
   }else{
     const load=document.createElement('button'),link=document.createElement('a');
     link.href='https://www.youtube.com/watch?v='+url;link.target='_blank';link.rel='noopener';link.textContent='Open encounter on YouTube ↗';
     load.textContent='Load mission player';
     load.onclick=()=>{
       stop();video=document.createElement('iframe');video.title=name+' · '+label;
       video.src='https://www.youtube-nocookie.com/embed/'+url;
       video.allowFullscreen=true;media.insertBefore(video,link);
     };
     media.append(load,link);
   }
 }
 const frequency=110*Math.sqrt(24/Math.abs(hours));
 const caption=document.createElement('span');
 caption.textContent='Synthesized · '+frequency.toFixed(1)+' Hz · '+Math.abs(hours)+' h rotation';
 media.append(caption);
 tone.onclick=()=>{
   if(context)return stop();
   stop();
   if(!window.AudioContext){tone.textContent='Synthesis unavailable';return}
   context=new AudioContext();
   const gain=context.createGain();gain.gain.value=.045;gain.connect(context.destination);
   for(const factor of [1,2,3]){
     const osc=context.createOscillator(),level=context.createGain();
     level.gain.value=1/factor;osc.frequency.value=frequency*factor;
     osc.connect(level).connect(gain);osc.start();
   }
   tone.textContent='Stop data tone';
 };
 tools.append(tone);
 message(!url?'Data tone only':id==='mars'?'Microphone recording':'Spacecraft signals converted to audio',note+'\n\nData tone · A 24-hour rotation maps to 110 Hz. Four times faster raises the tone by one octave.');
 return stop;
}
