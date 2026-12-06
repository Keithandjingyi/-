import * as THREE from 'three';
import { seededRandom } from './backdrop.js';

export const frameWidth = 1.48;
export const frameHeight = 1.11;

export const frameStyles = [
  { name: 'gold', edge: '#d5a04c', light: '#ffebac', shadow: '#684021', mat: '#431c22', margin: 14 },
  { name: 'silver', edge: '#93b1c7', light: '#eaf7ff', shadow: '#344961', mat: '#1c314a', margin: 11 },
  { name: 'wood', edge: '#9c653d', light: '#d39c60', shadow: '#4e2822', mat: '#e9c7a0', margin: 15, aspect: .86 },
  { name: 'red', edge: '#9e3045', light: '#f78489', shadow: '#4c192b', mat: '#ffdf9c', margin: 12, aspect: 1 },
  { name: 'green', edge: '#236650', light: '#8ed1a2', shadow: '#10352d', mat: '#e0c788', margin: 13 },
  { name: 'instant', edge: '#f0e3cf', light: '#fff9ed', shadow: '#a29580', mat: '#f2e5cf', margin: 10, aspect: .93 },
];

export function makeFrameGeometry() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -.5, -.5, .017, .5, -.5, .017, .5, .5, .017, -.5, .5, .017,
    .5, -.5, -.017, -.5, -.5, -.017, -.5, .5, -.017, .5, .5, -.017,
  ], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([
    0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1,
  ], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  return geometry;
}

export function frameMotion(index) {
  const random = seededRandom(Math.imul(index + 1, 19733) ^ 92471);
  return {
    phase: random() * Math.PI * 2,
    spin: (.64 + random() * .66) * (random() < .5 ? -1 : 1),
    speed: .54 + random() * .52,
    x: (random() - .5) * .61,
    y: (random() - .5) * .66,
    depth: random() * 1.4 - .5,
    size: .79 + random() * .25,
    style: frameStyles[index % frameStyles.length],
  };
}

export function paintFrame(style, image) {
  const height = 180;
  const width = Math.round(height * (style.aspect ?? frameWidth / frameHeight));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const bevel = ctx.createLinearGradient(0, 0, width, height);
  bevel.addColorStop(0, style.light);
  bevel.addColorStop(.26, style.edge);
  bevel.addColorStop(.63, style.shadow);
  bevel.addColorStop(1, style.edge);
  ctx.fillStyle = bevel;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = style.light;
  ctx.lineWidth = 2;
  ctx.strokeRect(3, 3, width - 6, height - 6);
  if (style.name === 'wood') {
    ctx.strokeStyle = '#5b301b4d';
    ctx.lineWidth = 1;
    for (let y = 6; y < height; y += 3) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(width * .25, y + 3, width * .76, y - 3, width, y);
      ctx.stroke();
    }
  }

  const inset = style.margin;
  const photoWidth = width - 2 * inset;
  const photoHeight = height - 2 * inset - (style.name === 'instant' ? 20 : 0);
  ctx.fillStyle = style.mat;
  ctx.fillRect(inset - 5, inset - 5, photoWidth + 10, height - 2 * inset + 10);
  ctx.fillStyle = '#1c2437';
  ctx.fillRect(inset, inset, photoWidth, photoHeight);
  if (image) {
    const scale = Math.max(photoWidth / image.width, photoHeight / image.height);
    const sourceWidth = photoWidth / scale;
    const sourceHeight = photoHeight / scale;
    ctx.drawImage(image, (image.width - sourceWidth) / 2, (image.height - sourceHeight) / 2,
      sourceWidth, sourceHeight, inset, inset, photoWidth, photoHeight);
  }

  if (style.name === 'gold' || style.name === 'red' || style.name === 'green') {
    for (const [x, y] of [[6, 6], [width - 6, 6], [6, height - 6], [width - 6, height - 6]]) {
      ctx.fillStyle = style.light;
      ctx.beginPath();
      ctx.moveTo(x, y - 4);
      ctx.lineTo(x + 4, y);
      ctx.lineTo(x, y + 4);
      ctx.lineTo(x - 4, y);
      ctx.fill();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
