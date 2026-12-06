import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

if (process.platform !== 'win32' || process.arch !== 'x64') {
  throw new Error('此打包命令需要 Windows x64。');
}

const require = createRequire(import.meta.url);
const executable = require('electron');
const runtime = path.dirname(executable);
const output = '冬日相册-win-x64';
const app = path.join(output, 'resources', 'app');
const { name, productName, version, main, type } = JSON.parse(await readFile('package.json', 'utf8'));

await mkdir(app, { recursive: true });
await Promise.all([
  cp(runtime, output, {
    recursive: true,
    filter: (source) => source !== executable && path.basename(source) !== 'default_app.asar',
  }),
  cp(executable, path.join(output, '冬日相册.exe')),
  cp('desktop', path.join(app, 'desktop'), { recursive: true }),
  cp('dist', path.join(app, 'dist'), { recursive: true }),
  writeFile(path.join(app, 'package.json'), JSON.stringify({ name, productName, version, main, type }, null, 2)),
]);

console.log(path.resolve(output, '冬日相册.exe'));
