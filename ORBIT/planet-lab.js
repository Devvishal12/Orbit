import {giantWeather,moonNotes} from './giant-weather.js';
import {signals} from './planet-signals.js';
import {metrics,orbits,layers,history,hazards,weather,aurora} from './planet-lab-data.js';
import {planetDetails} from './planets.js';

const names=Object.keys(metrics), title=s=>s[0].toUpperCase()+s.slice(1);
const tabs=['Atmosphere','Weather','Aurora','Moon orbits','Gravity','Compare','Sounds','Sunrise & sunset','Solar storm','Spacecraft','Evolution','Survival','Rings','Planet POV'];
const root=document.createElement('article');
root.id='planet-lab';
root.innerHTML=`<style>
#planet-lab{margin:36px 0;padding:clamp(14px,3vw,32px);border:1px solid #8396ab55;border-radius:22px;background:#0b1323;color:#f3f6ff;line-height:1.55}
#planet-lab :is(button,select,input){font:inherit;max-width:100%;accent-color:#ffd5a5}
#planet-lab :is(button,select){background:#16243b;color:white;border:1px solid #a1bdd655;border-radius:14px;padding:8px 13px;cursor:pointer}
#planet-lab button[aria-pressed=true]{color:#201b16;background:#ffdbb7}
#planet-lab nav,#planet-lab .tools{display:flex;flex-wrap:wrap;gap:7px;position:static;margin:16px 0;width:auto;height:auto}
#planet-lab .bench{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:22px;align-items:center}
#planet-lab canvas,#planet-lab video{display:block;position:static;width:100%;height:auto;border-radius:16px;max-width:100%;transform:none}
#planet-lab p{font-size:16px;line-height:1.65;color:#d1dbea;max-width:60ch;white-space:pre-line}
#planet-lab a,#planet-lab output{color:#ffdab7}
#planet-lab label{display:grid;gap:4px;min-width:0;flex:1 1 150px}
#planet-lab input{width:100%}
#planet-lab h3{font-size:clamp(22px,3vw,32px);line-height:1.2;color:white;margin:8px 0}
#planet-lab [hidden]{display:none}
@media(max-width:760px){#planet-lab .bench{grid-template-columns:1fr}#planet-lab nav{flex-wrap:nowrap;overflow:auto;padding-bottom:8px}#planet-lab nav button{white-space:nowrap}}
#planet-lab{color-scheme:dark;min-width:0;box-sizing:border-box}
#planet-lab *{box-sizing:border-box;min-width:0}
#planet-lab .media:not(:empty){display:grid;gap:16px;background:#060e1b;padding:clamp(14px,3vw,28px);border:1px solid #34445a;border-radius:16px}
#planet-lab .media strong{font-size:21px;line-height:1.3}
#planet-lab .media span,#planet-lab label{font-size:14px;color:#bbc9dc}
#planet-lab .media :is(audio,iframe){width:100%;border:0}
#planet-lab iframe{aspect-ratio:16/9}
#planet-lab .media span:empty{display:none}
#planet-lab button,#planet-lab select{min-height:44px;font-size:14px}
#planet-lab :focus-visible{outline:2px solid #ffe1bc;outline-offset:3px}
#planet-lab nav{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));margin:18px 0 26px}
#planet-lab nav button{padding:6px;line-height:1.25;white-space:normal;border-radius:9px}
#planet-lab .chooser{display:none}
#planet-lab output{display:block;font-variant-numeric:tabular-nums}
#planet-lab .play{margin-right:14px}
#planet-lab .bench{align-items:start}
#planet-lab .bench>div:first-child{align-self:center}
#planet-lab p{margin:12px 0 16px}
@media(max-width:1000px){
 #planet-lab nav{display:none}
 #planet-lab .chooser{display:block;width:100%;margin:12px 0 18px;font-size:16px}
 #planet-lab .tools select{width:100%;font-size:16px}
}
</style><small>ORBIT / PLANET LAB</small><select class="chooser" aria-label="Planet experiment"></select><nav aria-label="Planet experiments"></nav>
<div class="bench"><div><canvas width="800" height="480" role="img"></canvas><div class="media"></div></div>
<div><h3></h3><div class="tools"></div><output></output><p></p><button class="play">Pause</button> <a target="_blank" rel="noopener">NASA facts ↗</a></div></div>`;
document.querySelector('.worlds .tiles').after(root);
const $=s=>root.querySelector(s),canvas=$('canvas'),ctx=canvas.getContext('2d'),tools=$('.tools'),play=$('.play'),source=$('a');
const tau=Math.PI*2, reduced=matchMedia('(prefers-reduced-motion: reduce)');
let id,index=0,visible=false,run=!reduced.matches,frame=0,last=0,time=0,draw,stopAudio;
const maps=new Map();
// Project the visible sphere once. Longitude shifts are integer texture offsets.
const globe=document.createElement('canvas');
globe.width=globe.height=320;
const pen=globe.getContext('2d'),pixels=pen.createImageData(320,320);
const projection=[];
function projectedMap(im,phase){
  if(!projection.length){
    for(let i=0;i<320*320;i++){
      const x=(i%320-159.5)/160,y=(159.5-Math.floor(i/320))/160;
      const z=Math.sqrt(1-x*x-y*y);
      if(!Number.isFinite(z))continue;
      projection.push(i,Math.floor(512+1024*Math.atan2(x,z)/tau),Math.min(511,Math.floor(256-1024*Math.asin(y)/tau))*1024);
    }
  }
  if(!im.samples){
    const tmp=document.createElement('canvas');tmp.width=1024;tmp.height=512;
    const c=tmp.getContext('2d');c.drawImage(im,0,0,1024,512);
    im.samples=new Uint32Array(c.getImageData(0,0,1024,512).data.buffer);
  }
  const buffer=new Uint32Array(pixels.data.buffer),shift=Math.floor(phase*1024);
  for(let i=0;i<projection.length;i+=3){
    buffer[projection[i]]=im.samples[projection[i+2]+((projection[i+1]+shift)&1023)];
  }
  pen.putImageData(pixels,0,0);
  return globe;
}
function sphere(key,x,y,r,phase=0){
  const im=maps.get(key);
  if(!im){
    const image=new Image();
    maps.set(key,image);
    image.onload=()=>{if(visible)draw?.()};
    if(maps.size>3)maps.delete(maps.keys().next().value);
    image.src='assets/planet-textures/'+key+'.webp';
  }
  ctx.save();ctx.translate(x,y);
  ctx.beginPath();ctx.arc(0,0,r,0,tau);ctx.clip();
  ctx.fillStyle='#344566';ctx.fillRect(-r,-r,2*r,2*r);
  if(im?.naturalWidth){
    ctx.drawImage(projectedMap(im,phase),-r,-r,2*r,2*r);
  }
  const g=ctx.createRadialGradient(-.42*r,-.3*r,0,0,0,r);
  g.addColorStop(0,'#ffffff22');g.addColorStop(.62,'#00000012');g.addColorStop(1,'#020411ca');
  ctx.fillStyle=g;ctx.fillRect(-r,-r,2*r,2*r);ctx.restore();
}
function dot(x,y,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill()}
function line(points,color,width=2){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
  points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();
}
function label(s,x,y){ctx.font='22px system-ui';ctx.fillStyle='#fff';ctx.textAlign='center';ctx.fillText(s,x,y,360)}
function update(){
  cancelAnimationFrame(frame);last=0;
  play.textContent=run?'Pause':'Play';
  if(!visible||document.hidden||!draw)return;
  draw();
  function tick(now){
    if(!last)last=now;
    if(now-last>=32){time+=Math.min(now-last,80)/1000;last=now;draw()}
    frame=requestAnimationFrame(tick);
  }
  if(run&&!play.hidden)frame=requestAnimationFrame(tick);
}
play.onclick=()=>{run=!run;update()};
function hush(){stopAudio?.()}
new IntersectionObserver(([e])=>{visible=e.isIntersecting;if(!visible)hush();update()}).observe(root);
document.addEventListener('visibilitychange',()=>{if(document.hidden)hush();update()});
reduced.addEventListener('change',()=>{run=!reduced.matches;update()});
const chooser=$('.chooser');
chooser.onchange=()=>{index=chooser.selectedIndex;render()};
tabs.forEach((name,i)=>{
 chooser.add(new Option(String(i+1).padStart(2,'0')+' · '+name));
 const b=document.createElement('button');b.textContent=name;
 b.onclick=()=>{index=i;render();b.scrollIntoView({block:'nearest',inline:'nearest'})};
 $('nav').append(b);
});
export function openLab(key){id=key;render()}
function render(){
  chooser.selectedIndex=index;
  hush();stopAudio=null;time=0;draw=null;
  $('.media').replaceChildren();tools.replaceChildren();play.hidden=false;canvas.hidden=false;
  [...$('nav').children].forEach((b,i)=>b.setAttribute('aria-pressed',i===index));
  const name=title(id),details=planetDetails[id], [radius,g,au,hours]=metrics[id];
  const giant=names.indexOf(id)>3;
  root.querySelector('small').textContent='ORBIT / '+(giant?(names.indexOf(id)<6?'GAS GIANT':'ICE GIANT'):'ROCKY PLANET')+' / '+(index+1)+' OF '+tabs.length;
  $('h3').textContent=name+' · '+tabs[index];
  canvas.setAttribute('aria-label',$('h3').textContent+' illustration');
  source.href='https://science.nasa.gov/'+id+'/facts/';source.textContent='NASA facts ↗';
  const message=(a,b)=>{$('output').textContent=a;$('p').textContent=b};
  const control=(caption,items,start=0)=>{
    const wrap=document.createElement('label'), el=document.createElement(Array.isArray(items)?'select':'input');
    wrap.textContent=caption;
    if(Array.isArray(items))items.forEach((x,i)=>el.add(new Option(x,i)));
    else Object.assign(el,{type:'range',...items});
    el.value=start;wrap.append(el);tools.append(wrap);
    return ()=>+el.value;
  };
  let explain=()=>{},scene=()=>{};
  tools.oninput=()=>{explain();update()};
  if(index===0){
    const rows=layers[id],choice=control('Region · bottom to top',rows.map(s=>s.split(' | ')[0]));
    explain=()=>{
      const [region,description]=rows[choice()].split(' | ');
      message(region,description+(giant?'\n\n'+details.atmosphere+' The globe below the bands represents the visible clouds. Pressure increases inward.':''));
    };
    scene=()=>{
      const count=rows.length;
      for(let i=count-1;i>=0;i--)dot(400,445,220+200*(i+1)/count,i===choice()?'#73d2ed':['#263854','#203149','#192942','#182236','#101a2e'][i]);
      sphere(id,400,445,220,time*.009);
      if(giant){
        for(let i=0;i<count;i++){
          ctx.fillStyle=i===choice()?'#08162c':'#e7eef9';
          ctx.textAlign='center';ctx.font='bold 21px system-ui';
          ctx.fillText(rows[i].split(' | ')[0].split(' · ')[0],400,232-200*(i+.5)/count,330);
        }
      }
      label('Layer thickness exaggerated',400,425);
    };
  }
  if(index===1&&giant){
    ({scene,explain}=giantWeather(id,ctx,sphere,control,message,source));
  }else if(index===1){
    const speed=control('Animation speed',{min:1,max:5},2);
    explain=()=>message(weather[id][0],weather[id][1]+'\n'+details.climate+'\nIllustration • no live weather feed.');
    scene=()=>{
      sphere(id,400,240,192,time*.006);
      const t=time*speed()*.28;
      for(let i=0;i<400;i++){
        const k=i/400,a=k*27+t+i%3*tau/3,r=12+136*k;
        let x=400+Math.cos(a)*r,y=240+Math.sin(a)*r;
        if(['venus','mars','mercury'].includes(id)){
          y=90+i*47%300;const w=Math.sqrt(192**2-(y-240)**2);
          x=id==='mercury'?430+((i*19+t*90)%350):400-w+((k*93+t*(1+.5*Math.sin(y*.06)))%1)*2*w;
        }
        dot(x,y,2+3*k,id==='mars'?'#e6a06d66':'#fff8dc69');
      }
    };
  }
  if(index===2||index===8){
    const storm=index===8,force=control(storm?'Relative wind pressure':'Emission intensity',{min:1,max:8},3);
    const induced=['venus','mars'].includes(id);
    explain=()=>message(storm?(induced?'Induced obstacle':'Relative nose distance · '+Math.pow(force(),-1/6).toFixed(2)+'×'):'Illustrative emission · '+force()+'/8',
      (storm?(induced?'Solar wind drapes around the upper atmosphere. The obstacle changes with ionization and pressure.':'In a simple dipole model, pressure balance gives distance proportional to pressure raised to −1/6. Higher pressure compresses the sunward boundary.')+'\n':'')+aurora[id]+'\nFalse colors • illustrative activity.');
    scene=()=>{
      const r=storm?83:162;
      if(storm){
        const nose=induced?121-force()*3:195*Math.pow(force(),-1/6);
        for(let i=0;i<130;i++){
          const x=(time*152+i*73)%800,y=(i*31%440)-220;
          const h=Math.sqrt(Math.max(0,nose*nose-Math.min(0,x-400)**2));
          const v=240+Math.sign(y||1)*Math.hypot(y,h);
          line([[x-15,v],[x,v]],'#ffcd82aa',2);
        }
        for(const sign of [-1,1])line(Array.from({length:100},(_,i)=>[400-nose+6*i,240+sign*Math.sqrt(Math.max(0,nose*nose-Math.min(0,6*i-nose)**2))]),'#8cdcff99');
      }
      sphere(id,400,240,r,time*.015);
      ctx.save();ctx.translate(400,240);ctx.rotate(({uranus:1.03,neptune:.82,earth:.18,jupiter:.17}[id]||0)*Math.cos(time*.5));
      ctx.globalCompositeOperation='lighter';
      for(let i=0;i<120;i++){
        const a=i*tau/120,x=r*.52*Math.cos(a),y=-r*.79+r*.12*Math.sin(a);
        if(induced&&Math.sin(a*4+time)<.2)continue;
        const h=force()*(2+Math.sin(a*7+time*3));
        line([[x,y],[x*1.13,y-h]],id==='earth'?'#52fdbb88':'#b685ff88',3);
      }
      if(id==='jupiter'){
        const a=time*.91,x=r*.61*Math.cos(a),y=-r*.69+r*.1*Math.sin(a);
        dot(x,y,5,'#b3faff');
        line([[x,y],[x-11*Math.sin(a),y+4],[x-25*Math.sin(a),y+5]],'#6fe5ffc9',3);
      }
      ctx.restore();
    };
  }
  if(index===3){
    const rows=orbits[id]||[];
    source.href='https://ssd.jpl.nasa.gov/sats/elem/';source.textContent='JPL orbital elements ↗';
    if(!rows.length){
      explain=()=>message('No natural moons',name+' has no known natural satellites. Select Mars to compare its two moons or Neptune to follow retrograde Triton.');
      scene=()=>sphere(id,400,240,160,time*.01);
    }else{
      const pick=control('Selected moons',rows.map(m=>m[0])),rate=control('Earth days per second',{min:.05,max:2,step:.05},.25);
      let elapsedDays=0,previous=0;
      explain=()=>{const [moon,d,p]=rows[pick()];message(moon+' · '+d.toLocaleString()+' km', (moonNotes[moon]?moonNotes[moon]+'\n\n':'')+'Semimajor axis from planet center. One orbit takes '+Math.abs(p)+' Earth days, '+(p<0?'retrograde':'prograde')+'.\n'+rate()+' days per second. Circular paths, compressed distances and arbitrary starting phases.')};
      scene=()=>{
        elapsedDays+=(time-previous)*rate();previous=time;
        sphere(id,400,240,62,time*.03);
        label('Day '+elapsedDays.toFixed(2),90,36);
        rows.forEach(([moon,d,p],i)=>{
          const r=115+226*Math.log(d/rows[0][1])/Math.max(.01,Math.log(rows.at(-1)[1]/rows[0][1])||1),a=i*2-elapsedDays*tau/p;
          ctx.strokeStyle=pick()===i?'#ffdbb7':'#546481';ctx.beginPath();ctx.ellipse(400,240,r,r*.57,0,0,tau);ctx.stroke();
          const x=400+r*Math.cos(a),y=240+r*.57*Math.sin(a);
          dot(x,y,pick()===i?10:6,pick()===i?'#ffdbb7':'#bbcce1');if(pick()===i)label(moon,x,y-17);
        });
      };
    }
  }
  if(index===4){
    const mass=control('Mass · kg',{min:1,max:200},65),jump=control('Takeoff speed · m/s',{min:1,max:8,step:.1},3);
    explain=()=>message(mass()+' kg · '+(mass()*g).toFixed(1)+' newtons', 'Gravity '+g+' m/s². At '+jump()+' m/s, rise '+(jump()**2/(2*g)).toFixed(2)+' m in '+(jump()/g).toFixed(2)+' s. Mass stays constant. Height = speed² / (2 × gravity). Air drag ignored.'+(giant?' A hypothetical platform at the reference cloud level is assumed.':''));
    scene=()=>[g,9.81].forEach((v,i)=>{
      const x=230+i*340,t=time%(2*jump()/Math.min(g,9.81)+.65);
      const h=Math.max(0,jump()*t-v*t*t/2);
      line([[x-100,375],[x+100,375]],'#99acc3');
      dot(x,358-285*h*2*Math.min(g,9.81)/jump()**2,16,'#ffcb96');
      label(i?'Earth':name,x,420);label(h.toFixed(2)+' m',x,40);
    });
  }
  if(index===5){
    const angle=control('Rotate both · degrees',{min:0,max:360},0);
    const second=control('Compare with',names.map(title),id==='earth'?3:2);
    explain=()=>{
      const other=names[second()],m=metrics[other];
      message(name+' / '+title(other), 'Mean radius · '+radius+' / '+m[0]+' km\nGravity · '+g+' / '+m[1]+' m/s²\nTemperature · '+details.temperature+' / '+planetDetails[other].temperature+'\nRotation · '+Math.abs(hours)+' / '+Math.abs(m[3])+' h\nVolume ratio · '+((radius/m[0])**3).toPrecision(4));
    };
    scene=()=>[id,names[second()]].forEach((key,i)=>{
      sphere(key,200+400*i,220,180*metrics[key][0]/Math.max(radius,metrics[names[second()]][0]),time*.02+angle()/360);
      label(title(key),200+400*i,448);
    });
  }
  if(index===6){
    play.hidden=canvas.hidden=true;
    stopAudio=signals(id,name,hours,$('.media'),tools,source,message);
  }
  if(index===7||index===13){
    const pov=index===13,clock=control('Local solar time · 0–24',{min:0,max:24,step:.1},pov?12:6);
    const latitude=control('Latitude',{min:-90,max:90},0);
    const heading=pov?control('Look toward',['East','South','West','North']):null;
    const sky=['#090c17','#cb8533','#539edf','#d18a64','#bf9478','#d6b587','#62bdc0','#4261b0'][names.indexOf(id)];
    const updateSky=()=>{
      const hour=(clock()-12)*tau/24*Math.sign(hours),lat=latitude()*tau/360;
      const elevation=Math.asin(Math.cos(lat)*Math.cos(hour));
      const az=Math.atan2(-Math.sin(hour),-Math.sin(lat)*Math.cos(hour));
      return [elevation,az];
    };
    explain=()=>{
      const [e]=updateSky();
      message(clock().toFixed(1)+' h · '+latitude()+'° · Sun '+(e*360/tau).toFixed(1)+'°',
       'Mean solar diameter '+(.533/au).toFixed(3)+'°. Irradiance above the atmosphere ≈ '+(1361/au**2).toFixed(1)+' W/m².\n'+(giant?'Hypothetical view above the clouds. ':id==='venus'?'Dense cloud cover hides the solar disk at ground level. ':id==='mercury'?'Vacuum keeps the sky black. ':id==='mars'?'Fine dust scatters blue light toward the setting Sun. ':'')+'Ideal equinox geometry with uniform rotation. Colors, terrain and disk size are illustrative.');
    };
    play.hidden=true;
    scene=()=>{
      const [e,az]=updateSky(),day=Math.min(1,Math.max(0,(e+.19)*3));
      const x=pov?400+Math.atan2(Math.sin(az-(heading()+1)*tau/4),Math.cos(az-(heading()+1)*tau/4))*310:400;
      const y=354-e*192;
      ctx.globalAlpha=day;
      const grad=ctx.createLinearGradient(0,0,0,360);grad.addColorStop(0,sky);grad.addColorStop(1,id==='mercury'?sky:id==='mars'?'#94b8db':'#ffcc98');
      ctx.fillStyle=grad;ctx.fillRect(0,0,800,360);ctx.globalAlpha=1;
      if(id!=='venus'&&e>-.12){
        const size=22/Math.sqrt(au);
        const halo=ctx.createRadialGradient(x,y,0,x,y,size*4);
        halo.addColorStop(0,'#fffac9');halo.addColorStop(1,'#fff1aa00');
        dot(x,y,size*4,halo);dot(x,y,size,'#fffceb');
      }
      if(pov){
        const dir=heading()*Math.PI/2;
        for(let i=0;i<32;i++){
          const h=28+24*Math.sin(i*.28+dir)+18*Math.cos(i*.82+dir);
          dot(i*26,365,Math.max(10,h),giant?'#988c80':'#493d3c');
        }
        label(['East','South','West','North'][heading()],400,38);
      }
      ctx.fillStyle=giant?'#5b6477':'#302934';ctx.fillRect(0,355,800,125);
      for(let i=0;i<82;i++)dot(i*10,371,giant?30+9*Math.cos(i*.43):22+14*Math.sin(i*.2)+6*Math.cos(i*2),giant?'#5b6477':'#302934');
      label(giant?'Cloud deck':'Surface horizon',400,429);
    };
  }
  if(index===9){
    const choices=details.missions,mission=control('Mission',choices.map(m=>m[0]));
    const routes={
     'Voyager 2':['Earth · 1977','Jupiter · 1979','Saturn · 1981','Uranus · 1986','Neptune · 1989','Interstellar space · 2018'],
     'Cassini–Huygens':['Earth · 1997','Venus · 1998','Venus / Earth · 1999','Jupiter · 2000','Saturn · 2004','Titan landing · 2005','Grand Finale · 2017'],
     'Juno':['Earth · 2011','Earth flyby · 2013','Jupiter orbit · 2016','Ganymede · 2021','Europa · 2022','Io · 2023–24'],
     'MESSENGER':['Earth · 2004','Earth flyby · 2005','Venus · 2006–07','Mercury flybys · 2008–09','Orbit · 2011','Impact · 2015'],
     'Magellan':['Earth · 1989','Venus orbit · 1990','Radar survey','Atmosphere · 1994'],
     'Perseverance and Ingenuity':['Earth · 2020','Jezero · 2021','First flight · 2021','Delta survey · 2022','Final flight · 2024']
    };
    const path=()=>routes[choices[mission()][0]]||['Earth',name,choices[mission()][0]];
    const position=control('Journey progress · %',{min:0,max:100},0);
    tools.lastChild.querySelector('input').oninput=()=>{run=false;time=0};
    explain=()=>{
      const [ship,agency,story,url]=choices[mission()];
      message(agency,story+'\n'+path().join(' → ')+'\nSchematic journey. Distances and timing are compressed.');
      source.href=url;source.textContent='Mission archive ↗';
    };
    scene=()=>{
      const list=path(),f=time===0?position()/100:(position()/100+time/16)%1;
      const at=u=>[74+652*u,284-145*Math.sin(Math.PI*u)];
      line(Array.from({length:101},(_,i)=>at(i/100)),'#a7dbff');
      list.forEach((s,i)=>dot(...at(i/(list.length-1)),7,'#ffc38d'));
      dot(...at(f),13,'white');label(list[Math.round(f*(list.length-1))],400,382);
    };
  }
  if(index===10){
    const epochs=['Formation · ~4.5 billion years ago','Transformation','Present'];
    const pick=control('Epoch',{min:0,max:2},1);
    play.hidden=true;
    explain=()=>message(epochs[pick()],history[id][pick()]+'\nConceptual stages. Early colors are symbolic.');
    scene=()=>{
      sphere(id,400,225,176);
      if(pick()<2)dot(400,225,176,pick()?'#e9b37566':'#ff5722cf');
      if(pick()===1){
        for(let j=0;j<7;j++){
          const y=135+27*j;
          if(giant)line([[264,y],[400,y+7],[536,y]],'#eed8bb99',6);
          else {ctx.strokeStyle='#ffe1acaa';ctx.lineWidth=3;ctx.beginPath();ctx.arc(305+j*30,y,12+j*2,0,tau);ctx.stroke()}
        }
      }
      if(!pick())for(let i=0;i<220;i++)dot(400+Math.cos(i)*245,225+Math.sin(i)*(40+i%40),i%4+1,'#f5d3a890');
      label(epochs[pick()],400,450);
    };
  }
  if(index===11){
    const scenario=control('Protection',['Unprotected','Pressure suit','Engineered habitat']);
    explain=()=>message(['Exposure','Suit limitations','Habitat design'][scenario()],hazards[id]+'\n'+[
     id==='earth'?'Conditions depend on altitude and local climate.':'No breathable oxygen supply. Unprotected exposure is life-threatening.',
     giant||id==='venus'?'A suit alone cannot supply a stable platform or withstand extreme pressure.':'A suit needs thermal control, breathing gas and a limited-duration power supply.',
     'Plan for independent air circulation, water recycling, power and emergency shelter. Survival is not guaranteed.'
    ][scenario()]+'\n'+details.climate);
    play.hidden=true;
    scene=()=>{
      sphere(id,400,213,148);
      for(let i=0;i<scenario();i++){ctx.strokeStyle='#93e5d9';ctx.lineWidth=4;ctx.beginPath();ctx.arc(400,213,162+i*16,0,tau);ctx.stroke()}
      label('Gravity · '+g+' m/s²',400,430);
    };
  }
  if(index===12){
    const rings={
      jupiter:[['Halo',92000,122500,'Fine dust lifted away from the equatorial plane.'],['Main ring',122500,129000,'Impacts on Metis and Adrastea replenish dust.'],['Gossamer',129000,226000,'Faint dust extends toward Amalthea and Thebe.']],
      saturn:[['C ring',74658,92000,'Translucent ice and dust inside the bright B ring.'],['B ring',92000,117580,'Dense icy particles cast shadows and form self-gravity wakes.'],['Cassini Division',117580,122170,'A depleted zone containing narrow ringlets. Resonances with Mimas shape the inner edge.'],['A ring',122170,136775,'The Encke and Keeler gaps contain the small moons Pan and Daphnis.'],['F ring',140180,140260,'Prometheus perturbs this narrow, shifting strand of ice.']],
      uranus:[['Alpha',44700,44730,'One of several narrow, dark rings.'],['Epsilon',51100,51200,'A bright eccentric ring shepherded by Cordelia and Ophelia.']],
      neptune:[['Galle',40900,42900,'Diffuse dust inside the denser rings.'],['Le Verrier',53180,53240,'A narrow strand outside the Galle ring.'],['Adams',62900,62960,'Clumps called arcs persist along this outer ring.']]
    };
    const host=rings[id]?id:'saturn',rows=rings[host];
    const pick=control(title(host)+' · selected rings',rows.map(x=>x[0])),zoom=control('View',['Orbit','Inside ring']);
    source.href='https://science.nasa.gov/'+host+'/facts/';
    explain=()=>{const [ring,a,b,note]=rows[pick()];message(ring+' · ~'+a.toLocaleString()+'–'+b.toLocaleString()+' km',(host!==id?name+' has no known rings. Visiting Saturn.\n':'')+'Approximate radial region from the center. '+note+'\nWidths and particles exaggerated.')};
    scene=()=>{
      if(zoom()){
        for(let i=0;i<420;i++){
          const depth=(i*.618+time*.095)%1,angle=i*2.4;
          dot(400+540*depth*Math.cos(angle),240+260*depth*Math.sin(angle),1+depth**4*11,i%2?'#a6a9af':'#e1d9c6');
        }
        return;
      }
      const scale=350/rows.at(-1)[2];
      for(let j=0;j<2;j++){
        rows.forEach(([,a,b],i)=>{
          const r=(a+b)/2*scale;
          ctx.strokeStyle=i===pick()?'#ffda9e':'#a9b3ce88';ctx.lineWidth=Math.max(4,(b-a)*scale*.45);
          ctx.beginPath();ctx.ellipse(400,240,r,r*.38,0,j?0:Math.PI,j?Math.PI:tau);ctx.stroke();
        });
        if(!j)sphere(host,400,240,metrics[host][0]*scale,time*.02);
      }
    };
  }
  draw=()=>{
    ctx.fillStyle='#050a15';ctx.fillRect(0,0,800,480);
    for(let i=1;i<91;i++)dot(i*179%800,i*i*13%480,i%3*.6+.4,'#cddeff80');
    ctx.save();scene();ctx.restore();
  };
  explain();update();
}

