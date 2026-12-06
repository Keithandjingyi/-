import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { GestureTracker } from './gestures.js';

function explainCameraError(error, phase) {
  if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
    return '摄像头权限被拒绝，请检查 Windows 隐私设置。';
  }
  if (error.name === 'NotFoundError') return '未检测到摄像头，请检查设备连接。';
  if (error.name === 'NotReadableError') return '摄像头暂时不可用，可能正被其他程序使用。';
  return phase === 'camera' ? '摄像头启动失败。' : '手势识别启动失败，可以继续用鼠标浏览。';
}

export function createCamera(video, onStatus, onGesture, canSwipe) {
  const tracker = new GestureTracker();
  let active;
  let detectorPromise;

  function prepareDetector() {
    detectorPromise ??= FilesetResolver.forVisionTasks('album://local/wasm')
      .then((files) => HandLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: 'album://local/hand_landmarker.task', delegate: 'CPU' },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: .5,
        minHandPresenceConfidence: .52,
        minTrackingConfidence: .52,
      }))
      .catch((error) => {
        detectorPromise = undefined;
        throw error;
      });
    return detectorPromise;
  }

  function stop() {
    const previous = active;
    active = undefined;
    if (previous?.animation) cancelAnimationFrame(previous.animation);
    if (previous?.stream) {
      video.pause();
      video.srcObject = null;
      previous.stream.getTracks().forEach((track) => track.stop());
    }
    tracker.reset();
    onGesture({ point: null, pinch: 'end', pinching: false, shape: null });
  }

  function turnOff() {
    stop();
    onStatus('idle');
  }

  async function start() {
    if (active) return;
    const attempt = {};
    active = attempt;
    let phase = 'camera';
    onStatus('starting');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Error('摄像头不可用');
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      });
      if (active !== attempt) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      attempt.stream = stream;
      for (const track of stream.getVideoTracks()) {
        track.addEventListener('ended', () => {
          if (active !== attempt) return;
          stop();
          onStatus('error', '摄像头连接已断开。');
        }, { once: true });
      }
      video.srcObject = stream;
      await video.play();
      if (active !== attempt) return;
      phase = 'model';
      const detector = await prepareDetector();
      if (active !== attempt) return;
      onStatus('live');
      let lastInference = -Infinity;
      let lastVideoTime = -1;
      function readFrame(now) {
        if (active !== attempt) return;
        if (video.readyState >= 2 && video.currentTime !== lastVideoTime && now - lastInference >= 38) {
          lastInference = now;
          lastVideoTime = video.currentTime;
          try {
            const result = detector.detectForVideo(video, now);
            const gesture = tracker.update(result.landmarks[0], video.videoWidth / video.videoHeight || 1, now, canSwipe());
            if (gesture) onGesture(gesture);
          } catch (error) {
            console.error(error);
            stop();
            onStatus('error', '手势识别已停止，可以重新开启摄像头。');
            return;
          }
        }
        attempt.animation = requestAnimationFrame(readFrame);
      }
      attempt.animation = requestAnimationFrame(readFrame);
    } catch (error) {
      if (active !== attempt) return;
      console.error(error);
      stop();
      onStatus('error', explainCameraError(error, phase));
    }
  }

  return { start, turnOff, stop, isActive: () => Boolean(active) };
}
