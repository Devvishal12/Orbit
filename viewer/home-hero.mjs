import { AmbientLight, Color, DirectionalLight, ExtrudeGeometry, Group, Mesh,
  MeshBasicMaterial, MeshPhysicalMaterial, OrthographicCamera, Scene, Shape,
  ShapeGeometry, SRGBColorSpace, TextureLoader, WebGLRenderer } from 'three';

export async function mountHero(host, active, images = ['earth', 'jupiter', 'saturn'].map(name => `./assets/hero-cards/${name}.webp`)) {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.domElement.setAttribute('aria-hidden', 'true');
  let textures = [];
  try {
    const loader = new TextureLoader();
    const results = await Promise.allSettled(images.map(async url => {
      const texture = await loader.loadAsync(url);
      texture.colorSpace = SRGBColorSpace;
      return texture;
    }));
    textures = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
    if (textures.length !== 3) throw new Error('Hero textures could not load');
  } catch (error) {
    textures.forEach(texture => texture.dispose());
    renderer.dispose();
    throw error;
  }

  const scene = new Scene(), fan = new Group();
  scene.add(fan, new AmbientLight(0xffffff, 2));
  const key = new DirectionalLight(0xffe8d4, 3);
  key.position.set(-3, 5, 6);
  scene.add(key);
  const camera = new OrthographicCamera(-2.5, 2.5, 1.7, -1.7, .1, 20);
  camera.position.set(0, 0, 8);

  const width = 1.65, height = 2.28, radius = .12;
  const x = -width / 2, y = -height / 2;
  const shape = new Shape();
  shape.moveTo(x + radius, y);
  shape.lineTo(-x - radius, y);
  shape.quadraticCurveTo(-x, y, -x, y + radius);
  shape.lineTo(-x, -y - radius);
  shape.quadraticCurveTo(-x, -y, -x - radius, -y);
  shape.lineTo(x + radius, -y);
  shape.quadraticCurveTo(x, -y, x, -y - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);

  const slab = new ExtrudeGeometry(shape, { depth: .055, steps: 1, bevelSize: .022,
    bevelThickness: .018, bevelSegments: 3, curveSegments: 10 });
  const face = new ShapeGeometry(shape, 12);
  const positions = face.getAttribute('position'), uv = face.getAttribute('uv');
  const glass = new MeshPhysicalMaterial({ color: 0x827266, metalness: .32, roughness: .19, clearcoat: 1 });
  textures.forEach((texture, i) => {
    const card = new Group(), side = i - 1;
    const imageGeometry = face.clone(), imageUV = imageGeometry.getAttribute('uv');
    const ratio = (texture.image.width / texture.image.height) / (width / height);
    const scaleX = Math.min(1, 1 / ratio), scaleY = Math.min(1, ratio);
    for (let j = 0; j < uv.count; j++) {
      imageUV.setXY(j, .5 + positions.getX(j) / width * scaleX, .5 + positions.getY(j) / height * scaleY);
    }
    const image = new MeshBasicMaterial({ map: texture, color: new Color(i === 1 ? 0xffffff : 0xc4cbd4) });
    image.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        float sweep = smoothstep(.16, .23, vMapUv.y + .43 * vMapUv.x) *
          (1. - smoothstep(.26, .83, vMapUv.y + .43 * vMapUv.x));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.88,.71,.56), sweep * .075);
      `);
    };
    const print = new Mesh(imageGeometry, image);
    print.position.z = .074;
    card.add(new Mesh(slab, glass), print);
    card.position.set(side * 1.14, side === 0 ? .09 : -.04, side === 0 ? .49 : .04);
    card.rotation.set(-.075, -side * .27, -side * .21);
    fan.add(card);
  });
  host.append(renderer.domElement);
  let request = 0, phase = 0, last = 0, contextLost = false;
  const resize = () => {
    const width = host.clientWidth, height = host.clientHeight;
    if (!width || !height) return;
    const aspect = width / height, half = Math.max(1.5, 2.28 / aspect);
    camera.left = -half * aspect;
    camera.right = half * aspect;
    camera.top = half;
    camera.bottom = -half;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  };
  function draw(now) {
    request = 0;
    if (contextLost || !active()) { last = 0; return; }
    phase += last ? Math.min((now - last) / 1000, .05) : 0;
    last = now;
    fan.rotation.y = .08 + Math.sin(phase * .75) * .11;
    fan.rotation.x = Math.cos(phase * .60) * .048;
    renderer.render(scene, camera);
    host.dataset.heroReady = 'true';
    request = requestAnimationFrame(draw);
  }
  const refresh = () => {
    if (contextLost || !active()) {
      cancelAnimationFrame(request);
      request = 0;
      last = 0;
    } else if (!request) {
      resize();
      request = requestAnimationFrame(draw);
    }
  };
  const observer = new ResizeObserver(() => { if (active()) resize(); });
  observer.observe(host);
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    contextLost = true;
    delete host.dataset.heroReady;
    refresh();
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => { contextLost = false; refresh(); });
  refresh();
  return refresh;
}
