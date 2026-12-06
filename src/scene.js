import * as THREE from 'three';
import { paintBackdrop, seededRandom } from './backdrop.js';
import { createWinterEffects } from './winter-effects.js';
import { createChristmasGifts } from './christmas-gifts.js';
import { frameWidth, frameHeight, frameStyles, makeFrameGeometry, frameMotion, paintFrame } from './photo-frames.js';

const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const orbitRadius = 2.58;
const frameFlightSeconds = .67;
const vertex = `
  attribute vec3 scatterPosition;
  attribute vec3 shade;
  attribute float size;
  attribute float seed;
  attribute float garland;
  varying vec3 tint;
  varying float alpha;
  uniform float dispersion;
  uniform float burst;
  uniform float time;
  uniform float density;
  void main() {
    float curl = dispersion * (.38 + .11 * sin(seed * 13.));
    float spread = dispersion * (1. - garland);
    vec3 p = mix(position, scatterPosition, spread);
    p.xz = mat2(cos(curl), -sin(curl), sin(curl), cos(curl)) * p.xz;
    p.y += sin(time * .57 + seed * 17.) * .11 * spread + burst * (.3 + seed * .48) * (1. - garland);
    p.x += cos(time * .29 + seed * 13.) * .14 * spread;
    p.xz *= mix(1., .86, dispersion * garland);
    p.z -= dispersion * garland * 1.85;
    tint = mix(shade, mix(vec3(.55, .87, 1.), vec3(1., .83, .52), step(.73, seed)), dispersion * garland * .84);
    tint = mix(tint, vec3(1., .86, .62), burst * (.3 + seed * .32));
    alpha = .5 + .5 * sin(time * 2. + seed * 36.);
    gl_PointSize = size * density * (.79 + .21 * alpha + burst * .58 + garland * dispersion * .20);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
  }
`;
const fragment = `
  varying vec3 tint;
  varying float alpha;
  void main() {
    float d = length(gl_PointCoord - .5) * 2.;
    float light = pow(max(0., 1. - d), 2.) + .2 * (1. - smoothstep(0., 1., d));
    gl_FragColor = vec4(tint, light * (.65 + .35 * alpha));
  }
`;

function makeLights() {
  const random = seededRandom(4824);
  const count = 8100;
  const positions = new Float32Array(count * 3);
  const scattered = new Float32Array(count * 3);
  const shades = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const seeds = new Float32Array(count);
  const garland = new Float32Array(count);
  const green = new THREE.Color('#39ce99');
  const ice = new THREE.Color('#a4e5f4');
  const gold = new THREE.Color('#ffd47d');
  const rose = new THREE.Color('#ff706d');
  for (let i = 0; i < count; i++) {
    const ribbon = i < 1360;
    const ground = i >= 6850;
    const where = ribbon ? i / 1360 : random();
    const angle = ribbon ? where * Math.PI * 15.8 + (random() - .5) * .136 : random() * Math.PI * 2;
    const y = where * 4.97 - 2.53;
    const taper = 1 - where;
    const tier = .74 + .24 * (1 - (where * 7 % 1));
    const radius = ground ? random() ** .6 * 3.3
      : taper * orbitRadius * (ribbon ? 1.08 : tier * (.50 + random() ** .32 * .50));
    positions.set([
      Math.sin(angle) * radius,
      ground ? -2.57 - random() * .28 : y + (random() - .5) * (ribbon ? .09 : .19),
      Math.cos(angle) * radius,
    ], i * 3);

    const spread = random() ** .61;
    const spreadAngle = random() * Math.PI * 2;
    scattered.set([
      Math.cos(spreadAngle) * (2 + spread * 7.5),
      (random() - .5) * (5.5 + spread),
      Math.sin(spreadAngle) * (1.4 + spread * 3.6) - 2.6,
    ], i * 3);
    const roll = random();
    const tint = ribbon ? (roll < .8 ? gold : ice)
      : ground ? (roll < .35 ? gold : ice)
      : roll < .6 ? green : roll < .83 ? ice : roll < .94 ? gold : rose;
    const strength = ribbon ? 1 : .76;
    shades.set([Math.sqrt(tint.r) * strength, Math.sqrt(tint.g) * strength, Math.sqrt(tint.b) * strength], i * 3);
    sizes[i] = (ribbon ? 3.6 : 1.75) + random() ** 2 * (ground ? 3.5 : 4.8);
    seeds[i] = random();
    garland[i] = ribbon && i % 5 !== 0 ? 1 : 0;
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, values, dimensions] of [
    ['position', positions, 3], ['scatterPosition', scattered, 3], ['shade', shades, 3],
    ['size', sizes, 1], ['seed', seeds, 1], ['garland', garland, 1],
  ]) geometry.setAttribute(name, new THREE.BufferAttribute(values, dimensions));
  const material = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: { dispersion: { value: 0 }, burst: { value: 0 }, time: { value: 0 }, density: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const lights = new THREE.Points(geometry, material);
  lights.frustumCulled = false;
  return lights;
}

function glowTexture(star) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(128, 128, 1, 128, 128, 128);
  gradient.addColorStop(0, star ? '#fff2badd' : '#abe4fa75');
  gradient.addColorStop(.22, star ? '#ffcf8275' : '#79b8eb30');
  gradient.addColorStop(1, '#91bbf400');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  if (star) {
    ctx.fillStyle = '#ffedbd';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const theta = i * Math.PI / 5 - Math.PI / 2;
      const radius = i % 2 ? 20 : 55;
      ctx.lineTo(128 + Math.cos(theta) * radius, 128 + Math.sin(theta) * radius);
    }
    ctx.closePath();
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeOrnaments() {
  const random = seededRandom(129);
  const count = 58;
  const surface = new THREE.MeshPhongMaterial({
    shininess: 92,
    specular: '#ffedcf',
    transparent: true,
    depthWrite: false,
  });
  const ornaments = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 10), surface, count);
  const placement = new THREE.Object3D();
  const colors = ['#f25357', '#f8bd57', '#fa6574', '#63d4ed', '#f2d9a3'];
  for (let i = 0; i < count; i++) {
    const height = .075 + .84 * (i + random()) / count;
    const angle = i * 2.40;
    const radius = (1 - height) * orbitRadius * (.79 + random() * .17);
    placement.position.set(Math.sin(angle) * radius, height * 4.97 - 2.53, Math.cos(angle) * radius);
    placement.scale.setScalar(.041 + (1 - height) * .059 + random() * .051);
    placement.updateMatrix();
    ornaments.setMatrixAt(i, placement.matrix);
    ornaments.setColorAt(i, new THREE.Color(colors[i % colors.length]));
  }
  return ornaments;
}

async function makeThumbnail(photo, style, signal) {
  const response = await fetch(photo.url, { signal });
  if (!response.ok) throw Error('照片无法读取');
  const blob = await response.blob();
  const image = await createImageBitmap(blob);
  try {
    return paintFrame(style, image);
  } finally {
    image.close();
  }
}

export function createScene(host) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  const background = document.createElement('canvas');
  renderer.domElement.className = 'world';
  host.append(background, renderer.domElement);

  const camera = new THREE.OrthographicCamera(-5, 5, 4, -4, .1, 40);
  camera.position.set(0, .6, 13);
  camera.lookAt(0, 0, 0);
  const world = new THREE.Scene();
  const lights = makeLights();
  const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(true), transparent: true, depthWrite: false }));
  star.position.y = 2.55;
  star.scale.setScalar(1.4);
  const groundGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(false), transparent: true, depthWrite: false }));
  groundGlow.position.set(0, -2.42, -.3);
  groundGlow.scale.set(7.7, 1.65, 1);
  groundGlow.material.opacity = .68;
  const ornaments = makeOrnaments();
  const warmLight = new THREE.DirectionalLight('#ffdbab', 2.5);
  warmLight.position.set(-3, 7, 8);
  world.add(lights, groundGlow, star, ornaments, warmLight, new THREE.HemisphereLight(0xd3e6ff, 0x9c6187, 1.45));
  const updateGifts = createChristmasGifts(world);
  const effects = createWinterEffects(world);

  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const projected = new THREE.Vector3();
  const frameGeometry = makeFrameGeometry();
  const placeholders = new Map(frameStyles.map((style) => [style, paintFrame(style)]));
  const outlineGeometry = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-.53, -.54, 0), new THREE.Vector3(.53, -.54, 0),
    new THREE.Vector3(.53, .54, 0), new THREE.Vector3(-.53, .54, 0),
  ]);
  const outline = new THREE.LineLoop(outlineGeometry, new THREE.LineBasicMaterial({
    color: '#ffe8a9', transparent: true, depthWrite: false, depthTest: false,
  }));
  outline.renderOrder = 5;
  outline.visible = false;
  world.add(outline);
  let frames = [];
  let frameRequest = new AbortController();
  let mode = 'tree';
  let pointed = -1;
  let dispersion = 0;
  let openingStart = null;
  let openingFrom = 0;
  let openingStrength = 0;
  let lastTime;
  let orbitTime = 0;

  function layout() {
    const scale = Math.min(1.14, Math.sqrt(camera.right * camera.top / Math.max(1, frames.length)) * .81);
    for (const frame of frames) frame.size = scale * frame.motion.size;
  }

  function resize() {
    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    const sceneAspect = width / height;
    const density = Math.min(devicePixelRatio, 1.7);
    const halfHeight = Math.max(3.78, 2.85 / sceneAspect);
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.right = halfHeight * sceneAspect;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    lights.material.uniforms.density.value = density * Math.min(1.25, Math.max(.69, height / 660));
    effects.resize(camera, density * Math.min(1.22, Math.max(.83, height / 565)));
    renderer.setPixelRatio(density);
    renderer.setSize(width, height, false);
    paintBackdrop(background, width, height);
    layout();
  }
  new ResizeObserver(resize).observe(host);
  resize();

  function makeFrame(index) {
    const motion = frameMotion(index);
    const mesh = new THREE.Mesh(frameGeometry, new THREE.MeshBasicMaterial({
      map: placeholders.get(motion.style), transparent: true,
    }));
    mesh.renderOrder = 3;
    mesh.userData.index = index;
    mesh.visible = false;
    world.add(mesh);
    return {
      mesh, motion, width: motion.style.aspect ? frameHeight * motion.style.aspect : frameWidth,
      angle: 0, radius: 0, laneSpeed: 0, size: 1, elapsed: 0, orbitTime,
      delay: .13 + (index % 12) * .028 + (index % 7) * .009,
      progress: 0, arc: 0, openingFrom: 0, openingArc: 0, thumbnail: null,
    };
  }

  function setPhotos(photos) {
    frameRequest.abort();
    frameRequest = new AbortController();
    const { signal } = frameRequest;
    for (const frame of frames) {
      world.remove(frame.mesh);
      frame.thumbnail?.dispose();
      frame.mesh.material.dispose();
    }
    frames = photos.map((_, index) => makeFrame(index));
    const shuffled = [...frames];
    const random = seededRandom(19261 + frames.length);
    for (let i = shuffled.length - 1; i > 0; i--) {
      const other = Math.floor(random() * (i + 1));
      [shuffled[i], shuffled[other]] = [shuffled[other], shuffled[i]];
    }
    // Outer rings have more circumference and can carry more photos.
    const rings = THREE.MathUtils.clamp(Math.ceil(Math.sqrt(frames.length) / 2.1), 1, 5);
    const radiusAt = (ring) => rings === 1 ? .65 : .33 + ring * .59 / (rings - 1);
    const totalRadius = Array.from({ length: rings }, (_, ring) => radiusAt(ring)).reduce((sum, radius) => sum + radius, 0);
    let placed = 0;
    for (let ring = 0; ring < rings; ring++) {
      const radius = radiusAt(ring);
      const count = ring === rings - 1 ? frames.length - placed : Math.round(frames.length * radius / totalRadius);
      for (let slot = 0; slot < count; slot++) {
        const frame = shuffled[placed++];
        frame.angle = (slot + .5 + frame.motion.x * .48) * Math.PI * 2 / count + ring * 2.4;
        frame.radius = radius + frame.motion.y * (rings > 3 ? .16 : .23);
        frame.laneSpeed = .19 + (rings - 1 - ring) * .017;
      }
    }
    if (mode === 'photos') {
      for (const frame of frames) frame.progress = frame.openingFrom = 1;
    }
    pointed = -1;
    layout();
    const requests = frames.map((frame, index) => ({ frame, photo: photos[index] }));
    let next = 0;
    async function loadThumbnails() {
      while (!signal.aborted && next < requests.length) {
        const { frame, photo } = requests[next++];
        try {
          const texture = await makeThumbnail(photo, frame.motion.style, signal);
          if (signal.aborted) {
            texture.dispose();
            return;
          }
          frame.thumbnail = texture;
          frame.mesh.material.map = texture;
        } catch {
          // Keep this frame selectable so preview can show the error if the image is unavailable.
        }
      }
    }
    for (let i = 0; i < Math.min(5, requests.length); i++) void loadThumbnails();
    effects.sweep();
  }

  function loop(milliseconds) {
    const motionReduced = motionPreference.matches;
    const time = motionReduced ? 0 : milliseconds / 1000;
    const dt = Math.min(.05, (milliseconds - (lastTime ?? milliseconds - 16)) / 1000);
    lastTime = milliseconds;
    if (motionReduced) openingStart = null;
    else orbitTime += dt;
    const effectAge = openingStart === null ? -1 : Math.max(0, time - openingStart);
    const opening = mode === 'photos' && effectAge >= 0;
    openingStrength = opening ? 1 : THREE.MathUtils.damp(openingStrength, 0, 14, dt);
    if (motionReduced) {
      dispersion = Number(mode === 'photos');
    } else if (opening) {
      const sweep = THREE.MathUtils.clamp((effectAge - .055) / .77, 0, 1);
      dispersion = THREE.MathUtils.lerp(openingFrom, 1, 1 - (1 - sweep) ** 3);
    } else {
      dispersion = THREE.MathUtils.damp(dispersion, Number(mode === 'photos'), 5.9, dt);
    }
    const flare = effectAge < 0 ? 0
      : THREE.MathUtils.smoothstep(effectAge, 0, .13) * (1 - THREE.MathUtils.smoothstep(effectAge, .19, .88)) * openingStrength;
    lights.material.uniforms.dispersion.value = dispersion;
    lights.material.uniforms.burst.value = flare;
    lights.material.uniforms.time.value = time;
    lights.rotation.y = time * .108;
    star.material.opacity = THREE.MathUtils.clamp(1 - dispersion * .12 + flare * .48, 0, 1);
    star.position.set(0, 2.55 + dispersion * .13, dispersion * -2.34);
    star.scale.setScalar(1.39 + Math.sin(time * 2) * .10 + flare * 1.18 - dispersion * .16);
    ornaments.rotation.y = lights.rotation.y;
    ornaments.material.opacity = (1 - dispersion) ** 2;
    ornaments.visible = dispersion < .95;
    updateGifts(motionReduced ? 0 : orbitTime, dispersion, flare, camera.right, camera.top);
    groundGlow.material.opacity = .66 - dispersion * .18 + flare * .35;
    effects.update(time, effectAge, openingStrength, dispersion, motionReduced);

    outline.visible = false;
    for (const [index, frame] of frames.entries()) {
      const { mesh, motion } = frame;
      const travel = opening ? THREE.MathUtils.clamp((effectAge - frame.delay) / frameFlightSeconds, 0, 1) : 0;
      const progress = motionReduced ? Number(mode === 'photos')
        : opening ? THREE.MathUtils.lerp(frame.openingFrom, 1, 1 - (1 - travel) ** 3)
        : THREE.MathUtils.damp(frame.progress, Number(mode === 'photos'), 7.4, dt);
      const arc = motionReduced ? 0 : opening
        ? frame.openingArc * Math.exp(-8 * effectAge) + Math.sin(Math.PI * travel) * (1 - travel) * (1 - frame.openingFrom)
        : THREE.MathUtils.damp(frame.arc, 0, 7.4, dt);
      frame.progress = progress;
      frame.arc = arc;
      const selected = index === pointed && mode === 'photos' && progress >= .99 && arc <= .035;
      mesh.visible = progress > .012;
      if (!mesh.visible) continue;
      if (!selected || motionReduced) {
        if (!motionReduced) {
          frame.elapsed += dt;
          const catchUp = Math.min(.6, (orbitTime - frame.orbitTime) * .8);
          frame.orbitTime = Math.min(orbitTime, frame.orbitTime + dt * (1 + catchUp));
        }
        const { phase, speed, spin } = motion;
        const t = phase + (motionReduced ? 0 : frame.elapsed * speed);
        const turn = frame.angle + (motionReduced ? 0 : frame.orbitTime * frame.laneSpeed);
        const radius = frame.radius + Math.sin(t * .87) * .019;
        const halfCard = Math.hypot(frame.width, frameHeight) * frame.size * .54;
        const x = Math.cos(turn) * Math.max(0, camera.right - halfCard) * radius * .98;
        const y = Math.sin(turn) * camera.top * radius * .71 + Math.cos(t * 1.21) * .075;
        mesh.position.set(
          x * progress + Math.sin(phase) * arc * .83,
          THREE.MathUtils.lerp(-.79 + .38 * Math.cos(phase), y, progress) + arc * .96,
          .38 + Math.sin(turn + .47) * .76 + motion.depth * .49,
        );
        mesh.rotation.set(
          motionReduced ? 0 : Math.sin(t * .86) * .16,
          motionReduced ? 0 : phase + frame.elapsed * spin + Math.cos(phase) * arc * 3.0,
          motionReduced ? 0 : Math.sin(t * .71) * .17 + Math.sin(phase) * arc * .74,
        );
      }
      const scale = frame.size * (.40 + .60 * progress + arc * .13);
      mesh.scale.set(frame.width * scale, frameHeight * scale, scale);
      mesh.material.opacity = progress;
      mesh.renderOrder = selected ? 4 : 3;
      mesh.material.depthTest = !selected;
      mesh.material.depthWrite = progress >= .98 && !selected;
      if (selected) {
        outline.position.copy(mesh.position);
        outline.rotation.copy(mesh.rotation);
        outline.scale.copy(mesh.scale);
        outline.visible = true;
      }
    }
    renderer.render(world, camera);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  function positionOf(index, rect = host.getBoundingClientRect()) {
    const frame = frames[index];
    if (!frame?.mesh.visible) return null;
    const { mesh } = frame;
    projected.copy(mesh.position).project(camera);
    return {
      x: rect.left + (projected.x * .5 + .5) * rect.width,
      y: rect.top + (.5 - projected.y * .5) * rect.height,
      width: mesh.scale.x * rect.width / (camera.right - camera.left),
      height: mesh.scale.y * rect.height / (camera.top - camera.bottom),
    };
  }

  function canSelect() {
    return mode === 'photos' && frames.length > 0
      && frames.every((frame) => frame.progress >= .99 && frame.arc <= .035);
  }

  function hitAt(x, y, forgiving = false, heldIndex = -1) {
    if (!canSelect()) return -1;
    const rect = host.getBoundingClientRect();
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return -1;
    pointer.set((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2);
    ray.setFromCamera(pointer, camera);
    if (frames[pointed] && ray.intersectObject(frames[pointed].mesh, false).length) return pointed;
    if (forgiving && heldIndex === pointed) {
      const held = positionOf(heldIndex, rect);
      if (held && Math.abs(held.x - x) <= held.width * .5 + 16
          && Math.abs(held.y - y) <= held.height * .5 + 18) return heldIndex;
    }
    const found = ray.intersectObjects(frames.map((frame) => frame.mesh), false)[0];
    if (found) return found.object.userData.index;
    let nearest = -1;
    let bestDistance = Infinity;
    frames.forEach((_, index) => {
      if (!forgiving && index !== pointed) return;
      const bounds = positionOf(index, rect);
      if (!bounds) return;
      const dx = Math.abs(bounds.x - x);
      const dy = Math.abs(bounds.y - y);
      const margin = forgiving ? Math.min(15, Math.max(5, bounds.width * .19)) : 3;
      const across = Math.abs(Math.cos(frames[index].mesh.rotation.y));
      const width = bounds.width * across;
      const height = bounds.height;
      const distance = Math.hypot(dx / (width + margin * 2), dy / (height + margin * 2));
      if (dx <= width * .5 + margin && dy <= height * .5 + margin && distance < bestDistance) {
        nearest = index;
        bestDistance = distance;
      }
    });
    return nearest;
  }

  return {
    setMode(value) {
      if (mode === value) return;
      if (value === 'tree') effects.collapse();
      if (value === 'photos') {
        openingStart = motionPreference.matches ? null : performance.now() / 1000;
        openingFrom = dispersion;
        for (const frame of frames) {
          frame.openingFrom = frame.progress;
          frame.openingArc = frame.arc;
        }
      }
      mode = value;
    },
    setPointed(index) {
      if (pointed !== index && index >= 0 && mode === 'photos') {
        const frame = frames[index];
        if (frame?.mesh.visible) effects.pointerPulse(frame.mesh.position);
      }
      pointed = index;
    },
    setPhotos,
    hitAt,
    positionOf,
  };
}

export function createFallback(host) {
  const background = document.createElement('canvas');
  const tree = document.createElement('div');
  tree.className = 'fallback-tree';
  tree.textContent = '🎄';
  tree.setAttribute('aria-hidden', 'true');
  const grid = document.createElement('div');
  grid.className = 'fallback-frames';
  grid.hidden = true;
  host.append(background, tree, grid);
  function resizeGrid() {
    const count = grid.childElementCount;
    if (!count || grid.hidden) return;
    const width = Math.max(1, grid.clientWidth);
    const height = Math.max(1, grid.clientHeight);
    const columns = Math.min(count, Math.max(1, Math.ceil(Math.sqrt(count * width / height / 1.2))));
    const rows = Math.ceil(count / columns);
    const cardHeight = Math.min(130, height / rows * .81, width / columns * .71);
    grid.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
    grid.style.gridTemplateRows = `repeat(${rows}, minmax(0, 1fr))`;
    grid.style.setProperty('--fallback-card-height', `${cardHeight}px`);
  }
  new ResizeObserver(() => {
    paintBackdrop(background, Math.max(1, host.clientWidth), Math.max(1, host.clientHeight));
    resizeGrid();
  }).observe(host);

  return {
    setMode(value) {
      tree.hidden = value === 'photos';
      grid.hidden = !tree.hidden;
      resizeGrid();
    },
    setPhotos(photos) {
      grid.replaceChildren(...photos.map((photo, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.frame = index;
        const motion = frameMotion(index);
        button.dataset.style = motion.style.name;
        button.style.setProperty('--drift-time', `${9 / motion.speed}s`);
        button.style.setProperty('--drift-delay', `-${motion.phase}s`);
        button.style.setProperty('--drift-x', `${motion.x * 14}px`);
        button.style.setProperty('--drift-y', `${motion.y * 12}px`);
        const img = document.createElement('img');
        img.src = photo.url;
        img.alt = '';
        img.loading = 'lazy';
        button.setAttribute('aria-label', photo.name);
        button.title = photo.name;
        const face = document.createElement('span');
        face.className = 'fallback-face';
        face.append(img);
        const back = face.cloneNode(true);
        back.classList.add('fallback-back');
        back.setAttribute('aria-hidden', 'true');
        button.append(face, back);
        return button;
      }));
      resizeGrid();
    },
    setPointed(index) {
      Array.from(grid.children).forEach((child, i) => child.classList.toggle('is-pointed', i === index));
    },
    hitAt(x, y) {
      const button = document.elementFromPoint(x, y)?.closest('[data-frame]');
      return button && grid.contains(button) ? Number(button.dataset.frame) : -1;
    },
    positionOf(index) {
      const bounds = grid.children[index]?.getBoundingClientRect();
      return bounds ? { x: bounds.x + bounds.width * .5, y: bounds.y + bounds.height * .5, width: bounds.width, height: bounds.height } : null;
    },
  };
}
