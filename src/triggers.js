// Trigger matching: pure functions over tracker landmarks, driven by the "trigger" block of a pack.
//
// Signals: { aspect, hands: [[{x,y,z} x21], ...], pose: [{x,y,z,visibility} x33] | null,
//            face: { blend: { <score name>: 0..1 } } | null }   (face only while a face meme is switched on)
// Landmark x/y are normalised to the frame, so x is scaled by the aspect ratio before measuring.
//
// Trigger types: "hand" (one hand's shape), "hands" (two hands making the same shape), "pose" (arms and
// body), "seesaw" (two hands moving up and down in turn), "snap" (a finger snap), "burst" (both hands
// thrown outward from the head), "wave" (an open hand waved side to side), "face" (an expression).
// { any: [...] } matches when one of several does.

// MediaPipe hand landmark indices: [mcp, pip, dip, tip] per finger. 0 is the wrist.
const FINGERS = { index: [5, 6, 7, 8], middle: [9, 10, 11, 12], ring: [13, 14, 15, 16], pinky: [17, 18, 19, 20] };
const WRIST = 0, THUMB_MCP = 2, THUMB_TIP = 4;
// MediaPipe pose landmark indices.
const NOSE = 0, L_EYE_OUTER = 3, R_EYE_OUTER = 6, L_EAR = 7, R_EAR = 8, L_MOUTH = 9, R_MOUTH = 10;
const L_SHOULDER = 11, R_SHOULDER = 12, L_ELBOW = 13, R_ELBOW = 14, L_WRIST = 15, R_WRIST = 16;
const MIN_VISIBILITY = 0.5;
// A thumb counts as stuck out when its tip is this much farther from the pinky knuckle than its base is.
const THUMB_OUT = 1.1;
// "up" and "down" allow this many degrees either side of vertical; anything else is "side".
const VERTICAL_TOLERANCE_DEG = 40;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const len = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => { const n = len(a) || 1e-9; return [a[0] / n, a[1] / n]; };
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

// 'up' | 'down' | 'side' for a direction on screen (y grows downward).
function heading(v) {
  const fromDown = Math.atan2(Math.abs(v[0]), v[1]) * (180 / Math.PI);
  return fromDown <= VERTICAL_TOLERANCE_DEG ? 'down' : fromDown >= 180 - VERTICAL_TOLERANCE_DEG ? 'up' : 'side';
}

const faceTracked = (pose) => Boolean(pose) && [NOSE, L_EAR, R_EAR].every((i) => (pose[i].visibility ?? 1) >= MIN_VISIBILITY);
const palmCentre = (p) => mid(p[WRIST], p[FINGERS.middle[0]]);
// Palm length (wrist to middle knuckle) as a share of the frame height: grows as the hand nears the camera.
const palmLength = (p) => len(sub(p[FINGERS.middle[0]], p[WRIST]));

// Distance from a point on the hand to a point on the face, in face widths (ear to ear).
// null when the face is not tracked.
function distanceToFace(p, pose, aspect, { point, target }) {
  if (!faceTracked(pose)) return null;
  const q = pose.map((l) => [l.x * aspect, l.y]);
  const from = point === 'indexTip' ? p[FINGERS.index[3]] : palmCentre(p);
  const targets = {
    temple: [mid(q[L_EYE_OUTER], q[L_EAR]), mid(q[R_EYE_OUTER], q[R_EAR])],
    // The tracker's mouth points drift on a turned head, so the nose just above them counts too.
    lips: [mid(q[L_MOUTH], q[R_MOUTH]), q[NOSE]],
  }[target] ?? [q[NOSE]];
  return Math.min(...targets.map((t) => len(sub(from, t)))) / len(sub(q[L_EAR], q[R_EAR]));
}

// How far the palm sits above the nose, in face widths (negative: below it). null when the face is not tracked.
function riseAboveNose(p, pose, aspect) {
  if (!faceTracked(pose)) return null;
  const q = pose.map((l) => [l.x * aspect, l.y]);
  return (q[NOSE][1] - palmCentre(p)[1]) / len(sub(q[L_EAR], q[R_EAR]));
}

function isExtended(p, name) {
  if (name === 'thumb') return len(sub(p[THUMB_TIP], p[FINGERS.pinky[0]])) > THUMB_OUT * len(sub(p[THUMB_MCP], p[FINGERS.pinky[0]]));
  const [, pip, , tip] = FINGERS[name];
  return len(sub(p[tip], p[WRIST])) > len(sub(p[pip], p[WRIST]));
}

// A finger counts as straight when its tip is nearly as far from its knuckle as its three bones are long.
// The tracker guesses a hidden finger as half bent, so this also tells a shown finger from a guessed one.
const STRAIGHT = 0.97;
function isStraight(p, name) {
  const [mcp, pip, dip, tip] = FINGERS[name];
  return len(sub(p[tip], p[mcp])) >= STRAIGHT * (len(sub(p[pip], p[mcp])) + len(sub(p[dip], p[pip])) + len(sub(p[tip], p[dip])));
}

// -> { matched, formed, seen, shape, straight, upright, gap, split, pointing, size, pinch, near, away, rise }
function measureHand(hand, aspect, spec, pose) {
  const p = hand.map((l) => [l.x * aspect, l.y]);
  const wrist = p[WRIST];
  const extended = (name) => isExtended(p, name);
  const shape = (spec.extended ?? []).every(extended) && !(spec.folded ?? []).some(extended);
  const straight = (spec.straight ?? []).every((name) => isStraight(p, name));

  // Fingers point up the frame, more vertical than sideways.
  const d = sub(p[FINGERS.middle[3]], p[FINGERS.middle[0]]);
  const upright = d[1] < 0 && Math.abs(d[1]) > Math.abs(d[0]);

  // Sideways distance from the index tip to the middle tip, in knuckle widths.
  // Side-by-side fingers give about 1, a V sign 2 or more, crossed fingers 0 or less.
  const knuckles = sub(p[FINGERS.middle[0]], p[FINGERS.index[0]]);
  const gap = dot(sub(p[FINGERS.middle[3]], p[FINGERS.index[3]]), unit(knuckles)) / len(knuckles);

  // How much wider the gap between the middle and ring fingertips is than the gaps either side of it.
  // An open hand gives about 1; the split-finger salute 1.6 or more.
  const tipGap = (one, other) => len(sub(p[FINGERS[one][3]], p[FINGERS[other][3]]));
  const split = tipGap('middle', 'ring') / Math.max(tipGap('index', 'middle'), tipGap('ring', 'pinky'));

  // Which way parts of the hand point: each finger from its knuckle, the palm from the wrist.
  const headings = {
    thumb: heading(sub(p[THUMB_TIP], p[THUMB_MCP])),
    palm: heading(sub(p[FINGERS.middle[0]], wrist)),
    ...Object.fromEntries(Object.entries(FINGERS).map(([name, [mcp, , , tip]]) => [name, heading(sub(p[tip], p[mcp]))])),
  };
  const pointing = Object.entries(spec.points ?? {}).every(([part, want]) => headings[part] === want);

  const size = palmLength(p);
  // Thumb tip to index tip, in palm lengths: near 0 when they touch, as in an OK sign.
  const pinch = len(sub(p[THUMB_TIP], p[FINGERS.index[3]])) / size;
  const near = spec.near ? distanceToFace(p, pose, aspect, spec.near) : null;
  // "away" is the opposite of "near": a part of the hand that must keep its distance from the face.
  const away = spec.away ? distanceToFace(p, pose, aspect, spec.away) : null;
  const rise = spec.minRise === undefined ? null : riseAboveNose(p, pose, aspect);

  const formed = shape && straight && pointing && (!spec.upright || upright)
    && (spec.maxTipGap === undefined || gap <= spec.maxTipGap)
    && (spec.minTipGap === undefined || gap >= spec.minTipGap)
    && (spec.minSize === undefined || size >= spec.minSize)
    && (spec.maxPinch === undefined || pinch <= spec.maxPinch)
    && (spec.minSplit === undefined || split >= spec.minSplit);
  const matched = formed && (!spec.near || (near !== null && near <= spec.near.max))
    && (!spec.away || (away !== null && away >= spec.away.min))
    && (spec.minRise === undefined || (rise !== null && rise >= spec.minRise));
  return { matched, formed, seen: true, shape, straight, upright, gap, split, pointing, size, pinch, near, away, rise };
}

// Two hands making the same shape, measured as a pair.
// -> { matched, seen, formed, apart, offset, near, leans, indexTips, thumbTips, thumbsBelow }
function measureHands(hands, aspect, spec, pose) {
  if (hands.length < 2) return { matched: false, seen: false };
  const [a, b] = hands.map((hand) => hand.map((l) => [l.x * aspect, l.y]));
  const each = [hands[0], hands[1]].map((hand) => measureHand(hand, aspect, spec, pose));
  const formed = each.every((m) => m.formed);
  // Sideways and up-down distance between the palms, in palm lengths.
  const size = (palmLength(a) + palmLength(b)) / 2, between = sub(palmCentre(a), palmCentre(b));
  const apart = Math.abs(between[0]) / size, offset = Math.abs(between[1]) / size;
  // The palm farther from the face decides. With orHidden, hands in front of the face that hide it
  // from the tracker count as near it.
  const near = spec.near && each.every((m) => m.near !== null) ? Math.max(each[0].near, each[1].near) : null;
  const atFace = !spec.near || (near === null ? spec.near.orHidden === true && !faceTracked(pose) : near <= spec.near.max);

  // A heart made with both hands: index tips meet at the top, thumb tips meet at the point below.
  // Tip-to-tip distances are in palm lengths.
  const indexTips = len(sub(a[FINGERS.index[3]], b[FINGERS.index[3]])) / size, thumbTips = len(sub(a[THUMB_TIP], b[THUMB_TIP])) / size;
  const thumbsBelow = a[THUMB_TIP][1] + b[THUMB_TIP][1] > a[FINGERS.index[3]][1] + b[FINGERS.index[3]][1];
  const together = !spec.tipsTogether || (indexTips <= spec.tipsTogether.index && thumbTips <= spec.tipsTogether.thumb);

  // How far each hand's fingers lean away from the other hand, in degrees: 0 is straight up, 90 straight
  // out to the side. Palms shown to the camera stay near 0; the open hands of a shrug point outward;
  // hands resting low point outward and down, past 120.
  const leans = [a, b].map((p, i) => {
    const v = sub(p[FINGERS.middle[3]], p[WRIST]), outward = Math.sign(palmCentre(p)[0] - palmCentre(i ? a : b)[0]) || 1;
    return Math.atan2(v[0] * outward, -v[1]) * (180 / Math.PI);
  });
  const leaning = leans.every((deg) => (spec.minLean === undefined || deg >= spec.minLean) && (spec.maxLean === undefined || deg <= spec.maxLean));
  // Both palms no lower than this, measured from the nose in face widths.
  const raised = spec.minRise === undefined || each.every((m) => m.rise !== null && m.rise >= spec.minRise);

  const matched = formed && atFace && together && leaning && raised && (!spec.thumbsBelow || thumbsBelow)
    && (spec.maxApart === undefined || apart <= spec.maxApart)
    && (spec.minApart === undefined || apart >= spec.minApart)
    && (spec.maxOffset === undefined || offset <= spec.maxOffset);
  return { matched, seen: true, formed, apart, offset, near, leans, indexTips, thumbTips, thumbsBelow };
}

// Two hands going up and down in turn, as if weighing two things. "recent" is the last few seconds of
// frames, oldest first. Counts how often the higher hand changes, ignoring changes smaller than the
// swing (in palm lengths) and frames where a hand is lost.
// -> { matched, seen, flips }
function measureSeesaw(recent, spec) {
  const latest = recent.at(-1);
  if (!latest) return { matched: false, seen: false, flips: 0 };
  let side = 0, flips = 0;
  for (const { now, signals } of recent) {
    if (latest.now - now > spec.windowMs || signals.hands.length < 2) continue;
    const [left, right] = signals.hands.slice(0, 2).map((hand) => hand.map((l) => [l.x * signals.aspect, l.y]))
      .sort((a, b) => palmCentre(a)[0] - palmCentre(b)[0]);
    const lift = (palmCentre(left)[1] - palmCentre(right)[1]) / ((palmLength(left) + palmLength(right)) / 2);
    const sideNow = lift >= spec.swing / 2 ? 1 : lift <= -spec.swing / 2 ? -1 : 0;
    if (sideNow && sideNow !== side) {
      if (side) flips++;
      side = sideNow;
    }
  }
  return { matched: flips >= spec.flips, seen: latest.signals.hands.length >= 2, flips };
}

// What a finger snap is judged on, for each tracked hand in one frame: where the hand is, how far the thumb
// tip is from the middle fingertip and how far that fingertip is from the wrist (both in palm lengths),
// and whether the middle finger is folded.
function snapHands(signals) {
  return signals.hands.map((hand) => {
    const p = hand.map((l) => [l.x * signals.aspect, l.y]), size = palmLength(p), tip = p[FINGERS.middle[3]];
    return { centre: palmCentre(p), size, pinch: len(sub(p[THUMB_TIP], tip)) / size, reach: len(sub(tip, p[WRIST])) / size, folded: !isExtended(p, 'middle') };
  });
}

// A finger snap. The thumb presses on the middle fingertip for a moment ("cocked"); then, with the hand
// still in the same place, the middle finger is folded onto the palm and well away from the thumb tip
// ("released"). A still photo of either half looks like a pointing hand, so only the pair counts.
// The match stays on for stickyMs, because the snap itself is over within a frame or two.
// -> { matched, seen, cocked, pinch }
function measureSnap(recent, spec) {
  const latest = recent.at(-1);
  if (!latest) return { matched: false, seen: false, cocked: false, pinch: null };
  const frames = recent.map(({ now, signals }) => ({ now, hands: snapHands(signals) }));
  // The tracker lists hands in no fixed order, so a hand is followed from frame to frame by its place and size.
  const same = (a, b) => len(sub(a.centre, b.centre)) <= spec.still * b.size && Math.min(a.size, b.size) / Math.max(a.size, b.size) >= 0.7;
  const isCocked = (hand) => hand.size >= spec.minSize && hand.pinch <= spec.cocked;

  // Was this hand, released in frame i, cocked for long enough just before?
  const snapped = (hand, i) => {
    let last = null;
    for (let j = i - 1; j >= 0; j--) {
      const earlier = frames[j].hands.find((h) => same(h, hand));
      if (!last) {
        // Up to the release the hand may be blurred away or half way through the snap for a few frames.
        if (frames[i].now - frames[j].now > spec.gapMs) return false;
        if (earlier && isCocked(earlier)) {
          if (earlier.reach - hand.reach < spec.drop) return false;
          last = frames[j].now;
        }
      } else if (earlier && !isCocked(earlier)) return false;
      if (last !== null && last - frames[j].now >= spec.cockedMs) return true;
    }
    return false;
  };
  const matched = frames.some(({ now, hands }, i) => latest.now - now <= spec.stickyMs
    && hands.some((hand) => hand.size >= spec.minSize && hand.folded && hand.pinch >= spec.released && snapped(hand, i)));
  const now = frames.at(-1).hands;
  return { matched, seen: now.length > 0, cocked: now.some(isCocked), pinch: now.length ? Math.min(...now.map((hand) => hand.pinch)) : null };
}

// Where both wrists are from the nose, in face widths: "reach" is the straight distance, "side" the
// sideways part of it and "drop" how far below the nose (y grows downward). Null when the face or a
// wrist is not tracked.
function wristsFromNose({ pose, aspect }) {
  if (!faceTracked(pose) || [L_WRIST, R_WRIST].some((i) => (pose[i].visibility ?? 1) < MIN_VISIBILITY)) return null;
  const q = pose.map((l) => [l.x * aspect, l.y]), faceWidth = len(sub(q[L_EAR], q[R_EAR]));
  return [L_WRIST, R_WRIST].map((i) => { const v = sub(q[i], q[NOSE]); return { reach: len(v) / faceWidth, side: Math.abs(v[0]) / faceWidth, drop: v[1] / faceWidth }; });
}

// Both hands at the head for a moment ("at head"), then thrown outward ("out"): each wrist ends well
// away from the nose, having moved sideways by at least "grow" and downward by no more than maxFall
// times that. Where the arms end does not matter (a person at a desk sweeps them out at shoulder
// height, and one arm often swings lower), but hands lowered from the head move more down than
// sideways, and arms raised wide from the desk never visit the head.
// The match stays on for stickyMs, because the burst is over in a few frames.
// -> { matched, seen, atHead, reach }
function measureBurst(recent, spec) {
  const frames = recent.map(({ now, signals }) => ({ now, wrists: wristsFromNose(signals) }));
  const latest = frames.at(-1);
  if (!latest) return { matched: false, seen: false, atHead: false, reach: null };
  const isAtHead = (wrists) => wrists.every((w) => w.reach <= spec.near && w.drop <= spec.maxDrop);
  const isOut = (wrists) => wrists.every((w) => w.reach >= spec.far);

  // Were the hands, out in frame i, at the head for long enough just before?
  const burst = (i) => {
    let last = null;
    for (let j = i - 1; j >= 0; j--) {
      const earlier = frames[j].wrists;
      if (last === null) {
        // The arms may be a blur, or half way out, for a few frames.
        if (frames[i].now - frames[j].now > spec.gapMs) return false;
        if (earlier && isAtHead(earlier)) {
          const sideways = earlier.map((w, k) => frames[i].wrists[k].side - w.side);
          if (sideways.some((moved, k) => moved < spec.grow || frames[i].wrists[k].drop - earlier[k].drop > spec.maxFall * moved)) return false;
          last = frames[j].now;
        }
      } else if (earlier && !isAtHead(earlier)) return false;
      if (last !== null && last - frames[j].now >= spec.dwellMs) return true;
    }
    return false;
  };
  const matched = frames.some(({ now, wrists }, i) => latest.now - now <= spec.stickyMs && wrists !== null && isOut(wrists) && burst(i));
  const now = latest.wrists;
  return { matched, seen: now !== null, atHead: now !== null && isAtHead(now), reach: now && Math.max(...now.map((w) => w.reach)) };
}

// An open hand waved from side to side. The hand in the latest frame is followed back through the
// last windowMs by its place (the tracker lists hands in no fixed order), and its middle fingertip is
// watched: every time it turns back by at least "swing" palm lengths counts as one turn.
// -> { matched, seen, turns }
function measureWave(recent, spec) {
  const latest = recent.at(-1);
  if (!latest) return { matched: false, seen: false, turns: 0 };
  // Open hands with the fingers above the wrist, for one frame.
  const openHands = ({ signals }) => signals.hands.map((hand) => hand.map((l) => [l.x * signals.aspect, l.y]))
    .filter((p) => Object.keys(FINGERS).every((name) => isExtended(p, name)) && p[FINGERS.middle[3]][1] < p[WRIST][1] && palmLength(p) >= spec.minSize)
    .map((p) => ({ centre: palmCentre(p), size: palmLength(p), tip: p[FINGERS.middle[3]][0] }));

  const turnsOf = (hand) => {
    let turns = 0, heading = 0, extreme = hand.tip, at = hand.centre, seenAt = latest.now;
    for (let j = recent.length - 2; j >= 0 && latest.now - recent[j].now <= spec.windowMs; j--) {
      // The same hand is the nearest open one, no farther off than a wave can carry it between frames.
      const earlier = openHands(recent[j]).filter((h) => len(sub(h.centre, at)) <= 2 * hand.size)
        .sort((x, y) => len(sub(x.centre, at)) - len(sub(y.centre, at)))[0];
      if (!earlier) {
        if (seenAt - recent[j].now > spec.gapMs) break;
        continue;
      }
      at = earlier.centre;
      seenAt = recent[j].now;
      const moved = (earlier.tip - extreme) / hand.size;
      if (heading === 0 ? Math.abs(moved) >= spec.swing : moved * heading <= -spec.swing) {
        if (heading !== 0) turns++;
        heading = Math.sign(moved);
        extreme = earlier.tip;
      } else if (moved * heading > 0) extreme = earlier.tip;
    }
    return turns;
  };
  const turns = Math.max(0, ...openHands(latest).map(turnsOf));
  return { matched: turns >= spec.flips, seen: latest.signals.hands.length > 0, turns };
}

// Upper-body shape as four unit vectors (left upper arm, left forearm, right upper arm, right forearm)
// in a frame whose x axis runs from the right shoulder to the left shoulder.
function limbVectors(p) {
  const x = unit(sub(p[L_SHOULDER], p[R_SHOULDER]));
  const y = [-x[1], x[0]];
  return [[L_SHOULDER, L_ELBOW], [L_ELBOW, L_WRIST], [R_SHOULDER, R_ELBOW], [R_ELBOW, R_WRIST]].map(([a, b]) => {
    const v = unit(sub(p[b], p[a]));
    return [dot(v, x), dot(v, y)];
  });
}

const meanAngleDeg = (a, b) =>
  a.reduce((sum, v, i) => sum + Math.acos(Math.max(-1, Math.min(1, dot(v, b[i])))), 0) / a.length * (180 / Math.PI);

// One arm's dab: this side's wrist far from the shoulders, out to the side or up, the other wrist at
// the face, head lowered. b holds body points relative to the middle of the shoulders, in
// shoulder widths (y grows downward). -> true when the pose fits with "side" as the straight arm.
function dabOn(side, other, b, limits) {
  return len(b[side.wrist]) >= limits.wristOut && b[side.wrist][1] <= 0.25
    && len(sub(b[other.wrist], b[NOSE])) <= limits.wristAtFace && -b[NOSE][1] <= limits.maxNoseRise;
}

// One arm's bicep flex: this side's elbow out level with the shoulder, its forearm bent up and inward
// with a fist at about head height, the other hand down. The fist is what tells a flex from a raised
// open hand, a salute or a wave, so the hand tracker must see it at this wrist.
function flexOn(side, other, b, limits, fists) {
  const elbow = b[side.elbow], wrist = b[side.wrist];
  return Math.abs(elbow[0]) >= limits.elbowOut && Math.abs(elbow[1]) <= limits.elbowLevel
    && elbow[1] - wrist[1] >= limits.forearmUp && Math.abs(wrist[0]) < Math.abs(elbow[0])
    && b[NOSE][1] - wrist[1] >= limits.wristOverNose
    && b[other.wrist][1] >= limits.otherWristBelow
    && fists.some((fist) => len(sub(fist, wrist)) <= limits.fistAtWrist);
}

const ARMS = [{ elbow: L_ELBOW, wrist: L_WRIST }, { elbow: R_ELBOW, wrist: R_WRIST }];

// Forearms crossed on the chest: each wrist up at the opposite shoulder, no farther from it than "reach"
// shoulder widths. Folded arms cross too, but leave the wrists down at the elbows.
const crossedOn = (b, reach) => len(sub(b[L_WRIST], b[R_SHOULDER])) <= reach && len(sub(b[R_WRIST], b[L_SHOULDER])) <= reach;

// -> { matched, seen, visible, wristsUp, wristGap, deg, wristRise, wristReach, dab, flex, crossed }
function measurePose(pose, aspect, spec, hands) {
  const joints = [L_SHOULDER, R_SHOULDER, L_ELBOW, R_ELBOW, L_WRIST, R_WRIST];
  const visible = joints.every((i) => (pose[i].visibility ?? 1) >= MIN_VISIBILITY);
  const p = pose.map((l) => [l.x * aspect, l.y]);
  const wristsUp = p[L_WRIST][1] < p[L_SHOULDER][1] && p[R_WRIST][1] < p[R_SHOULDER][1];
  // Sideways distance between the wrists, in shoulder widths. Tells wide-open arms from a hand at the face.
  const wristGap = Math.abs(p[L_WRIST][0] - p[R_WRIST][0]) / len(sub(p[L_SHOULDER], p[R_SHOULDER]));

  let deg = null;
  if (spec.limbs) {
    const limbs = limbVectors(p);
    // A mirrored camera swaps left and right, so accept the mirror image of the template too.
    const [lu, lf, ru, rf] = spec.limbs;
    const mirrored = [ru, rf, lu, lf].map(([vx, vy]) => [-vx, vy]);
    deg = Math.min(meanAngleDeg(limbs, spec.limbs), meanAngleDeg(limbs, mirrored));
  }

  // Hands on the head: how far the lower wrist is above the ears, and how far the farther wrist is
  // from the nose, both in face widths. null when the face is not tracked.
  let wristRise = null, wristReach = null;
  if (faceTracked(pose)) {
    const faceWidth = len(sub(p[L_EAR], p[R_EAR])), earLine = (p[L_EAR][1] + p[R_EAR][1]) / 2;
    wristRise = (earLine - Math.max(p[L_WRIST][1], p[R_WRIST][1])) / faceWidth;
    wristReach = Math.max(len(sub(p[L_WRIST], p[NOSE])), len(sub(p[R_WRIST], p[NOSE]))) / faceWidth;
  }

  // One-arm poses: either arm may be the active one, and only that arm has to be clearly visible
  // (the other hand is often out of frame at a desk).
  const centre = mid(p[L_SHOULDER], p[R_SHOULDER]), shoulderWidth = len(sub(p[L_SHOULDER], p[R_SHOULDER]));
  const seen = (...points) => [L_SHOULDER, R_SHOULDER, ...points].every((i) => (pose[i].visibility ?? 1) >= MIN_VISIBILITY);
  const toBody = (point) => [(point[0] - centre[0]) / shoulderWidth, (point[1] - centre[1]) / shoulderWidth];
  // Wrists of the tracked hands that are closed fists, in the same body units.
  const fists = hands.map((hand) => hand.map((l) => [l.x * aspect, l.y]))
    .filter((h) => !Object.keys(FINGERS).some((name) => isExtended(h, name))).map((h) => toBody(h[WRIST]));
  const b = p.map(toBody);
  const oneArm = (fits, limits, needs) => ARMS.some((side, i) => seen(...needs(side)) && fits(side, ARMS[1 - i], b, limits, fists));
  const dab = spec.dab ? oneArm(dabOn, spec.dab, (side) => [side.wrist, NOSE]) : null;
  const flex = spec.flex ? oneArm(flexOn, spec.flex, (side) => [side.elbow, side.wrist]) : null;
  const crossed = spec.wristsAtOppositeShoulders === undefined ? null : visible && crossedOn(b, spec.wristsAtOppositeShoulders);
  if (spec.dab || spec.flex || crossed !== null) return { matched: dab ?? flex ?? crossed, seen: true, visible, wristsUp, wristGap, deg, wristRise, wristReach, dab, flex, crossed };

  const matched = visible && (!spec.wristsAboveShoulders || wristsUp)
    && (spec.minWristGap === undefined || wristGap >= spec.minWristGap) && (deg === null || deg <= spec.maxDeg)
    && (!spec.wristsAboveEars || (wristRise !== null && wristRise > 0))
    && (spec.maxWristReach === undefined || (wristReach !== null && wristReach <= spec.maxWristReach));
  return { matched, seen: true, visible, wristsUp, wristGap, deg, wristRise, wristReach };
}

// Expression numbers, 0 to 1, worked out from the face model's scores. "Left" and "right" are the subject's own.
const EXPRESSIONS = {
  jawOpen: (b) => b.jawOpen,
  // Both eyes turned the same way inside the head; the stronger of the two directions.
  sideEye: (b) => Math.max(b.eyeLookOutLeft + b.eyeLookInRight, b.eyeLookInLeft + b.eyeLookOutRight) / 2,
  browUp: (b) => (b.browOuterUpLeft + b.browOuterUpRight) / 2,
  smile: (b) => (b.mouthSmileLeft + b.mouthSmileRight) / 2,
  pucker: (b) => b.mouthPucker,
};

// -> { matched, seen, values }: values holds the number behind each expression the trigger names.
function measureFace(face, spec) {
  const min = Object.entries(spec.min ?? {}), max = Object.entries(spec.max ?? {});
  const values = Object.fromEntries([...min, ...max].map(([name]) => [name, EXPRESSIONS[name](face.blend)]));
  const matched = min.every(([name, limit]) => values[name] >= limit) && max.every(([name, limit]) => values[name] <= limit);
  return { matched, seen: true, values };
}

// What the tracker sees for one trigger, with the numbers behind the decision (shown in the debug view).
// With several hands in frame, reports the one that matches, else the first. "recent" is the director's
// short history of frames, which only movements read. For { any: [...] } the result names, as "of",
// the alternative its numbers belong to.
export function measureTrigger(signals, trigger, recent = []) {
  if (trigger.any) {
    const all = trigger.any.map((one) => ({ ...measureTrigger(signals, one, recent), of: one }));
    return all.find((m) => m.matched) ?? all.find((m) => m.seen) ?? all[0];
  }
  if (trigger.type === 'hand' && signals.hands.length) {
    const all = signals.hands.map((hand) => measureHand(hand, signals.aspect, trigger, signals.pose));
    return all.find((m) => m.matched) ?? all[0];
  }
  if (trigger.type === 'hands') return measureHands(signals.hands, signals.aspect, trigger, signals.pose);
  if (trigger.type === 'seesaw') return measureSeesaw(recent, trigger);
  if (trigger.type === 'snap') return measureSnap(recent, trigger);
  if (trigger.type === 'burst') return measureBurst(recent, trigger);
  if (trigger.type === 'wave') return measureWave(recent, trigger);
  if (trigger.type === 'pose' && signals.pose) return measurePose(signals.pose, signals.aspect, trigger, signals.hands);
  if (trigger.type === 'face' && signals.face) return measureFace(signals.face, trigger);
  return { matched: false, seen: false };
}

export const matchTrigger = (signals, trigger, recent) => measureTrigger(signals, trigger, recent).matched;

// Whether a trigger reads the face. The face model is only run while some switched-on meme needs it.
export const usesFace = (trigger) => trigger.type === 'face' || (trigger.any ?? []).some(usesFace);
