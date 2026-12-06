// The mirror image of what the tracker found, as if the camera picture had been flipped left to right
// before tracking. Used to draw an effect for a preview that the page shows mirrored. The mask's
// mirror image comes from the renderer: see setMirroredMask in effects.js.

// Body points come in left/right pairs: 1-3 are the left eye and 4-6 the right; from 7 on, odd is left and even is right.
const partner = (i) => (i === 0 ? 0 : i <= 3 ? i + 3 : i <= 6 ? i - 3 : i % 2 ? i + 1 : i - 1);
const flip = (point) => ({ ...point, x: 1 - point.x });
// Face scores are named for the subject's own side: eyeLookOutLeft, mouthSmileRight.
const otherSide = (name) => name.replace(/Left|Right/, (side) => (side === 'Left' ? 'Right' : 'Left'));

export function mirrorSignals({ aspect, hands, pose, face }) {
  return {
    aspect,
    hands: hands.map((hand) => hand.map(flip)),
    pose: pose && pose.map((_, i) => flip(pose[partner(i)])),
    face: face && { blend: Object.fromEntries(Object.entries(face.blend).map(([name, score]) => [otherSide(name), score])) },
  };
}
