import * as THREE from 'three';
import { seededRandom } from './backdrop.js';

// 共享 GLSL：3 octave value-noise FBM。全屏层只用 3 层，控制 fragment 指令数。
const noiseGLSL = `
  float hash21(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * .1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3. - 2. * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1., 0.));
    float c = hash21(i + vec2(0., 1.));
    float d = hash21(i + vec2(1., 1.));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  float fbm3(vec2 p) {
    float f = 0.;
    float a = .5;
    mat2 rot = mat2(.80, .60, -.60, .80);
    for (int i = 0; i < 3; i++) {
      f += a * valueNoise(p);
      p = rot * p * 2.03;
      a *= .5;
    }
    return f;
  }
`;

// 全屏层统一用 2x2 平面，resize 时按相机正交范围缩放，避免写死尺寸。
function makeScreenPlane(material, renderOrder) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.position.z = -.9;
  mesh.frustumCulled = false;
  mesh.renderOrder = renderOrder;
  return mesh;
}

function makeFlakeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.translate(64, 64);
  ctx.strokeStyle = '#e5f6ff';
  ctx.shadowColor = '#a6dcff';
  ctx.shadowBlur = 7;
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -49);
    ctx.moveTo(-13, -36);
    ctx.lineTo(0, -27);
    ctx.lineTo(13, -36);
    ctx.moveTo(-7, -46);
    ctx.lineTo(0, -39);
    ctx.lineTo(7, -46);
  }
  ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeSnow() {
  const random = seededRandom(128);
  const count = 1040;
  const positions = new Float32Array(count * 3);
  const variation = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions.set([random() * 2 - 1, random(), random()], i * 3);
    variation.set([random(), random(), random()], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('variation', new THREE.BufferAttribute(variation, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: {
      flake: { value: makeFlakeTexture() },
      time: { value: 0 },
      density: { value: 1 },
      gust: { value: 0 },
      extent: { value: new THREE.Vector2(5, 4) },
    },
    vertexShader: `
      attribute vec3 variation;
      uniform vec2 extent;
      uniform float time;
      uniform float density;
      uniform float gust;
      varying float clarity;
      varying float opacity;
      varying float spin;
      void main() {
        float layer = pow(position.z, 2.3);
        float y = fract(position.y - time * (.039 + .10 * layer + variation.y * .026));
        float sway = sin(time * (.50 + layer) + variation.x * 32.);
        float x = position.x * (extent.x + .35) + sway * (.08 + .34 * layer);
        x -= time * (.10 + .22 * layer);
        float span = extent.x + .43;
        x = mod(x + span, span * 2.) - span;
        vec2 p = vec2(x, (y * 2. - 1.) * (extent.y + .45));
        p += normalize(p + vec2(.001)) * gust * (.20 + .76 * layer);
        clarity = step(.9, variation.z) * smoothstep(.28, .52, layer);
        opacity = (.27 + layer * .52) * (.73 + .27 * variation.y);
        spin = variation.y * 6.28 + time * (variation.x - .5) * .74;
        gl_PointSize = density * (1.9 + layer * 5.8 + clarity * 24. * (.36 + .64 * variation.x));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.8 + 5. * layer, 1.);
      }
    `,
    fragmentShader: `
      uniform sampler2D flake;
      varying float clarity;
      varying float opacity;
      varying float spin;
      void main() {
        vec2 uv = gl_PointCoord - .5;
        float soft = 1. - smoothstep(.02, .49, length(uv));
        vec2 turned = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * uv;
        float snowflake = texture2D(flake, turned + .5).a;
        gl_FragColor = vec4(mix(vec3(.67, .84, 1.), vec3(.92, .98, 1.), clarity), mix(soft, snowflake, clarity) * opacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const snow = new THREE.Points(geometry, material);
  snow.frustumCulled = false;
  snow.renderOrder = 2;
  return snow;
}

function makeSparks() {
  const random = seededRandom(362);
  const count = 1640;
  const starts = new Float32Array(count * 3);
  const motion = new Float32Array(count * 4);
  const shades = new Float32Array(count * 3);
  const detail = new Float32Array(count * 3);
  const colors = ['#fff2cc', '#ffc96f', '#ec776f', '#92e8ff', '#fff2cc', '#b6e6ff'];
  for (let i = 0; i < count; i++) {
    const trail = i >= 900;
    const stream = Math.floor((i - 900) / 185);
    const phase = trail ? (i - 900) % 185 / 185 : random();
    const angle = trail ? stream * Math.PI / 2 + phase * .36 + (random() - .5) * .16 : random() * Math.PI * 2;
    const speed = trail ? 3.3 + phase * 4.7 + random() * .28 : 1.35 + random() ** .57 * 7.1;
    const originY = trail ? .05 + Math.cos(stream * 2.7) * .44 : (random() - .5) * 3.2;
    starts.set([(random() - .5) * .9, originY, (random() - .5) * 2.1], i * 3);
    motion.set([
      angle, speed, trail ? .035 + phase * .27 : random() ** 1.6 * .47,
      trail ? .95 + phase * .56 : .42 + random() * 1.12,
    ], i * 4);
    const color = new THREE.Color(colors[trail ? (stream % 2 ? 3 : 1) : Math.floor(random() * colors.length)]);
    shades.set([Math.sqrt(color.r), Math.sqrt(color.g), Math.sqrt(color.b)], i * 3);
    detail.set([2.0 + random() ** 2.3 * (trail ? 8 : 17), trail ? 1 : 0, random()], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(starts, 3));
  geometry.setAttribute('flight', new THREE.BufferAttribute(motion, 4));
  geometry.setAttribute('shade', new THREE.BufferAttribute(shades, 3));
  geometry.setAttribute('detail', new THREE.BufferAttribute(detail, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { age: { value: -1 }, density: { value: 1 }, strength: { value: 1 } },
    vertexShader: `
      attribute vec4 flight;
      attribute vec3 shade;
      attribute vec3 detail;
      uniform float age;
      uniform float density;
      uniform float strength;
      varying vec3 tint;
      varying float brightness;
      varying float angle;
      varying float sparkle;
      void main() {
        float t = clamp((age - flight.z) / flight.w, 0., 1.);
        float spread = 1. - pow(1. - t, 2.8);
        angle = flight.x + spread * (.18 + .78 * detail.y);
        vec3 p = position;
        p.x += cos(angle) * flight.y * spread;
        p.y += sin(angle) * flight.y * spread * .61 + .84 * t - 1.55 * t * t;
        p.z -= spread * 1.2;
        float shimmer = .74 + .26 * cos(age * (18. + 12. * detail.z) + detail.z * 40.);
        brightness = smoothstep(0., .04, age - flight.z) * (1. - smoothstep(.37, 1., t)) * shimmer * strength;
        tint = shade;
        sparkle = step(.62, detail.z) * (1. - detail.y);
        gl_PointSize = density * detail.x * (.55 + .64 * (1. - t));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }
    `,
    fragmentShader: `
      varying vec3 tint;
      varying float brightness;
      varying float angle;
      varying float sparkle;
      void main() {
        vec2 uv = (gl_PointCoord - .5) * 2.;
        uv = mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * uv;
        float core = pow(max(0., 1. - length(uv * vec2(.78, 1.65))), 2.);
        vec2 rays = abs(uv);
        float flare = max((1. - smoothstep(.02, .14, rays.y)) * pow(max(0., 1. - rays.x), 1.5),
                          (1. - smoothstep(.01, .10, rays.x)) * pow(max(0., 1. - rays.y), 2.4));
        gl_FragColor = vec4(tint, brightness * max(core, flare * (.30 + .57 * sparkle)));
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const sparks = new THREE.Points(geometry, material);
  sparks.frustumCulled = false;
  sparks.renderOrder = 2;
  return sparks;
}

function makeWave() {
  const material = new THREE.ShaderMaterial({
    uniforms: { age: { value: 0 }, strength: { value: 1 } },
    vertexShader: `
      varying vec2 positionOnPlane;
      void main() {
        positionOnPlane = (uv - .5) * 2.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      uniform float age;
      uniform float strength;
      varying vec2 positionOnPlane;
      void main() {
        vec2 p = positionOnPlane;
        float angle = atan(p.y, p.x + .0001);
        float r = length(p * vec2(1., 1.08));
        float travel = 1. - pow(1. - age, 2.2);
        float ripple = r - .07 - .89 * travel;
        float fade = smoothstep(0., .046, age) * (1. - smoothstep(.29, 1., age));
        float warm = exp(-36. * abs(ripple)) * (.22 + .37 * pow(abs(sin(angle * 2.1 + age * 4.)), 3.));
        float cool = exp(-26. * abs(ripple + .053)) * (.16 + .28 * pow(abs(cos(angle * 1.9 - age * 5.)), 3.));
        float glow = exp(-4.5 * r) * (1. - smoothstep(0., .45, age)) * .74;
        float edge = 1. - smoothstep(.79, 1., r);
        float light = (warm + cool + glow) * fade * edge;
        vec3 tint = mix(vec3(.48, .83, 1.), vec3(1., .73, .37), warm / max(.001, warm + cool));
        gl_FragColor = vec4(tint, light * strength);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const wave = new THREE.Mesh(new THREE.PlaneGeometry(14.6, 9.2), material);
  wave.position.set(0, .03, -.8);
  wave.renderOrder = 1;
  return wave;
}

// 常驻 1：低空流动薄雾。只画下半屏（discard），3 octave FBM + 单层 domain warp。
function makeGroundHaze() {
  const material = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, strength: { value: 1 } },
    vertexShader: `
      varying vec2 planeUv;
      void main() {
        planeUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      uniform float time;
      uniform float strength;
      varying vec2 planeUv;
      ${noiseGLSL}
      void main() {
        if (planeUv.y > .68) discard;
        vec2 p = vec2(planeUv.x * 3.4, planeUv.y * 2.6);
        float drift = time * .045;
        vec2 warp = vec2(valueNoise(p * .55 + vec2(drift)),
                         valueNoise(p * .48 - vec2(drift))) - vec2(.5);
        float density = fbm3(p + warp * .55 + vec2(drift * 1.7, -drift * .6));
        float band = smoothstep(.34, .78, density);
        float height = 1. - smoothstep(.06, .66, planeUv.y);
        float edges = smoothstep(0., .14, planeUv.x) * smoothstep(0., .14, 1. - planeUv.x);
        float light = band * height * edges * .13;
        vec3 tint = mix(vec3(.36, .68, .95), vec3(.98, .76, .48),
                        smoothstep(.30, .72, planeUv.x) * .55);
        gl_FragColor = vec4(tint, light * strength);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  return makeScreenPlane(material, 0);
}

// 常驻 2：上升的暖色光尘，与冷色飘雪形成冷暖对比；双层辉光模拟 bloom。
function makeMotes() {
  const random = seededRandom(907);
  const count = 460;
  const starts = new Float32Array(count * 3);
  const motion = new Float32Array(count * 3);
  const shades = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    starts.set([(random() * 2 - 1) * 1.15, random(), random()], i * 3);
    motion.set([random(), .045 + random() ** 1.7 * .11, 1.4 + random() ** 2.2 * 5.2], i * 3);
    const color = new THREE.Color(random() < .72
      ? (random() < .5 ? '#ffd9a0' : '#ffeec4') : '#a9e4ff');
    shades.set([Math.sqrt(color.r), Math.sqrt(color.g), Math.sqrt(color.b)], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(starts, 3));
  geometry.setAttribute('motion', new THREE.BufferAttribute(motion, 3));
  geometry.setAttribute('shade', new THREE.BufferAttribute(shades, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      density: { value: 1 },
      strength: { value: 1 },
      extent: { value: new THREE.Vector2(5, 4) },
    },
    vertexShader: `
      attribute vec3 motion;
      attribute vec3 shade;
      uniform float time;
      uniform float density;
      uniform float strength;
      uniform vec2 extent;
      varying vec3 tint;
      varying float glow;
      void main() {
        float phase = fract(motion.x + time * motion.y);
        float sway = sin(time * (.35 + motion.y * 4.) + motion.x * 31.) * .12;
        float x = position.x * extent.x * 1.05 + sway;
        float y = (phase * 2. - 1.) * (extent.y + .3);
        float z = position.z * 3. - 1.5;
        float flicker = .62 + .38 * sin(time * (2.1 + motion.y * 9.) + motion.x * 52.);
        float fade = smoothstep(0., .12, phase) * (1. - smoothstep(.72, 1., phase));
        glow = fade * flicker * strength;
        tint = shade;
        gl_PointSize = density * motion.z * (.7 + .5 * flicker) * (1. + position.z * .5);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(x, y, z, 1.);
      }
    `,
    fragmentShader: `
      varying vec3 tint;
      varying float glow;
      void main() {
        vec2 uv = (gl_PointCoord - .5) * 2.;
        float r = length(uv);
        float core = exp(-r * r * 9.);
        float halo = exp(-r * 2.6) * .28;
        gl_FragColor = vec4(tint, (core + halo) * glow * .55);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const motes = new THREE.Points(geometry, material);
  motes.frustumCulled = false;
  motes.renderOrder = 2;
  return motes;
}

// 常驻 3：绕树的椭圆旋转光环，照片展开时随 dispersion 淡出。
function makeHalo() {
  const material = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, strength: { value: 1 } },
    vertexShader: `
      varying vec2 planeUv;
      void main() {
        planeUv = (uv - .5) * 2.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      uniform float time;
      uniform float strength;
      varying vec2 planeUv;
      void main() {
        vec2 p = planeUv;
        float angle = atan(p.y, p.x + .0001);
        float ringR = length(vec2(p.x, p.y * 2.15));
        float spin = pow(abs(sin(angle * 2. + time * .24)), 4.);
        float r1 = exp(-38. * abs(ringR - .74)) * (.30 + .55 * spin);
        float r2 = exp(-52. * abs(ringR - .92))
                 * (.14 + .30 * pow(abs(cos(angle * 3. - time * .31)), 4.));
        float center = exp(-6.5 * length(vec2(p.x, p.y * 1.3))) * .10;
        float edge = 1. - smoothstep(.95, 1.35, ringR);
        float light = (r1 + r2 + center) * edge;
        vec3 tint = mix(vec3(.55, .82, 1.), vec3(1., .86, .62), .25 + .35 * spin);
        gl_FragColor = vec4(tint, light * strength * .34);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  return makeScreenPlane(material, 0);
}

// 交互 1：指向相框时在该位置炸开冰晶碎屑与柔光。可重复触发。
function makePointerBurst() {
  const random = seededRandom(2411);
  const count = 132;
  const starts = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 4);
  const shades = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    seeds.set([
      random() * Math.PI * 2,
      .28 + random() ** .7 * 1.15,
      random() * .12,
      2. + random() ** 2 * 7.,
    ], i * 4);
    const color = new THREE.Color(random() < .6 ? '#ffe3a8' : '#b9eaff');
    shades.set([Math.sqrt(color.r), Math.sqrt(color.g), Math.sqrt(color.b)], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(starts, 3));
  geometry.setAttribute('seeds', new THREE.BufferAttribute(seeds, 4));
  geometry.setAttribute('shade', new THREE.BufferAttribute(shades, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: {
      age: { value: -1 },
      origin: { value: new THREE.Vector3() },
      density: { value: 1 },
      strength: { value: 1 },
    },
    vertexShader: `
      attribute vec4 seeds;
      attribute vec3 shade;
      uniform float age;
      uniform vec3 origin;
      uniform float density;
      uniform float strength;
      varying vec3 tint;
      varying float glow;
      void main() {
        float t = clamp((age - seeds.z) / .62, 0., 1.);
        float spread = 1. - pow(1. - t, 2.6);
        vec3 p = origin;
        p.x += cos(seeds.x) * seeds.y * spread;
        p.y += sin(seeds.x) * seeds.y * spread * .82 - .34 * t * t;
        p.z += .12 + sin(seeds.x * 3.) * .08;
        float shimmer = .72 + .28 * sin(age * 26. + seeds.x * 9.);
        glow = smoothstep(0., .06, age - seeds.z)
             * (1. - smoothstep(.42, 1., t)) * shimmer * strength;
        tint = shade;
        gl_PointSize = density * seeds.w * (.62 + .55 * (1. - t));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }
    `,
    fragmentShader: `
      varying vec3 tint;
      varying float glow;
      void main() {
        vec2 uv = (gl_PointCoord - .5) * 2.;
        float r = length(uv);
        float core = exp(-r * r * 11.);
        float halo = exp(-r * 3.) * .3;
        gl_FragColor = vec4(tint, (core + halo) * glow * .85);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const burst = new THREE.Points(geometry, material);
  burst.frustumCulled = false;
  burst.renderOrder = 3;
  return burst;
}

// 交互 2：翻页时横向扫过的雪雾带，带噪声碎雪。
function makePageSweep() {
  const material = new THREE.ShaderMaterial({
    uniforms: { age: { value: -1 }, strength: { value: 1 } },
    vertexShader: `
      varying vec2 planeUv;
      void main() {
        planeUv = (uv - .5) * 2.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      uniform float age;
      uniform float strength;
      varying vec2 planeUv;
      ${noiseGLSL}
      void main() {
        float t = clamp(age / .78, 0., 1.);
        float head = mix(-1.35, 1.35, t);
        vec2 p = planeUv;
        float n = valueNoise(vec2(p.x * 4. + t * 3., p.y * 3.5)) - .5;
        float d = p.x - head + n * .16;
        float band = exp(-d * d * 5.5);
        float speck = pow(max(0., valueNoise(vec2(p.x * 24., p.y * 22.) + vec2(t * 2.))), 3.) * band;
        float fade = sin(3.14159 * t);
        float light = (band * .19 + speck * .32) * fade * strength;
        vec3 tint = mix(vec3(.72, .88, 1.), vec3(1., .93, .78), smoothstep(-.2, .8, p.x));
        gl_FragColor = vec4(tint, light);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  return makeScreenPlane(material, 3);
}

// 交互 3：聚回圣诞树时向内收束的光环 + 中心闪光。
function makeCollapse() {
  const material = new THREE.ShaderMaterial({
    uniforms: { age: { value: -1 }, strength: { value: 1 } },
    vertexShader: `
      varying vec2 planeUv;
      void main() {
        planeUv = (uv - .5) * 2.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      uniform float age;
      uniform float strength;
      varying vec2 planeUv;
      void main() {
        float t = clamp(age / .86, 0., 1.);
        vec2 p = planeUv * vec2(1., 1.08);
        float r = length(p);
        float angle = atan(p.y, p.x + .0001);
        float radius = mix(1.32, .02, 1. - pow(1. - t, 2.2));
        float ring = exp(-26. * abs(r - radius));
        float spokes = .55 + .45 * pow(abs(sin(angle * 6. + t * 3.)), 3.);
        float flash = exp(-5. * r) * pow(1. - t, 2.) * .55;
        float fade = smoothstep(0., .08, t) * (1. - smoothstep(.72, 1., t));
        float light = (ring * spokes * .42 + flash) * fade * strength;
        vec3 tint = mix(vec3(.62, .86, 1.), vec3(1., .84, .58), 1. - t);
        gl_FragColor = vec4(tint, light);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  return makeScreenPlane(material, 3);
}

export function createWinterEffects(world) {
  const haze = makeGroundHaze();
  const halo = makeHalo();
  const snow = makeSnow();
  const motes = makeMotes();
  const sparks = makeSparks();
  const wave = makeWave();
  const burst = makePointerBurst();
  const sweep = makePageSweep();
  const collapse = makeCollapse();
  const planes = [haze, halo, sweep, collapse];
  sparks.visible = wave.visible = burst.visible = sweep.visible = collapse.visible = false;
  world.add(haze, halo, snow, motes, wave, sparks, burst, sweep, collapse);

  const reduceQuery = matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = reduceQuery.matches;
  let clock = 0;
  let burstAt = -100;
  let sweepAt = -100;
  let collapseAt = -100;
  let lastSweep = -100;
  const burstLife = .78;
  const sweepLife = .78;
  const collapseLife = .86;

  return {
    resize(camera, density) {
      snow.material.uniforms.extent.value.set(camera.right, camera.top);
      snow.material.uniforms.density.value = density;
      sparks.material.uniforms.density.value = density;
      motes.material.uniforms.extent.value.set(camera.right, camera.top);
      motes.material.uniforms.density.value = density;
      burst.material.uniforms.density.value = density;
      for (const plane of planes) plane.scale.set(camera.right * 1.06, camera.top * 1.06, 1);
    },

    update(time, openingAge, strength, dispersion = 0, motionReduced = reduceQuery.matches) {
      clock = time;
      reduced = motionReduced;
      const active = openingAge >= 0 && openingAge < 1.92 && strength > .012;
      const glowAge = active ? openingAge / 1.14 : 1;
      sparks.visible = active && !reduced;
      wave.visible = glowAge < 1 && !reduced;
      sparks.material.uniforms.age.value = openingAge;
      sparks.material.uniforms.strength.value = strength;
      wave.material.uniforms.age.value = Math.min(1, glowAge);
      wave.material.uniforms.strength.value = strength;
      snow.material.uniforms.time.value = time;
      snow.material.uniforms.gust.value = wave.visible ? Math.sin(Math.PI * glowAge) * (1 - glowAge) * strength : 0;

      // 常驻层：静止于 reduced motion，展开为照片时按 dispersion 让位给相框。
      haze.material.uniforms.time.value = time;
      haze.material.uniforms.strength.value = 1 - dispersion * .55;
      halo.material.uniforms.time.value = time;
      halo.material.uniforms.strength.value = (1 - dispersion) ** 1.4;
      motes.material.uniforms.time.value = time;
      motes.material.uniforms.strength.value = 1 - dispersion * .35;

      // 触发层：reduced motion 下全部关闭，避免 time=0 导致脉冲永久停留。
      const showPulses = !reduced;
      const burstAge = time - burstAt;
      const sweepAge = time - sweepAt;
      const collapseAge = time - collapseAt;
      burst.visible = showPulses && burstAge >= 0 && burstAge < burstLife;
      sweep.visible = showPulses && sweepAge >= 0 && sweepAge < sweepLife;
      collapse.visible = showPulses && collapseAge >= 0 && collapseAge < collapseLife;
      burst.material.uniforms.age.value = burstAge;
      sweep.material.uniforms.age.value = sweepAge;
      collapse.material.uniforms.age.value = collapseAge;
    },

    pointerPulse(position) {
      if (reduced || !position) return;
      burstAt = clock;
      burst.material.uniforms.origin.value.copy(position);
    },

    sweep() {
      // setPhotos 会被 restore / refresh / 翻页多次调用，做最短间隔节流。
      if (reduced || clock - lastSweep < .5) return;
      lastSweep = clock;
      sweepAt = clock;
    },

    collapse() {
      if (reduced) return;
      collapseAt = clock;
    },
  };
}
