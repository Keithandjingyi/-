import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GestureTracker } from '../src/gestures.js';

function landmarks(joints) {
  const result = Array.from({ length: 21 }, () => ({ x: .5, y: .5 }));
  for (const [index, [x, y]] of Object.entries(joints)) {
    result[index] = { x: .5 + x * .1, y: .5 + y * .1 };
  }
  return result;
}

const curled = {
  5: [.36, -.80], 6: [.55, -1.12],
  9: [.09, -1.02], 10: [.12, -1.30], 12: [.13, -.84],
  13: [-.20, -.91], 14: [-.25, -1.13], 16: [-.16, -.78],
  17: [-.47, -.75], 18: [-.54, -.96], 20: [-.41, -.66],
};
const pinch = landmarks({ ...curled, 4: [.72, -.91], 8: [.72, -.91] });
const fist = landmarks({ ...curled, 4: [.27, -.85], 8: [.32, -.85] });
const pointing = landmarks({ ...curled, 4: [.75, -.70], 8: [.56, -1.60] });
const palm = landmarks({
  ...curled, 4: [1.04, -.76], 8: [.65, -1.70], 12: [.12, -1.99], 16: [-.34, -1.75], 20: [-.72, -1.38],
});

test('recognizes a thumb-index pinch with other fingers curled and requires stable contact', () => {
  const tracker = new GestureTracker();
  assert.equal(tracker.update(pinch, 1, 0).pinchPending, true);
  assert.equal(tracker.update(pinch, 1, 50).pinch, null);
  assert.equal(tracker.update(pinch, 1, 80).pinch, 'start');
  assert.equal(tracker.update(pinch, 1, 240).shape, null);
  assert.equal(tracker.update(pointing, 1, 250).pinch, null);
  assert.equal(tracker.update(pointing, 1, 310).pinch, 'end');
});

test('an overlap over the palm is a fist and an open hand expands the album', () => {
  const tracker = new GestureTracker();
  assert.equal(tracker.update(fist, 1, 0).pinchPending, false);
  assert.equal(tracker.update(fist, 1, 230).shape, 'fist');
  assert.equal(tracker.update(fist, 1, 350).shape, null);
  tracker.update(palm, 1, 400);
  assert.equal(tracker.update(palm, 1, 640).shape, 'palm');
});

test('tracking loss releases a pinch exactly once after a short grace period', () => {
  const tracker = new GestureTracker();
  tracker.update(pinch, 1, 0);
  tracker.update(pinch, 1, 80);
  assert.equal(tracker.update(undefined, 1, 150), null);
  assert.equal(tracker.update(undefined, 1, 280).pinch, 'end');
  assert.equal(tracker.update(undefined, 1, 350).pinch, null);
});

function moveHand(hand, screenX, screenY = .5) {
  return hand.map(({ x, y }) => ({ x: x + .5 - screenX, y: y + screenY - .5 }));
}

function swipesFrom(tracker, samples, hand = palm, enabled = true) {
  return samples.flatMap(([time, x, y]) => {
    const result = tracker.update(moveHand(hand, x, y), 4 / 3, time, enabled);
    return result.swipe ? [result.swipe] : [];
  });
}

test('swipes follow the mirrored camera, trigger once per sweep, and rearm after a pause', () => {
  const tracker = new GestureTracker();
  assert.deepEqual(swipesFrom(tracker, [
    [0, .80], [55, .74], [115, .67], [170, .55], [225, .43], [280, .33], [335, .25],
    [390, .26], [445, .25], [500, .26], [555, .25], [610, .25],
  ]), ['left']);
  assert.deepEqual(swipesFrom(tracker, [
    [665, .32], [720, .39], [775, .47], [830, .53], [885, .61],
  ]), ['right']);
});

test('swipes require an open palm and a continuous horizontal movement', () => {
  const tracker = new GestureTracker();
  const horizontal = [[0, .25], [55, .32], [110, .42], [165, .53]];
  assert.deepEqual(swipesFrom(tracker, horizontal, pointing), []);
  tracker.reset();
  assert.deepEqual(swipesFrom(tracker, horizontal, pinch), []);
  tracker.reset();
  assert.deepEqual(swipesFrom(tracker, horizontal, palm, false), []);
  tracker.reset();
  assert.deepEqual(swipesFrom(tracker, [
    [0, .25, .32], [55, .32, .40], [110, .42, .51], [165, .53, .64],
  ]), []);
  tracker.reset();
  assert.deepEqual(swipesFrom(tracker, Array.from({ length: 10 }, (_, i) => [i * 80, .25 + i * .015])), []);
  tracker.reset();
  assert.deepEqual(swipesFrom(tracker, [[0, .25], [55, .25], [110, .64], [165, .64]]), []);
});

test('a relaxed palm can swipe with a short horizontal movement and one missing frame', () => {
  const tracker = new GestureTracker();
  const relaxed = landmarks({
    ...curled, 4: [.8, -.76], 8: [.65, -1.70], 12: [.12, -1.99], 16: [-.34, -1.75],
  });
  assert.deepEqual(swipesFrom(tracker, [[0, .42], [42, .45]], relaxed), []);
  tracker.update(undefined, 4 / 3, 84);
  assert.deepEqual(swipesFrom(tracker, [[126, .485], [177, .515], [225, .528]], relaxed), ['right']);
});

test('an observed pointing finger breaks an open-palm swipe in progress', () => {
  const tracker = new GestureTracker();
  assert.deepEqual(swipesFrom(tracker, [[0, .25], [50, .29]]), []);
  assert.deepEqual(swipesFrom(tracker, [[100, .40]], pointing), []);
  assert.deepEqual(swipesFrom(tracker, [[150, .42], [205, .42]]), []);
});

test('closing a preview or losing the palm clears in-progress movement', () => {
  const tracker = new GestureTracker();
  assert.deepEqual(swipesFrom(tracker, [[0, .25], [55, .32]]), []);
  assert.deepEqual(swipesFrom(tracker, [[110, .43]], palm, false), []);
  assert.deepEqual(swipesFrom(tracker, [[165, .53], [220, .54], [275, .54]]), []);
  tracker.reset();
  assert.deepEqual(swipesFrom(tracker, [[0, .25], [55, .32]]), []);
  tracker.update(undefined, 4 / 3, 110);
  tracker.update(undefined, 4 / 3, 195);
  assert.deepEqual(swipesFrom(tracker, [[230, .53], [285, .54], [340, .54]]), []);
});
