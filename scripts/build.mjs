import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

const model = 'assets/hand_landmarker.task';
const modelUrl = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

async function prepareModel() {
  let bytes;
  try {
    bytes = await readFile(model);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const response = await fetch(modelUrl, { signal: AbortSignal.timeout(60000) });
    if (!response.ok) throw new Error(`手势模型下载失败（HTTP ${response.status}）`);
    bytes = Buffer.from(await response.arrayBuffer());
  }
  const hash = createHash('sha256').update(bytes).digest('hex');
  if (hash !== 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1') {
    throw new Error('手势模型校验失败');
  }
  await mkdir('assets', { recursive: true });
  await writeFile(model, bytes);
  await writeFile('dist/hand_landmarker.task', bytes);
}

await mkdir('dist', { recursive: true });
await Promise.all([
  prepareModel(),
  cp('node_modules/@mediapipe/tasks-vision/wasm', 'dist/wasm', { recursive: true }),
  cp('src/index.html', 'dist/index.html'),
  cp('src/styles.css', 'dist/styles.css'),
  build({
    entryPoints: ['src/app.js'],
    outfile: 'dist/app.js',
    bundle: true,
    format: 'esm',
    minify: true,
    target: 'chrome131',
  }),
]);
