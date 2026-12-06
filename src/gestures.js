const fingerJoints = [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]];

function distance(a, b, aspect) {
  return Math.hypot((a.x - b.x) * aspect, a.y - b.y);
}

function handPose(points, aspect) {
  const separation = (a, b) => distance(points[a], points[b], aspect);
  const handSize = Math.max(separation(5, 17), separation(0, 9) * .8, .005);
  const straight = fingerJoints.map(([base, joint, tip]) =>
    separation(0, tip) > separation(0, joint) * 1.11
      && separation(base, tip) > separation(base, joint) * 1.28);
  const extended = straight.filter(Boolean).length;
  const pinchGap = separation(4, 8) / handSize;
  const palmAcrossX = (points[5].x - points[17].x) * aspect;
  const palmAcrossY = points[5].y - points[17].y;
  const tipFromKnuckleX = (points[8].x - points[5].x) * aspect;
  const tipFromKnuckleY = points[8].y - points[5].y;
  const tipBeyondPalm = (tipFromKnuckleX * palmAcrossX + tipFromKnuckleY * palmAcrossY) / Math.max(.005, separation(5, 17));
  const contactOutsidePalm = pinchGap < .27 && tipBeyondPalm > handSize * .12;
  const fist = extended === 0 && !contactOutsidePalm
    && fingerJoints.every(([base, , tip]) => separation(base, tip) < handSize * .79);
  const palm = extended === 4 && pinchGap > .57;
  return { handSize, pinchGap, swipePalm: extended >= 3, shape: fist ? 'fist' : palm ? 'palm' : 'neutral' };
}

function clamp(value) {
  return Math.min(1, Math.max(0, value));
}

function palmCenter(points) {
  let x = 0;
  let y = 0;
  for (const joint of [0, 5, 9, 13, 17]) {
    x += points[joint].x;
    y += points[joint].y;
  }
  return { x: 1 - x / 5, y: y / 5 };
}

export class GestureTracker {
  constructor() {
    this.reset();
  }

  reset() {
    this.lastPoint = null;
    this.lastSeen = -Infinity;
    this.pinching = false;
    this.pinchSince = null;
    this.shape = 'neutral';
    this.candidate = 'neutral';
    this.candidateSince = 0;
    this.palmTrail = [];
    this.swipeLocked = false;
    this.swipeCooldownEnd = -Infinity;
  }

  trackSwipe(center, palmWidth, now, interrupted = false) {
    const trail = this.palmTrail;
    if (interrupted || now - (trail.at(-1)?.at ?? -Infinity) > (center ? 185 : 135)) trail.length = 0;
    if (!center) {
      if (!trail.length && now >= this.swipeCooldownEnd) this.swipeLocked = false;
      return null;
    }

    trail.push({ ...center, palmWidth, at: now });
    while (now - trail[0].at > 530) trail.shift();

    if (this.swipeLocked) {
      if (now < this.swipeCooldownEnd) return null;
      const rest = trail.filter((point) => now - point.at <= 185);
      if (rest.length >= 3 && now - rest[0].at >= 105 && rest.every((point) =>
        Math.abs(point.x - center.x) < .03 && Math.abs(point.y - center.y) < .05)) {
        this.swipeLocked = false;
        this.palmTrail = rest;
      }
      return null;
    }

    for (let i = 0; i < trail.length - 2; i++) {
      const start = trail[i];
      const duration = now - start.at;
      if (duration < 70) break;
      const dx = center.x - start.x;
      const traveled = Math.abs(dx);
      const minimum = Math.max(.080, Math.min(.155, Math.max(start.palmWidth, palmWidth) * .70));
      if (traveled < minimum || traveled / duration < .00027
          || Math.abs(center.y - start.y) > traveled * .72) continue;
      // Check movement along the whole path so a jump, bounce, or vertical swing cannot count.
      let middle = false;
      let horizontalPath = 0;
      let verticalPath = 0;
      for (let sampleIndex = i + 1; sampleIndex < trail.length; sampleIndex++) {
        const sample = trail[sampleIndex];
        const previous = trail[sampleIndex - 1];
        const progress = (sample.x - start.x) / dx;
        middle ||= progress >= .12 && progress <= .88;
        horizontalPath += Math.abs(sample.x - previous.x);
        verticalPath += Math.abs(sample.y - previous.y);
      }
      if (!middle || traveled < horizontalPath * .77 || verticalPath > traveled * .92 + .016) continue;
      this.swipeLocked = true;
      this.swipeCooldownEnd = now + 285;
      trail.length = 0;
      return dx < 0 ? 'left' : 'right';
    }
    return null;
  }

  update(points, aspect, now, swipeEnabled = true) {
    if (!points) {
      this.trackSwipe(null, 0, now, !swipeEnabled);
      if (now - this.lastSeen < 190) return null;
      const pinch = this.pinching ? 'end' : null;
      this.reset();
      return { point: null, pinch, pinching: false, pinchPending: false, shape: null, swipe: null };
    }
    this.lastSeen = now;
    const index = points[8];
    const x = clamp((1 - index.x - .12) / .76);
    const y = clamp((index.y - .13) / .73);
    const last = this.lastPoint;
    const alpha = last ? Math.min(.70, .32 + Math.hypot(x - last.x, y - last.y) * 1.8) : 1;
    const point = last ? { x: last.x + (x - last.x) * alpha, y: last.y + (y - last.y) * alpha } : { x, y };
    this.lastPoint = point;

    const pose = handPose(points, aspect);
    const wantsPinch = pose.shape !== 'fist' && pose.pinchGap < (this.pinching ? .48 : .33);
    let pinch = null;
    if (wantsPinch === this.pinching) {
      this.pinchSince = null;
    } else {
      this.pinchSince ??= now;
      const hold = this.pinching ? 50 : 70;
      if (now - this.pinchSince >= hold) {
        this.pinching = wantsPinch;
        pinch = wantsPinch ? 'start' : 'end';
        this.pinchSince = null;
      }
    }

    const candidate = this.pinching || wantsPinch ? 'neutral' : pose.shape;
    if (candidate !== this.candidate) {
      this.candidate = candidate;
      this.candidateSince = now;
    }
    let shape = null;
    if (candidate !== this.shape && now - this.candidateSince >= (candidate === 'neutral' ? 90 : 200)) {
      this.shape = candidate;
      if (candidate !== 'neutral') shape = candidate;
    }

    const swipe = this.trackSwipe(
      swipeEnabled && pose.swipePalm && !this.pinching && !wantsPinch ? palmCenter(points) : null,
      pose.handSize / aspect,
      now,
      !swipeEnabled || !pose.swipePalm || this.pinching || wantsPinch,
    );
    return { point, pinch, pinching: this.pinching, pinchPending: wantsPinch && !this.pinching, shape, swipe };
  }
}
