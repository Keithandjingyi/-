const path = require('node:path');
const { readdir, realpath } = require('node:fs/promises');

const mimeTypes = new Map([
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
]);
const sortNames = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' });

async function scanPhotos(folder, includeSubfolders) {
  const root = await realpath(folder);
  const pending = [root];
  const photos = [];
  let skipped = 0;

  while (pending.length) {
    const directory = pending.pop();
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch (error) {
      if (directory === root) throw error;
      skipped += 1;
      continue;
    }
    for (const entry of entries) {
      const file = path.join(directory, entry.name);
      if (includeSubfolders && entry.isDirectory()) pending.push(file);
      const mime = mimeTypes.get(path.extname(entry.name).toLowerCase());
      if (mime && entry.isFile()) {
        photos.push({ file, mime, name: entry.name, relativeName: path.relative(root, file) });
      }
    }
  }
  photos.sort((a, b) => sortNames.compare(a.relativeName, b.relativeName));
  return { root, photos, skipped };
}

function isInside(root, file) {
  const relative = path.relative(root, file);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

module.exports = { scanPhotos, isInside };
