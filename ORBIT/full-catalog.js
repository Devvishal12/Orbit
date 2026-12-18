import {bodies} from './data.js';
import {moonsByPlanet,moonCatalogSource} from './moons.js';
import {moonFacts} from './moon-facts.js';
import {smallBodyDetails} from './small-bodies.js';
import {tr as t} from './lab-language.js';

const root=document.querySelector('#full-catalog');
const $=s=>root.querySelector(s);
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const types=['Sun','Planets','Moons','Dwarf planets','Asteroids','Comets','Regions','Interstellar','Satellites','Missions','Earth launches'];
const hindi=['सूर्य','ग्रह','चंद्रमा','बौने ग्रह','क्षुद्रग्रह','धूमकेतु','क्षेत्र','अंतरतारकीय','उपग्रह','मिशन','पृथ्वी के प्रक्षेपण'];
const category=i=>t(types[i],hindi[i]);
const names={Sun:'सूर्य',Mercury:'बुध',Venus:'शुक्र',Earth:'पृथ्वी',Mars:'मंगल',Jupiter:'बृहस्पति',Saturn:'शनि',Uranus:'अरुण',Neptune:'वरुण',Moon:'चंद्रमा'};
const title=r=>t(r.name,names[r.name]||r.name);
const records=[], compared=new Set();
let saved=new Set();
try{saved=new Set(JSON.parse(localStorage.getItem('orbit-stars')||'[]'))}catch{}
const normalize=s=>s.toLowerCase().replace(/[’ʻ']/g,'').replace(/\s+/g,' ').trim();
function add(r){
  r.index=records.length;
  r.search=normalize([r.name,names[r.name],r.alias,r.kind===10?"":r.host,r.kind>=9?"":r.key,r.kind===10?"":types[r.kind],hindi[r.kind]].join(' '));
  records.push(r);
}
// Rounded mean diameters (km), masses (kg) and heliocentric semimajor axes (AU).
const physical={
  sun:[1391400,1.9885e30,0],mercury:[4879,3.301e23,.387],venus:[12104,4.867e24,.723],
  earth:[12742,5.972e24,1],mars:[6779,6.417e23,1.524],jupiter:[139820,1.898e27,5.203],
  saturn:[116460,5.683e26,9.537],uranus:[50724,8.681e25,19.19],neptune:[49244,1.024e26,30.07],
  ceres:[939,9.38e20],pluto:[2377,1.303e22],haumea:[1595,4.01e21],makemake:[1430],eris:[2326,1.647e22],
  vesta:[523,2.59e20],bennu:[.484,7.33e10],ryugu:[.896,4.5e11],psyche:[222,2.29e19],halley:[11], '67p':[4,9.98e12]
};
function build(){
  for(const body of bodies){
    if(body.category==='Moons')continue;
    const [size,mass,au]=physical[body.id];
    add({body,name:body.name,key:body.id,kind:types.indexOf(body.category),size,mass,au:au??smallBodyDetails[body.id]?.orbit[0],url:body.source});
  }
  function moon(parent,name,alias,index,size,mass,orbit){
    const host=records.find(r=>r.key===parent);
    const body=bodies.find(b=>b.name===name);
    add({name,body,alias,indexInSystem:index,parent,host:host.name,key:parent+'/'+name,kind:2,size,mass,orbit,au:host.au,url:body?.source||moonCatalogSource});
  }
  for(const [parent,rows] of Object.entries(moonsByPlanet)){
    rows.forEach(([name,id],i)=>{
      const f=moonFacts[parent][name||id];
      const [radius,,gm]=f?.physical||[];
      moon(parent,name||id,name?id:'',i,radius?2*radius:f?.diameterEstimate,gm?gm/6.67430e-20:null,f?.orbit?.[0]);
    });
  }
  moon('pluto','Charon','',null,1212,1.586e21,19596);
  for(const [parent,list] of Object.entries({pluto:['Styx','Nix','Kerberos','Hydra'],haumea:['Namaka','Hiʻiaka'],eris:['Dysnomia'],makemake:['S/2015 (136472) 1']})){
    for(const name of list)moon(parent,name,'');
  }
  for(const [name,slug,en,hi] of [
    ['Kuiper Belt','kuiper-belt','An icy belt beyond Neptune, roughly 30–50 AU from the Sun.','नेपच्यून से परे बर्फीला क्षेत्र, सूर्य से लगभग 30–50 AU दूर।'],
    ['Oort Cloud','oort-cloud','A proposed spherical reservoir of long-period comets, thousands of AU away.','हज़ारों AU दूर लंबी अवधि के धूमकेतुओं का संभावित गोलाकार भंडार।']
  ])add({name,key:slug,kind:6,note:()=>t(en,hi),url:'https://science.nasa.gov/solar-system/'+slug+'/'});
  for(const [name,year] of [['1I/ʻOumuamua',2017],['2I/Borisov',2019],['3I/ATLAS',2025]])
    add({name,key:name,kind:7,host:String(year),note:()=>t('Discovered in ','खोज वर्ष ')+year,url:'https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr='+name.split('/')[0]});
  for(const [name,id] of [['ISS',25544],['Tiangong',48274],['Hubble',20580],['Landsat 8',39084],['Sentinel-2A',40697],['NOAA-20',43013]])
    add({name,key:'NORAD '+id,host:'Earth',kind:8,url:'satellites.html',alias:name==='ISS'?'International Space Station':''});
}
const pending=new Set(), failed=new Set();
async function load(kind){
  pending.add(kind);
  failed.delete(kind);
  status();
  try{
    const res=await fetch(kind===9?'planet-register.json':'earth-register.json');
    if(!res.ok)throw Error();
    const rows=await res.json();
    // Yield between batches so loading the archive does not block typing.
    for(const [i,row] of rows.entries()){
      if(i && i%1000===0)await new Promise(resolve=>setTimeout(resolve,0));
      const [name,date,id,worlds,owner,,kg]=row;
      add({name,date,host:worlds.join(', '),alias:[owner,id,row[9],row[18]].join(' '),kind,
        key:[kind,row[16],id,i].join('/'),mass:Number(kg)>0?Number(kg):null,owner,id,url:'missions.html#register'});
    }
  }catch{failed.add(kind)}
  pending.delete(kind);
  render();
}
function status(){
  $('#fc-status').innerHTML=pending.size?t('Loading mission archives…','मिशन रिकॉर्ड लोड हो रहे हैं…'):failed.size?`<button data-act="retry">${t('Retry missing archives','अधूरे रिकॉर्ड फिर लाएँ')}</button>`:'';
}
const pageSize=18;
let page=0,list=false,stars=false,query='',kind='',timer;
const bounds=['','','','','',''];
const labels=()=>[t('Approx. diameter','अनुमानित व्यास')+' · km',t('Mass','द्रव्यमान')+' · kg',t('Orbital semimajor axis','कक्षा का अर्ध-दीर्घ अक्ष')+' · AU'];
const format=n=>n==null?'—':n>=1e9?n.toExponential(3):n.toLocaleString('en-US',{maximumSignificantDigits:6});
function shell(){
  root.innerHTML=`<button data-act="classic" id="fc-classic">${t('Classic explorer','पुराना एक्सप्लोरर')} ⇄</button>
  <div id="fc-main">
    <small>ORBIT &nbsp; / &nbsp; ATLAS</small>
    <h2 id="fc-heading">${t('Full Catalog','पूरी सूची')}<span>.</span></h2>
    <div class="fc-line">
      <input type="search" id="fc-query" list="fc-options" aria-label="${t('Search','खोजें')}" placeholder="${t('Search by name, designation or agency…','नाम, पहचान संख्या या एजेंसी खोजें…')}" value="${esc(query)}">
      <datalist id="fc-options"></datalist>
      <select id="fc-type" aria-label="${t('Category','श्रेणी')}"><option value="">${t('All categories','सभी श्रेणियाँ')}</option>${types.map((_,i)=>`<option value="${i}">${category(i)}</option>`).join('')}</select>
      <button data-act="stars"></button><button data-act="list"></button>
    </div>
    <details><summary>${t('Size, mass & distance filters','आकार, द्रव्यमान और दूरी')}</summary>
      <div class="fc-limits">${labels().map((label,i)=>`<fieldset><legend>${label}</legend>${[t('Min','न्यूनतम'),t('Max','अधिकतम')].map((s,j)=>`<input aria-label="${label} ${s}" placeholder="${s}" type="number" step="any" min="0" value="${bounds[i*2+j]}" data-bound="${i*2+j}">`).join('')}</fieldset>`).join('')}</div>
      <p>${t('Approximate values. AU uses the host orbit for moons. Missing measurements are excluded only for active ranges.','मान अनुमानित हैं। चंद्रमाओं के लिए AU उनके ग्रह की कक्षा है। सक्रिय सीमा में अज्ञात मान शामिल नहीं हैं।')}</p>
    </details>
    <div class="fc-line" id="fc-bar"><output></output><span id="fc-status"></span><button data-act="reset">${t('Reset filters','फ़िल्टर हटाएँ')}</button><button data-act="compare"></button></div>
    <div id="fc-picks"></div><div id="fc-results"></div>
    <div class="fc-line" id="fc-nav"><button data-act="prev">← ${t('Previous','पिछला')}</button><span></span><button data-act="next">${t('Next','अगला')} →</button></div>
    <p>${t('Selected objects and archived payloads, including failed launches. A dash means unavailable or not applicable.','चुनिंदा पिंड और पेलोड रिकॉर्ड, जिनमें असफल प्रक्षेपण भी हैं। डैश का अर्थ अनुपलब्ध या लागू नहीं है।')}</p>
    <p><a href="https://science.nasa.gov/solar-system/">NASA</a> · <a href="${moonCatalogSource}">JPL</a> · <a href="https://planet4589.org/space/gcat/">Jonathan McDowell’s GCAT</a> (${t('adapted','अनुकूलित')}, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>)</p>
  </div><dialog aria-labelledby="fc-title"></dialog>`;
  $('#fc-type').value=kind;
  render();
}
function image(r){
  return r.body?`<img loading="lazy" alt="" src="assets/${r.body.art}.webp">`:
    `<span class="fc-symbol" aria-hidden="true">${r.kind===2?'☾':r.kind===6?'◎':r.kind===7?'☄':'⌖'}</span>`;
}
function render(){
  status();
  const terms=normalize(query).split(' ').filter(Boolean);
  const ranged=bounds.some(v=>v!=='');
  const matches=records.filter(r=>{
    if((kind!==''&&r.kind!==Number(kind))||(stars&&!saved.has(r.key)))return false;
    if(!terms.every(s=>r.search.includes(s)))return false;
    if(!ranged)return true;
    return bounds.every((v,i)=>{
      if(v==='')return true;
      const n=i<2?r.size:i<4?r.mass:r.au;
      return n!=null&&(i%2?n<=Number(v):n>=Number(v));
    });
  });
  const total=matches.length;
  const pages=Math.max(1,Math.ceil(total/pageSize));
  page=Math.min(pages-1,Math.max(0,page));
  $('#fc-options').innerHTML=terms.length?matches.slice(0,8).map(r=>`<option value="${esc(title(r))}">${esc(r.host||category(r.kind))}</option>`).join(''):'';
  $('output').textContent=total.toLocaleString('en-US')+t(' results',' परिणाम');
  $('[data-act=stars]').textContent=`★ ${t('Saved','सहेजे गए')} (${saved.size})`;
  $('[data-act=stars]').setAttribute('aria-pressed',stars);
  $('[data-act=list]').textContent=list?t('▦ Grid','▦ ग्रिड'):t('☰ List','☰ सूची');
  $('[data-act=compare]').textContent=`${t('Compare','तुलना')} · ${compared.size}/4`;
  $('[data-act=compare]').disabled=compared.size<2;
  $('#fc-picks').innerHTML=[...compared].map(i=>`<button data-act="pick" data-i="${i}">${esc(title(records[i]))} ×</button>`).join('');
  $('#fc-results').classList.toggle('fc-list',list);
  $('#fc-results').innerHTML=matches.slice(page*pageSize,(page+1)*pageSize).map(r=>{
    const picked=compared.has(r.index),star=saved.has(r.key);
    return `<article data-i="${r.index}">
      <button data-act="open">${image(r)}<span><small>${category(r.kind)}</small><strong>${esc(title(r))}</strong>
      <span>${esc([r.host,r.date||r.alias&&r.kind===2&&r.alias||r.size&&'Ø '+format(r.size)+' km'||r.kind===8&&r.key].filter(Boolean).join(' · ')||t('View details →','विवरण →'))}</span></span></button>
      <div><button data-act="pick" aria-pressed="${picked}" ${!picked&&compared.size>=4?'disabled':''}>${picked?'✓':'＋'} ${t('Compare','तुलना')}</button>
      <button data-act="star" aria-pressed="${star}" aria-label="${t('Save','सहेजें')} ${esc(title(r))}">${star?'★':'☆'}</button></div></article>`;
  }).join('')||`<p>${t('No matches. Try a different name or reset the filters.','कोई परिणाम नहीं। दूसरा नाम खोजें या फ़िल्टर हटाएँ।')}</p>`;
  $('#fc-nav span').textContent=page+1+' / '+pages;
  $('[data-act=prev]').disabled=!page;
  $('[data-act=next]').disabled=page+1>=pages;
}
const canvas=document.createElement('canvas');
canvas.width=canvas.height=600;
let renderer,version=0;
async function preview(body,slot){
  const token=++version;
  try{
    const {createPlanetRenderer,surfaceViews}=await import('./planet-renderer.js');
    if(token!==version)return;
    renderer??=createPlanetRenderer(canvas);
    if(!renderer)return;
    const texture=await renderer.load(body.id);
    if(token!==version||!slot.isConnected||!$('dialog').open)return;
    const view={...surfaceViews[body.id],zoom:1};
    const draw=()=>renderer.draw(body,texture,view);
    let x,y;
    canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);x=e.clientX;y=e.clientY};
    canvas.onpointermove=e=>{
      if(!canvas.hasPointerCapture(e.pointerId))return;
      view.yaw+=(e.clientX-x)*.012;
      view.pitch=Math.max(-1.5,Math.min(1.5,view.pitch+(e.clientY-y)*.012));
      x=e.clientX;y=e.clientY;
      draw();
    };
    draw();
    slot.replaceChildren(canvas,t('Drag to rotate','घुमाने के लिए खींचें'));
  }catch{/* Keep the static profile image if WebGL is unavailable. */}
}
function show(rows){
  const dialog=$('dialog'),r=rows[0],one=rows.length===1;
  const fields=[
    [t('Category','श्रेणी'),a=>category(a.kind)],
    [t('Parent / destination','ग्रह / गंतव्य'),a=>a.kind===7?'':a.host],
    ...labels().map((label,i)=>[label,a=>format([a.size,a.mass,a.au][i])]),
    [t('Moon orbit · km','चंद्र कक्षा · km'),a=>format(a.orbit)],
    [t('Launch','प्रक्षेपण'),a=>a.date],[t('Operator','संचालक'),a=>a.owner],
    [t('Identifier','पहचान'),a=>a.id||(a.kind===8?a.key:a.alias)]
  ];
  const url=r.body?'https://science.nasa.gov/'+r.body.source:r.url;
  dialog.innerHTML=`<button data-act="close" aria-label="${t('Close','बंद करें')}">×</button>
    <h3 id="fc-title">${one?esc(title(r)):t('Comparison','तुलना')}</h3>
    ${one?`<div id="fc-preview">${image(r)}</div><p>${esc(r.note?.()||t(r.body?.line,''))}</p>`:''}
    <div class="fc-scroll"><table><thead><tr><th></th>${rows.map(a=>`<th>${esc(title(a))}</th>`).join('')}</tr></thead>
    <tbody>${fields.filter(([,get])=>rows.some(a=>get(a)&&get(a)!=='—')).map(([label,get])=>`<tr><th>${label}</th>${rows.map(a=>`<td>${esc(get(a)||'—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <p>${t('Planet diameters use mean radii. Moon distances in AU refer to the parent orbit. Values are approximate.','ग्रहों के व्यास औसत त्रिज्या से हैं। चंद्रमा के लिए AU उसके ग्रह की कक्षा है। मान अनुमानित हैं।')}</p>
    ${one?`<a href="${esc(url)}">${t('Source / directory','स्रोत / सूची')} ↗</a> ${r.body||r.indexInSystem!=null?`<button ${r.body?`data-object="${r.body.id}"`:`data-moon-index="${r.indexInSystem}" data-moon-planet="${r.parent}"`}>${t('Full profile','पूरी प्रोफ़ाइल')} →</button>`:''}`:''}`;
  dialog.showModal();
  dialog.scrollTop=0;
  if(one&&r.kind<=1)preview(r.body,$('#fc-preview'));
}
root.addEventListener('input',e=>{
  const el=e.target;
  if(el.id==='fc-query')query=el.value;
  else if(el.id==='fc-type')kind=el.value;
  else if(el.dataset.bound!=null)bounds[el.dataset.bound]=el.value;
  else return;
  page=0;
  clearTimeout(timer);
  timer=setTimeout(render,100);
});
root.addEventListener('click',e=>{
  const btn=e.target.closest('button');
  if(!btn)return;
  if(btn.matches('[data-object],[data-moon-index]'))return $('dialog').close();
  const i=Number(btn.closest('[data-i]')?.dataset.i);
  const act=btn.dataset.act;
  switch(act){
    case 'classic':{
      const classic=root.parentElement.classList.toggle('fc-old');
      btn.textContent=classic?t('← Full Catalog','← पूरी सूची'):t('Classic explorer ⇄','पुराना एक्सप्लोरर ⇄');
      root.parentElement.setAttribute('aria-labelledby',classic?'explore-heading':'fc-heading');
      return;
    }
    case 'retry':for(const k of [...failed])load(k);return;
    case 'open':return show([records[i]]);
    case 'compare':return show([...compared].map(j=>records[j]));
    case 'close':return $('dialog').close();
    case 'prev':page--;break;
    case 'next':page++;break;
    case 'pick':if(compared.has(i))compared.delete(i);else if(compared.size<4)compared.add(i);break;
    case 'star':{
      const key=records[i].key;
      if(saved.has(key))saved.delete(key);else saved.add(key);
      try{localStorage.setItem('orbit-stars',JSON.stringify([...saved]))}catch{}
      break;
    }
    case 'list':list=!list;break;
    case 'stars':stars=!stars;page=0;break;
    case 'reset':query=kind='';bounds.fill('');page=0;stars=false;return shell();
    default:return;
  }
  render();
  if(act==='prev'||act==='next')$('#fc-bar').scrollIntoView({block:'center'});
  if(act==='star'||act==='pick')$(`article[data-i="${i}"] [data-act="${act}"]`)?.focus({preventScroll:true});
});
function route(){
  if(location.hash!=='#explore'){ $('dialog')?.close();return }
  if(records.length)return;
  build();
  shell();
  root.parentElement.classList.add('fc-ready');
  root.parentElement.setAttribute('aria-labelledby','fc-heading');
  document.addEventListener('orbit-language',()=>{
    root.parentElement.classList.remove('fc-old');
    shell();
  });
  load(9);
  load(10);
}
window.addEventListener('hashchange',route);
route();
