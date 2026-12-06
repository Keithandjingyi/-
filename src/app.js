import { createCamera } from './camera.js';
import { createFallback, createScene } from './scene.js';
import './music.js';

const $ = (id) => document.getElementById(id);
const desktop = window.albumDesktop;
const host = $('scene');
const folderButton = $('choose-folder');
const refreshButton = $('refresh-folder');
const subfolders = $('subfolders');
const treeButton = $('tree-mode');
const photosButton = $('photo-mode');
const cursor = $('air-pointer');
const dialog = $('photo-dialog');
const image = $('preview-image');
const card = dialog.querySelector('.photo-card');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const pageSize = 100;

let scene;
try {
  scene = createScene(host);
} catch (error) {
  console.warn('3D 场景不可用，启用简化相册。', error);
  scene = createFallback(host);
}

let library = { photos: [], folder: '', folderName: '', includeSubfolders: false, message: '' };
let currentPhotos = [];
let mode = 'tree';
let page = 0;
let busy = false;
let pointed = -1;
let mouseMovedAt = -Infinity;
let mousePosition = null;
let airTarget = -1;
let recentAirHit = null;
let pinchTarget = null;
let preview;
let previewAnimation;
let handPresent = false;

function highlight(index) {
  if (pointed === index) return;
  pointed = index;
  const photo = currentPhotos[index];
  host.classList.toggle('interactive', Boolean(photo));
  host.setAttribute('aria-label', photo
    ? `当前相框，${photo.name}，回车查看`
    : '照片相框，使用方向键选择，回车查看');
  scene.setPointed(index);
}

function resetPointing() {
  airTarget = -1;
  recentAirHit = null;
  pinchTarget = null;
  highlight(-1);
}

function pageCount() {
  return Math.max(1, Math.ceil(library.photos.length / pageSize));
}

function updateControls() {
  treeButton.setAttribute('aria-pressed', mode === 'tree');
  photosButton.setAttribute('aria-pressed', mode === 'photos');
  photosButton.disabled = !library.photos.length;
  $('pagination').hidden = mode !== 'photos' || pageCount() === 1;
  $('previous-page').disabled = page === 0;
  $('next-page').disabled = page >= pageCount() - 1;
  const pageLabel = `${page + 1} / ${pageCount()}`;
  if ($('page-count').textContent !== pageLabel) $('page-count').textContent = pageLabel;
}

function setMode(next) {
  if (next === 'photos' && !library.photos.length) return;
  if (mode !== next) resetPointing();
  mode = next;
  scene.setMode(mode);
  updateControls();
}

function setPage(next) {
  page = Math.min(Math.max(0, next), pageCount() - 1);
  currentPhotos = library.photos.slice(page * pageSize, (page + 1) * pageSize);
  resetPointing();
  scene.setPhotos(currentPhotos);
  updateControls();
}

function canTurnPageWithHand() {
  return mode === 'photos' && !busy && !dialog.open && pageCount() > 1;
}

function turnPage(direction) {
  const next = page + direction;
  if (next < 0 || next >= pageCount()) return false;
  setPage(next);
  return true;
}

function showLibrary(settings, openPhotos) {
  library = settings;
  closePreview(undefined, true);
  $('folder-name').textContent = settings.folderName || '相册';
  $('photo-count').textContent = settings.folder ? `${settings.photos.length} 张照片` : '尚未选择照片文件夹';
  $('folder-path').textContent = settings.folder || '选择电脑上的文件夹';
  $('folder-path').title = settings.folder;
  subfolders.checked = settings.includeSubfolders;
  $('stage-message').textContent = settings.message || (!settings.folder
    ? '选择照片文件夹，把照片挂上圣诞树。'
    : settings.photos.length ? '' : '这个文件夹没有找到 JPG、PNG 或 WebP 照片。');
  setPage(openPhotos ? 0 : page);
  if (!settings.photos.length) setMode('tree');
  else if (openPhotos) setMode('photos');
}

function setBusy(value) {
  busy = value;
  folderButton.disabled = value;
  refreshButton.disabled = value || !library.folder;
  subfolders.disabled = value || !library.folder;
}

async function loadLibrary(load, openPhotos = false) {
  if (busy) return;
  setBusy(true);
  try {
    const data = await load();
    if (data) showLibrary(data, openPhotos);
  } catch (error) {
    console.error(error);
    subfolders.checked = library.includeSubfolders;
    $('stage-message').textContent = '读取照片时发生错误，请重新选择文件夹。';
  } finally {
    setBusy(false);
  }
}

function frameTransform(bounds) {
  if (!bounds) return 'scale(.86)';
  const rect = card.getBoundingClientRect();
  const x = bounds.x - (rect.x + rect.width / 2);
  const y = bounds.y - (rect.y + rect.height / 2);
  const scale = Math.min(.78, Math.max(.15, bounds.width / rect.width));
  return `translate(${x}px, ${y}px) scale(${scale})`;
}

function openPreview(index, source) {
  const photo = currentPhotos[index];
  if (dialog.open || !photo) return;
  highlight(index);
  preview = { index, source };
  $('photo-title').textContent = photo.name;
  $('photo-title').title = photo.relativeName;
  $('preview-error').hidden = true;
  image.alt = photo.name;
  image.src = photo.url;
  dialog.showModal();
  cursor.hidden = true;
  if (!reduceMotion.matches) {
    previewAnimation = card.animate([
      { transform: frameTransform(scene.positionOf(index)), opacity: .45 },
      { transform: 'none', opacity: 1 },
    ], { duration: 260, easing: 'cubic-bezier(.2,.72,.25,1)' });
  }
}

function clearPreview() {
  previewAnimation?.cancel();
  previewAnimation = undefined;
  preview = undefined;
  image.removeAttribute('src');
  resetPointing();
}

function closePreview(source, immediately = false) {
  if (!dialog.open || (source && source !== preview?.source)) return;
  if (!immediately && preview?.closing) return;
  const index = preview?.index;
  previewAnimation?.cancel();
  if (immediately || reduceMotion.matches || !preview) {
    dialog.close();
    clearPreview();
    return;
  }
  preview.closing = true;
  previewAnimation = card.animate([
    { transform: 'none', opacity: 1 },
    { transform: frameTransform(scene.positionOf(index)), opacity: 0 },
  ], { duration: 210, easing: 'ease-in', fill: 'forwards' });
  const closing = previewAnimation;
  void closing.finished.then(() => {
    if (previewAnimation !== closing) return;
    dialog.close();
    clearPreview();
  }).catch(() => {});
}

function showCameraStatus(state, message = '') {
  const running = state === 'live';
  const starting = state === 'starting';
  const cameraActive = running || starting;
  $('camera-toggle').setAttribute('aria-pressed', cameraActive);
  $('camera-toggle-label').textContent = cameraActive ? '关闭摄像头' : '开启摄像头';
  $('camera-state').dataset.state = state;
  $('camera-state-label').textContent = { idle: '待开启', starting: '正在启动', live: '运行中', error: '不可用' }[state];
  $('camera-preview').hidden = !running;
  $('camera-message').textContent = message || (starting ? '正在初始化摄像头和手势识别…'
    : running ? '把一只手放在镜头前。' : '开启摄像头后，把一只手放在镜头前。');
  handPresent = false;
  if (!running) cursor.hidden = true;
}

function handleGesture({ point, pinch, pinching, pinchPending, shape, swipe }) {
  if (pinch === 'end') closePreview('gesture');
  if (!point) {
    cursor.hidden = true;
    if (handPresent) {
      handPresent = false;
      if (performance.now() - mouseMovedAt > 450) resetPointing();
      if ($('camera-state').dataset.state === 'live') $('camera-message').textContent = '把一只手放在镜头前。';
    }
    return;
  }
  if (!handPresent) {
    handPresent = true;
    $('camera-message').textContent = '已识别到手。';
  }
  if (shape === 'fist') {
    closePreview();
    setMode('tree');
  } else if (shape === 'palm' && !dialog.open) {
    setMode('photos');
  }
  if (dialog.open) return;
  if (swipe && canTurnPageWithHand() && turnPage(swipe === 'left' ? 1 : -1)) {
    cursor.hidden = true;
    return;
  }

  const bounds = host.getBoundingClientRect();
  const x = bounds.left + bounds.width * (.06 + point.x * .88);
  const y = bounds.top + bounds.height * (.11 + point.y * .78);
  const now = performance.now();
  const hit = scene.hitAt(x, y, true, airTarget);
  if (pinchPending) {
    const recent = recentAirHit && now - recentAirHit.at < 235
      && Math.hypot(x - recentAirHit.x, y - recentAirHit.y) < 34 ? recentAirHit.index : -1;
    pinchTarget ??= airTarget >= 0 ? airTarget : hit >= 0 ? hit : recent;
    if (pinchTarget >= 0) highlight(pinchTarget);
    return;
  }
  if (pinch === 'start') {
    openPreview(pinchTarget ?? hit, 'gesture');
    pinchTarget = null;
    return;
  }
  pinchTarget = null;
  if (!pinching) {
    airTarget = hit;
    if (hit >= 0) recentAirHit = { index: hit, x, y, at: now };
  }
  if (now - mouseMovedAt < 450) {
    cursor.hidden = true;
    return;
  }
  mousePosition = null;
  if (!pinching) highlight(hit);
  cursor.style.transform = `translate(${x}px, ${y}px)`;
  cursor.dataset.hit = String(hit >= 0);
  cursor.hidden = mode !== 'photos';
}

const camera = createCamera($('camera-video'), showCameraStatus, handleGesture, canTurnPageWithHand);
$('camera-toggle').addEventListener('click', () => {
  if (camera.isActive()) camera.turnOff();
  else void camera.start();
});
window.addEventListener('pagehide', camera.stop);

folderButton.addEventListener('click', () => void loadLibrary(desktop.chooseFolder, true));
refreshButton.addEventListener('click', () => void loadLibrary(() => desktop.refresh(subfolders.checked)));
subfolders.addEventListener('change', () => void loadLibrary(() => desktop.refresh(subfolders.checked)));
treeButton.addEventListener('click', () => setMode('tree'));
photosButton.addEventListener('click', () => setMode('photos'));
$('previous-page').addEventListener('click', () => turnPage(-1));
$('next-page').addEventListener('click', () => turnPage(1));
$('close-photo').addEventListener('click', () => closePreview());

dialog.addEventListener('click', (event) => {
  if (event.target === dialog) closePreview();
});
dialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  closePreview();
});
image.addEventListener('error', () => {
  if (dialog.open) {
    image.removeAttribute('src');
    $('preview-error').hidden = false;
  }
});

host.addEventListener('pointermove', (event) => {
  mouseMovedAt = performance.now();
  mousePosition = { x: event.clientX, y: event.clientY };
  cursor.hidden = true;
  highlight(scene.hitAt(event.clientX, event.clientY));
});
host.addEventListener('pointerleave', () => {
  mousePosition = null;
  if (!dialog.open) highlight(-1);
});
host.addEventListener('click', (event) => {
  const button = event.target.closest('[data-frame]');
  const index = button ? Number(button.dataset.frame) : scene.hitAt(event.clientX, event.clientY);
  openPreview(index, 'mouse');
});
host.addEventListener('keydown', (event) => {
  if (event.target !== host || mode !== 'photos' || !currentPhotos.length) return;
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    openPreview(Math.max(0, pointed), 'keyboard');
    return;
  }
  const direction = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
  if (!direction) return;
  event.preventDefault();
  mousePosition = null;
  mouseMovedAt = performance.now();
  const length = currentPhotos.length;
  highlight(pointed < 0 ? 0 : (pointed + direction + length) % length);
});

// A moving frame can enter the pointer even when the mouse is stationary.
window.setInterval(() => {
  if (!mousePosition || mode !== 'photos' || dialog.open) return;
  highlight(scene.hitAt(mousePosition.x, mousePosition.y));
}, 55);

void loadLibrary(desktop.restore);
