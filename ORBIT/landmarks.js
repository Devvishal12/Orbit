import {tr} from './lab-language.js';

export const landmarks = {
  mercury: ['Caloris Basin','कैलोरिस बेसिन',30.5,162.7,'A giant impact basin about 1,550 km wide.','लगभग 1,550 किमी चौड़ा विशाल टक्कर बेसिन।'],
  venus: ['Maxwell Montes','मैक्सवेल पर्वत',65,3,'Venus’s tallest mountains rise about 11 km above its mean surface.','शुक्र के सबसे ऊँचे पर्वत औसत सतह से लगभग 11 किमी ऊपर हैं।'],
  earth: ['Himalayas','हिमालय',28,86.9,'Mount Everest rises 8,849 m above sea level.','माउंट एवरेस्ट समुद्र तल से 8,849 मीटर ऊँचा है।'],
  mars: ['Olympus Mons','ओलंपस मॉन्स',18.65,-133.8,'This shield volcano rises about 22 km above the surrounding plains, roughly 2.5 times Everest’s elevation above sea level.','यह ज्वालामुखी आसपास के मैदान से लगभग 22 किमी ऊँचा है, जो एवरेस्ट की समुद्र तल से ऊँचाई का लगभग 2.5 गुना है।'],
  jupiter: ['Great Red Spot','विशाल लाल धब्बा',-22,-54,'A long-lived storm. Its longitude drifts, so this marker is illustrative.','यह लंबे समय से सक्रिय तूफ़ान है। इसका देशांतर बदलता रहता है, इसलिए चिह्न केवल उदाहरण है।'],
  saturn: ['North Polar Hexagon','उत्तरी ध्रुव का षट्भुज',78,0,'A six-sided jet stream surrounds Saturn’s north pole.','शनि के उत्तरी ध्रुव के चारों ओर छह भुजाओं वाली तेज़ वायु धारा है।'],
  uranus: ['North polar region','उत्तरी ध्रुवीय क्षेत्र',78,25,'Uranus’s extreme tilt gives its poles decades of continuous sunlight and darkness.','अरुण के अत्यधिक झुकाव के कारण ध्रुवों पर दशकों तक लगातार दिन या रात होती है।'],
  neptune: ['Great Dark Spot','विशाल गहरा धब्बा',-20,30,'Voyager 2 saw this storm in 1989. It had disappeared by 1994. The marker is illustrative.','वॉयेजर 2 ने 1989 में यह तूफ़ान देखा। 1994 तक यह गायब हो गया था। चिह्न केवल उदाहरण है।']
};
const rad = Math.PI / 180;

export function initLandmarks(section, stage, focusLandmark) {
  const label = section.querySelector('#landmark-locate');
  const details = section.querySelector('#landmark-info');
  const dot = document.createElement('button');
  dot.type = 'button';
  dot.className = 'landmark-dot';
  dot.hidden = true;
  stage.append(dot);
  let current;
  let isOpen = false;
  let eligible = false;

  function refresh() {
    if (!current) return;
    label.textContent = tr('Locate', 'खोजें') + ' · ' + tr(current[0],current[1]);
    dot.textContent = tr(current[0],current[1]);
    details.hidden = !isOpen || !eligible;
    details.textContent = isOpen ? tr(current[4],current[5]) : '';
  }

  function disclose() {
    isOpen = true;
    refresh();
  }

  label.addEventListener('click', () => {
    const yaw = -(current[3] + 180) * rad;
    focusLandmark(yaw,current[2] * rad);
    disclose();
  });
  dot.addEventListener('click', () => {
    isOpen = !isOpen;
    refresh();
  });
  document.addEventListener('orbit-language', refresh);

  return {
    select(id) {
      current = landmarks[id];
      isOpen = false;
      label.hidden = !current;
      details.hidden = true;
      dot.hidden = true;
      refresh();
    },
    draw(id, view, roll, ready) {
      eligible = ready && view.zoom >= 1.35;
      details.hidden = !isOpen || !eligible;
      if (!current || !eligible) {
        dot.hidden = true;
        return;
      }
      const latitude = current[2] * rad;
      const longitude = (current[3] + 180) * rad + view.yaw;
      const x = Math.sin(longitude) * Math.cos(latitude);
      const y = Math.sin(latitude);
      const z = Math.cos(longitude) * Math.cos(latitude);
      const y2 = Math.cos(view.pitch)*y - Math.sin(view.pitch)*z;
      const z2 = Math.sin(view.pitch)*y + Math.cos(view.pitch)*z;
      const radius = Math.min(stage.clientWidth,stage.clientHeight) * (id === 'saturn' ? .45 : .77) * view.zoom / 2;
      const left = stage.clientWidth/2 + (Math.cos(roll)*x - Math.sin(roll)*y2)*radius;
      const top = stage.clientHeight/2 - (Math.sin(roll)*x + Math.cos(roll)*y2)*radius;
      dot.hidden = z2 < .12 || left < 10 || left > stage.clientWidth-10 || top < 10 || top > stage.clientHeight-10;
      if (!dot.hidden) {
        dot.style.left = left+'px';
        dot.style.top = top+'px';
      }
    }
  };
}
