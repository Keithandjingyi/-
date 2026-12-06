import * as THREE from 'three';
import { seededRandom } from './backdrop.js';

export function createChristmasGifts(world) {
  const random = seededRandom(70);
  const count = 20;
  const box = new THREE.BoxGeometry(1, 1, 1);
  const ribbonLoop = new THREE.TorusGeometry(.5, .12, 6, 12);
  const parcelMaterial = new THREE.MeshPhongMaterial({ shininess: 32, specular: '#f7d5a4' });
  const ribbonMaterial = new THREE.MeshPhongMaterial({ shininess: 95, specular: '#fff4d3' });
  const packages = new THREE.InstancedMesh(box, parcelMaterial, count);
  const ribbons = new THREE.InstancedMesh(box, ribbonMaterial, count * 3);
  const bows = new THREE.InstancedMesh(ribbonLoop, ribbonMaterial, count * 2);
  const colors = [
    ['#d2334d', '#ffe3a0'],
    ['#17784f', '#ffcd73'],
    ['#3890bc', '#ecf7ff'],
    ['#c94b55', '#fff1d7'],
    ['#c6863d', '#ffe9b2'],
  ];
  const parcels = [];
  const local = new THREE.Object3D();
  const pose = new THREE.Object3D();
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  for (const mesh of [packages, ribbons, bows]) {
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }

  function shape(x, y, z, w, h, d, tilt = 0) {
    local.position.set(x, y, z);
    local.scale.set(w, h, d);
    local.rotation.set(0, 0, tilt);
    local.updateMatrix();
    return local.matrix.clone();
  }

  for (let i = 0; i < count; i++) {
    const w = .34 + random() * .26;
    const h = .26 + random() * .24;
    const d = .30 + random() * .22;
    const angle = i / count * Math.PI * 2;
    const [paper, ribbon] = colors[i % colors.length];
    const ribbonHeight = h * .5;
    parcels.push({
      angle,
      groundRadius: 1.29 + random() * 1.27,
      radius: .55 + .40 * random(),
      yaw: random() * Math.PI,
      phase: random() * Math.PI * 2,
      size: .76 + random() * .30,
      paper: shape(0, 0, 0, w, h, d),
      ribbon: [
        shape(0, 0, 0, w * .17, h + .019, d + .015),
        shape(0, 0, 0, w + .015, h + .022, d * .18),
        shape(0, ribbonHeight + .033, 0, w * .16, .071, d * .19),
      ],
      bow: [
        shape(-w * .18, ribbonHeight + .072, 0, w * .36, .132, .15, -.39),
        shape(w * .18, ribbonHeight + .072, 0, w * .36, .132, .15, .39),
      ],
      lift: h * .5,
    });
    packages.setColorAt(i, color.set(paper));
    color.set(ribbon);
    for (let slot = 0; slot < 3; slot++) ribbons.setColorAt(i * 3 + slot, color);
    for (let slot = 0; slot < 2; slot++) bows.setColorAt(i * 2 + slot, color);
  }
  world.add(packages, ribbons, bows);

  return function updateGifts(time, dispersion, flare, halfWidth, halfHeight) {
    const airborne = THREE.MathUtils.smoothstep(dispersion, .04, .92);
    for (const [i, gift] of parcels.entries()) {
      const { angle, phase, groundRadius, radius } = gift;
      const turn = angle + time * .15 + (1 - airborne) * .60;
      const bob = Math.sin(time * 1.23 + phase) * .20;
      const destinationX = Math.cos(turn) * halfWidth * radius * .94;
      const destinationY = Math.sin(turn) * halfHeight * radius * .86 + bob;
      pose.position.set(
        THREE.MathUtils.lerp(Math.cos(angle) * groundRadius, destinationX, airborne),
        THREE.MathUtils.lerp(-2.67 + gift.lift, destinationY, airborne) + flare * (.46 + .40 * radius),
        THREE.MathUtils.lerp(Math.sin(angle) * groundRadius, -1.62 + Math.sin(turn + phase) * .46, airborne),
      );
      pose.rotation.set(
        Math.sin(time * .52 + phase) * airborne * .63,
        gift.yaw + (time * .72 + Math.sin(phase) * flare) * airborne,
        Math.cos(time * .62 + phase) * airborne * .49,
      );
      pose.scale.setScalar(THREE.MathUtils.lerp(1, gift.size, airborne) + flare * .19);
      pose.updateMatrix();
      packages.setMatrixAt(i, matrix.multiplyMatrices(pose.matrix, gift.paper));
      gift.ribbon.forEach((part, slot) => ribbons.setMatrixAt(i * 3 + slot, matrix.multiplyMatrices(pose.matrix, part)));
      gift.bow.forEach((part, slot) => bows.setMatrixAt(i * 2 + slot, matrix.multiplyMatrices(pose.matrix, part)));
    }
    packages.instanceMatrix.needsUpdate = ribbons.instanceMatrix.needsUpdate = bows.instanceMatrix.needsUpdate = true;
  };
}
