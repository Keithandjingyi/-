export function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
}

function paintAurora(ctx) {
  const light = ctx.createLinearGradient(0, 0, 1, 0);
  light.addColorStop(0, '#3952c200');
  light.addColorStop(.15, '#5779ee');
  light.addColorStop(.36, '#87e0d2');
  light.addColorStop(.54, '#65c9e7');
  light.addColorStop(.73, '#8b8beb');
  light.addColorStop(.92, '#5c9eeb');
  light.addColorStop(1, '#7d85df00');
  ctx.strokeStyle = light;
  for (let i = 0; i < 54; i++) {
    const lift = i / 53;
    ctx.globalAlpha = .013 + .11 * ((1 - lift) ** 4);
    ctx.lineWidth = .0034;
    ctx.beginPath();
    ctx.moveTo(-.07, .28 - lift * .11);
    ctx.bezierCurveTo(.12, .15 - lift * .10, .22, .40 - lift * .14, .43, .32 - lift * .115);
    ctx.bezierCurveTo(.65, .23 - lift * .16, .73, .16 - lift * .09, .87, .25 - lift * .04);
    ctx.bezierCurveTo(.95, .28 - lift * .10, 1, .23 - lift * .13, 1.07, .19 - lift * .07);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function paintForest(ctx, random, width, height) {
  const aspect = height / width;
  for (const layer of [
    { count: 58, y: .81, minimum: .025, variation: .046, foliage: '#1a3450', snow: '#3d5b74' },
    { count: 39, y: .88, minimum: .032, variation: .074, foliage: '#10283d', snow: '#4b687c' },
    { count: 17, y: .96, minimum: .058, variation: .080, foliage: '#0a1c2e', snow: '#567585' },
  ]) {
    for (let i = 0; i < layer.count; i++) {
      const x = (i + random()) / layer.count;
      if (Math.abs(x - .5) < .22) continue;
      const h = layer.minimum + layer.variation * random();
      const w = h * (.16 + random() * .11) * aspect;
      const y = layer.y + random() * .025;
      ctx.fillStyle = layer.foliage;
      ctx.fillRect(x - w * .10, y - h * .18, w * .20, h * .22);
      for (let tier = 2; tier >= 0; tier--) {
        const top = y - h + tier * h * .22;
        const base = top + h * .46;
        const breadth = w * (.53 + tier * .19);
        ctx.fillStyle = layer.foliage;
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x + breadth, base);
        ctx.quadraticCurveTo(x, base - h * .045, x - breadth, base);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = layer.snow;
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x + breadth * .75, base - h * .08);
        ctx.lineTo(x + breadth * .13, base - h * .15);
        ctx.lineTo(x - breadth * .36, base - h * .18);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
}

export function paintBackdrop(canvas, width, height) {
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.scale(width, height);
  const sky = ctx.createLinearGradient(0, 0, 0, 1);
  sky.addColorStop(0, '#070d1e');
  sky.addColorStop(.54, '#132644');
  sky.addColorStop(.79, '#265275');
  sky.addColorStop(1, '#0c172a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1, 1);

  const halo = ctx.createRadialGradient(.52, .49, 0, .52, .49, .50);
  halo.addColorStop(0, '#123c5288');
  halo.addColorStop(.52, '#1e39553d');
  halo.addColorStop(1, '#10254000');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 1, 1);

  const random = seededRandom(51);
  for (let i = 0; i < 350; i++) {
    ctx.fillStyle = `rgba(202,225,255,${.13 + random() * .46})`;
    const radius = .25 + random() ** 3 * 1.2;
    ctx.beginPath();
    ctx.ellipse(random(), random() * .74, radius / width, radius / height, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  paintAurora(ctx);

  const ridges = [
    { ridge: [[-.05,.69],[.05,.65],[.13,.70],[.25,.61],[.32,.66],[.38,.63],[.50,.71],[.59,.64],[.66,.69],[.78,.59],[.87,.67],[.97,.62],[1.05,.69]], color: '#263a57', snow: '#607e9c' },
    { ridge: [[-.06,.76],[.10,.68],[.17,.73],[.23,.67],[.33,.75],[.47,.78],[.53,.74],[.60,.77],[.75,.71],[.83,.75],[.93,.65],[1.06,.74]], color: '#1c304c', snow: '#4b6686' },
    { ridge: [[-.04,.80],[.078,.73],[.14,.80],[.20,.77],[.33,.85],[.47,.84],[.59,.87],[.71,.80],[.81,.76],[.87,.80],[.98,.73],[1.07,.82]], color: '#152641', snow: '#3c5574' },
  ];
  for (const { ridge, color, snow } of ridges) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(...ridge[0]);
    ridge.slice(1).forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.lineTo(1.1, 1);
    ctx.lineTo(-.1, 1);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = snow;
    for (let i = 1; i < ridge.length - 1; i++) {
      const [x, y] = ridge[i];
      const [lx, ly] = ridge[i - 1];
      const [rx, ry] = ridge[i + 1];
      if (y >= ly || y >= ry) continue;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(lx + (x - lx) * .67, ly + (y - ly) * .67);
      ctx.lineTo(x - .005, y + .015);
      ctx.lineTo(x + (rx - x) * .37, y + (ry - y) * .37);
      ctx.closePath();
      ctx.fill();
    }
  }

  const snow = ctx.createLinearGradient(0, .82, 0, 1);
  snow.addColorStop(0, '#365d7900');
  snow.addColorStop(.31, '#315473e0');
  snow.addColorStop(.76, '#1f3f5f');
  snow.addColorStop(1, '#132b46');
  ctx.fillStyle = snow;
  ctx.fillRect(0, .81, 1, .19);
  const drift = ctx.createLinearGradient(0, .88, 0, 1);
  drift.addColorStop(0, '#83acc32b');
  drift.addColorStop(1, '#527a9e00');
  ctx.fillStyle = drift;
  ctx.beginPath();
  ctx.moveTo(0, .91);
  ctx.bezierCurveTo(.22, .89, .34, .98, .56, .93);
  ctx.bezierCurveTo(.74, .88, .88, .88, 1, .93);
  ctx.lineTo(1, 1);
  ctx.lineTo(0, 1);
  ctx.closePath();
  ctx.fill();
  paintForest(ctx, random, width, height);
}
