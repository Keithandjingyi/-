const picker = document.getElementById('music-file');
const loadButton = document.getElementById('load-music');
const toggleButton = document.getElementById('toggle-music');
const name = document.getElementById('music-name');
const status = document.getElementById('music-status');
const player = document.getElementById('music-player');

let current;
let pending;

function release(track) {
  if (!track) return;
  track.events.abort();
  track.audio.pause();
  track.audio.removeAttribute('src');
  track.audio.load();
  track.audio.remove();
  URL.revokeObjectURL(track.url);
}

function updateButton() {
  toggleButton.disabled = !current || Boolean(current.audio.error);
  toggleButton.textContent = current && !current.audio.paused ? '暂停' : '播放';
}

async function play(track) {
  try {
    await track.audio.play();
  } catch (error) {
    if (track !== current || error.name === 'AbortError') return;
    status.textContent = error.name === 'NotAllowedError' ? '点击「播放」开始背景音乐。' : '无法播放这首音乐。';
  }
  if (track === current) updateButton();
}

function loadMusic(file) {
  release(pending);
  const audio = document.createElement('audio');
  const track = {
    audio,
    url: URL.createObjectURL(file),
    events: new AbortController(),
  };
  pending = track;
  const { signal } = track.events;
  audio.loop = true;
  audio.volume = .5;
  audio.preload = 'auto';
  status.textContent = '正在加载…';

  audio.addEventListener('canplay', () => {
    pending = undefined;
    release(current);
    current = track;
    player.append(audio);
    name.textContent = file.name;
    name.title = file.name;
    status.textContent = '';
    updateButton();
    void play(track);
  }, { once: true, signal });
  audio.addEventListener('error', () => {
    if (track === pending) {
      pending = undefined;
      release(track);
      status.textContent = '无法读取这首音乐，请选择有效的音频文件。';
    } else if (track === current) {
      status.textContent = '音乐播放中断，请重新加载。';
      updateButton();
    }
  }, { signal });
  audio.addEventListener('play', updateButton, { signal });
  audio.addEventListener('pause', updateButton, { signal });
  audio.src = track.url;
}

loadButton.addEventListener('click', () => picker.click());
picker.addEventListener('change', () => {
  const [file] = picker.files;
  picker.value = '';
  if (file) loadMusic(file);
});
toggleButton.addEventListener('click', () => {
  if (!current) return;
  if (current.audio.paused) {
    if (!pending) status.textContent = '';
    void play(current);
  } else {
    current.audio.pause();
  }
});
window.addEventListener('pagehide', () => {
  release(pending);
  release(current);
});
