// Runs inside the Meet page. Wraps getUserMedia so the camera track Meet receives passes through
// here: frames go through untouched, except while an effect runs.
//
// Meet does not send that track as it is. A worker reads the camera's frames, applies Meet's own
// blur or background, and writes to a track Meet makes itself. An effect drawn before that step
// would be blurred with the rest of the background, so this file also sits behind Meet's track
// and, while Meet's processing runs, draws effects there.
//
// Rule one: never break the camera. Every failure path hands Meet the plain camera.
(() => {
  const devices = navigator.mediaDevices;
  const Processor = window.MediaStreamTrackProcessor, Generator = window.MediaStreamTrackGenerator;
  if (!devices?.getUserMedia || !Processor || !Generator) return;

  const ENGINE_ID = 'memecam-engine';
  const DETECT_EVERY_MS = 66;    // gesture checks while idle, about 15 a second
  const DETECT_WIDTH = 640;      // gesture checks use a small copy of the frame
  const HELLO_EVERY_MS = 500;    // how often to call for an engine that has not answered
  const REPLY_TIMEOUT_MS = 300;  // engine silent this long: use the raw frame
  const GIVE_UP_AFTER = 3;       // gesture checks unanswered in a row: treat the engine as gone
  const LEAD_MS = 1000;          // no frame behind Meet's processing for this long: draw on the camera again
  // A track the page makes carries the camera when its frames bear the camera frames' timestamps.
  // In a real call they came back the same or a few microseconds off, and not every frame matched.
  // One match could be chance (a shared screen runs on the same clock); several close together are not.
  const NEAR_US = 10, HITS_NEEDED = 4, HITS_WITHIN = 30, STAMPS_KEPT = 90;

  // Counters for tests. pageTracks: video tracks the page made; cameraPageTracks: those found to
  // carry the camera; unmatchedFrames: frames seen on the others.
  const state = { hooked: true, engine: 'waiting', frames: 0, composed: 0, timeouts: 0, liveCameras: 0, active: null, lastError: null,
    pageTracks: 0, cameraPageTracks: 0, unmatchedFrames: 0 };
  // test build: window.__memecam = state;
  const fail = (error) => { state.lastError = String(error); };

  let engine = null;             // { window, origin } once the engine frame has answered
  let nextId = 1;
  const pending = new Map();     // request id -> resolve

  const engineWindow = () => document.getElementById(ENGINE_ID)?.contentWindow ?? null;
  const forgetEngine = () => { engine = null; state.engine = 'waiting'; };

  addEventListener('message', (event) => {
    if (!event.data?.memecam || event.source !== engineWindow()) return;
    const message = event.data;
    if (message.memecam === 'ready') {
      if (!event.origin.startsWith('chrome-extension://')) return;   // the frame before it loaded is the page itself
      engine = { window: event.source, origin: event.origin };
      state.engine = 'ready';
      missedDraws = 0;
    } else if (message.memecam === 'result') {
      const resolve = pending.get(message.id);
      pending.delete(message.id);
      if (resolve) resolve(message);
      else message.bitmap?.close();   // the answer came after its time ran out: free the picture
    } else if (message.memecam === 'selfView') {
      paint(message.bitmap);
    }
  });

  // Every track handed to the page, and every copy of one, shares one record of the camera behind it.
  // The real camera is released when the last of them stops, however the page stops or copies them.
  const owners = new WeakMap();   // track -> { camera, holders: live tracks the page holds, release() }
  const adopt = (track, owner) => {
    owners.set(track, owner);
    owner.holders.add(track);
    for (const name of ['getSettings', 'getCapabilities', 'getConstraints', 'applyConstraints']) track[name] = (...args) => owner.camera[name](...args);
    for (const name of ['label', 'muted']) Object.defineProperty(track, name, { get: () => owner.camera[name] });
    return track;
  };
  const trackProto = MediaStreamTrack.prototype;
  const nativeStop = trackProto.stop, nativeClone = trackProto.clone, nativeStreamClone = MediaStream.prototype.clone;
  const nativeEnabled = Object.getOwnPropertyDescriptor(trackProto, 'enabled');
  // The real camera runs while any copy the page holds is switched on, so nothing is watched while all are muted.
  const syncEnabled = (owner) => { owner.camera.enabled = [...owner.holders].some((track) => nativeEnabled.get.call(track)); };
  trackProto.stop = function stop() {
    const owner = owners.get(this);
    nativeStop.call(this);
    if (!owner?.holders.delete(this)) return;
    if (owner.holders.size) syncEnabled(owner);
    else owner.release();
  };
  trackProto.clone = function clone() {
    const copy = nativeClone.call(this), owner = owners.get(this);
    return owner && copy.readyState === 'live' ? adopt(copy, owner) : copy;
  };
  // The built-in stream copy does not go through track.clone(), so it would lose track of the copies.
  MediaStream.prototype.clone = function clone() {
    if (!this.getTracks().some((track) => owners.has(track))) return nativeStreamClone.call(this);
    return new MediaStream(this.getTracks().map((track) => track.clone()));
  };
  Object.defineProperty(trackProto, 'enabled', {
    ...nativeEnabled,
    set(value) {
      nativeEnabled.set.call(this, value);
      const owner = owners.get(this);
      if (owner) syncEnabled(owner);
    },
  });

  function send(message) {
    const target = engine?.window ?? engineWindow();
    if (!target) return false;
    target.postMessage(message, engine?.origin ?? '*');   // '*' only before the engine answers; hello and stop carry no data
    return true;
  }

  // Sends one frame to the engine. Resolves with its reply, or null if it does not answer in time.
  // compose: draw the running effect on it. gestures false: do not count it as a look at the gesture.
  // The engine is also asked for the mirrored preview's picture while a canvas waits for one.
  function ask(bitmap, { compose, gestures = true }) {
    return new Promise((resolve) => {
      if (!engine || engineWindow() !== engine.window) {   // engine frame removed or reloaded
        forgetEngine();
        bitmap.close();
        resolve(null);
        return;
      }
      const id = nextId++;
      const timer = setTimeout(() => { pending.delete(id); state.timeouts++; resolve(null); }, REPLY_TIMEOUT_MS);
      pending.set(id, (reply) => { clearTimeout(timer); resolve(reply); });
      engine.window.postMessage({ memecam: 'frame', id, bitmap, compose, gestures, selfView: compose && covers.size > 0, pageError: state.lastError }, engine.origin, [bitmap]);
    });
  }

  const stamps = [];             // timestamps of the newest camera frames
  const fromCamera = (timestamp) => stamps.some((stamp) => Math.abs(stamp - timestamp) <= NEAR_US);
  let feeds = 0;                 // how many cameras the page reads frame by frame (see owner.feed)
  let lead = null;               // the stage behind Meet's processing, once it carries the camera: { at, latest }
  let composing = false;         // an effect is running; one runs at a time, whichever stream it is drawn on
  let missedDraws = 0;           // effect frames in a row the engine did not answer in time

  // Meet shows you your own picture mirrored, which would mirror an effect's text. While an effect
  // runs, each mirrored video is covered by a canvas that shows the engine's second picture, drawn
  // for the mirror image: you stay mirrored and the text reads right. A video the canvas cannot be
  // laid exactly over is turned round instead, so there you see what everyone else sees.
  const covers = new Map();      // video -> the canvas over it
  const turned = new Map();      // video -> the inline transform it had, as [value, priority]
  const isMirrored = (element) => {
    let flips = 0;
    for (let e = element; e; e = e.parentElement) {
      const { transform } = getComputedStyle(e);
      if (transform === 'none') continue;
      const m = new DOMMatrixReadOnly(transform);
      if (m.a * m.d - m.b * m.c < 0) flips++;
    }
    return flips % 2 === 1;
  };
  const unmirrored = (video) => { const own = getComputedStyle(video).transform; return own === 'none' ? 'scaleX(-1)' : `${own} scaleX(-1)`; };
  const sameBox = (a, b) => ['left', 'top', 'width', 'height'].every((side) => Math.abs(a[side] - b[side]) <= 1);

  // Lays the canvas over the video, as its next sibling. False when it does not end up exactly there.
  function place(video, canvas) {
    const look = getComputedStyle(video), style = canvas.style;
    for (const name of ['object-fit', 'object-position', 'border-radius', 'transform-origin', 'z-index', 'opacity', 'visibility']) style.setProperty(name, look.getPropertyValue(name));
    Object.assign(style, { position: 'absolute', margin: '0', pointerEvents: 'none', transform: unmirrored(video),
      left: `${video.offsetLeft}px`, top: `${video.offsetTop}px`, width: `${video.offsetWidth}px`, height: `${video.offsetHeight}px` });
    if (!canvas.isConnected) video.after(canvas);
    // The offsets are right when both hang from the same positioned parent. Otherwise move by what is left over.
    const box = video.getBoundingClientRect(), now = canvas.getBoundingClientRect();
    style.left = `${video.offsetLeft + box.left - now.left}px`;
    style.top = `${video.offsetTop + box.top - now.top}px`;
    return sameBox(box, canvas.getBoundingClientRect());
  }
  function turn(video) {
    turned.set(video, [video.style.getPropertyValue('transform'), video.style.getPropertyPriority('transform')]);
    video.style.setProperty('transform', unmirrored(video), 'important');
  }
  function uncover(video) {
    covers.get(video)?.remove();
    covers.delete(video);
  }
  // A canvas must never outlive its effect: it would look like a frozen camera. This is the only place they are made and cleared.
  function showSelfView(on) {
    try {
      for (const [video, was] of turned) video.style.setProperty('transform', ...was);
      turned.clear();
      for (const video of [...covers.keys()]) uncover(video);
      if (!on) return;
      for (const video of document.querySelectorAll('video')) {
        if (!video.srcObject || !isMirrored(video)) continue;
        covers.set(video, document.createElement('canvas'));
        if (!place(video, covers.get(video))) { uncover(video); turn(video); }
      }
    } catch (error) {
      fail(error);
    }
  }
  // bitmap: the engine's picture for the mirrored preview, or null when it could not draw one.
  function paint(bitmap) {
    try {
      for (const [video, canvas] of [...covers]) {
        const fits = bitmap && video.isConnected && canvas.isConnected
          && Math.abs(bitmap.width / bitmap.height - video.videoWidth / video.videoHeight) < 0.01
          && (sameBox(video.getBoundingClientRect(), canvas.getBoundingClientRect()) || place(video, canvas));
        if (!fits) {
          uncover(video);
          if (video.isConnected) turn(video);
        } else if (canvas.width !== bitmap.width || canvas.height !== bitmap.height) {
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
        }
      }
      // A canvas takes the picture whole, which costs far less than drawing it. A second self-view gets a copy.
      const show = (canvas, picture) => canvas.getContext('bitmaprenderer').transferFromImageBitmap(picture);
      const [first, ...others] = covers.values();
      for (const canvas of others) createImageBitmap(bitmap).then((copy) => show(canvas, copy)).catch(fail);
      if (first) return show(first, bitmap);
    } catch (error) {
      fail(error);
    }
    bitmap?.close();
  }

  // The one place the running effect changes: active is its id, or null when none runs.
  const setEffect = (active) => {
    if (state.liveCameras === 0) active = null;   // an answer that lands after the camera went off starts nothing
    if (Boolean(active) !== composing) showSelfView(Boolean(active));
    composing = Boolean(active);
    state.active = active ?? null;
  };
  const stopEffect = () => setEffect(null);

  // Gesture checks. The function returned is given the camera's frames while no effect runs, and
  // every so often sends a small copy of one to the engine. The frame itself is left alone.
  function watcher() {
    let checking = false, nextCheckAt = 0, unanswered = 0;
    return (frame) => {
      if (checking || performance.now() < nextCheckAt) return;
      if (!engine) {
        send({ memecam: 'hello' });
        nextCheckAt = performance.now() + HELLO_EVERY_MS;
        return;
      }
      checking = true;
      const copy = frame.clone();
      const height = Math.round(DETECT_WIDTH * copy.displayHeight / copy.displayWidth);
      createImageBitmap(copy, { resizeWidth: DETECT_WIDTH, resizeHeight: height })
        .finally(() => copy.close())
        .then((bitmap) => ask(bitmap, { compose: false }))
        .then((reply) => {
          nextCheckAt = performance.now() + (reply?.pauseMs ?? DETECT_EVERY_MS);
          if (reply?.active) setEffect(reply.active);
          // The extension was switched off or updated mid-call: stop sending frames until an engine answers a hello.
          unanswered = reply ? 0 : unanswered + 1;
          if (unanswered === GIVE_UP_AFTER) { unanswered = 0; forgetEngine(); }
        })
        .catch(fail)
        .finally(() => { checking = false; });
    };
  }

  // While an effect runs: returns the engine's picture for this frame, or the frame itself if there is none.
  // plain: this is the camera's own picture. Meet's background effects can cut into a hand, so only
  // the plain picture says whether a gesture is still held.
  async function draw(frame, plain) {
    const reply = await ask(await createImageBitmap(frame), { compose: true, gestures: plain });
    missedDraws = reply ? 0 : missedDraws + 1;
    if (missedDraws === 2) send({ memecam: 'stop' });   // too slow to keep up: end the effect, do not stutter through it
    // One late answer costs one plain frame and the effect goes on. Two in a row, or no engine, end it.
    if (reply || missedDraws >= 2 || !engine) setEffect(reply?.active);
    if (!reply?.bitmap) return frame;
    const composed = new VideoFrame(reply.bitmap, { timestamp: frame.timestamp, duration: frame.duration ?? undefined });
    reply.bitmap.close();
    frame.close();
    state.composed++;
    return composed;
  }

  // Returns a track that carries the camera's frames, replaced by engine output during an effect.
  function wrap(camera) {
    const processor = new Processor({ track: camera, maxBufferSize: 2 });
    const output = new Generator({ kind: 'video' });
    const watch = watcher();
    let feed = null;   // { track, writer }: see owner.feed

    const transform = new TransformStream({
      async transform(frame, controller) {
        state.frames++;
        if (stamps.push(frame.timestamp) > STAMPS_KEPT) stamps.shift();
        let out = frame, forFeed = null;
        try {
          // Meet's processing is reading the feed and the stage behind it is alive: effects are drawn there.
          const led = feed && lead && performance.now() - lead.at < LEAD_MS;
          if (composing && !camera.enabled) stopEffect();
          else if (!composing && camera.enabled) watch(frame);   // gestures are always looked for in the plain camera picture
          else if (composing && !led) out = await draw(frame, true);
          if (led) {
            // Meet's reader gets the plain camera; this track shows the finished picture, so a preview playing it matches the call.
            if (lead.latest) out = new VideoFrame(lead.latest, { timestamp: frame.timestamp, duration: frame.duration ?? undefined });
            forFeed = out === frame ? frame.clone() : frame;
          } else if (feed) {
            forFeed = out.clone();
          }
          if (forFeed && feed) feed.writer.write(forFeed).catch(() => forFeed.close());
          else forFeed?.close();   // the camera went off while this frame was being drawn
        } catch (error) {
          fail(error);
          stopEffect();
        }
        controller.enqueue(out);
      },
    });

    state.liveCameras++;
    let released = false;
    const owner = {
      camera,
      holders: new Set(),
      // The track a frame reader made by the page is given in place of this one. It carries the plain
      // camera while effects are drawn behind Meet's processing, and this track's frames otherwise.
      feed() {
        if (released) return null;
        if (!feed) {
          const track = new Generator({ kind: 'video' });
          feed = { track, writer: track.writable.getWriter() };
          feeds++;
        }
        return feed.track;
      },
      release: () => { if (!released) { gone(); nativeStop.call(camera); } },
    };
    // The camera is off: the page's reader must see its frames end, as it would on the track it asked for.
    const gone = () => {
      released = true;
      state.liveCameras--;
      stopEffect();
      if (!feed) return;
      feeds--;
      feed.writer.close().catch(() => {});
      nativeStop.call(feed.track);
      feed = null;
    };
    // The camera ended by itself (unplugged, taken away): every copy the page holds ends, and is told so.
    const endForPage = () => {
      for (const track of owner.holders) { nativeStop.call(track); track.dispatchEvent(new Event('ended')); }
      owner.holders.clear();
    };
    camera.addEventListener('ended', () => { if (!released) gone(); endForPage(); });
    for (const type of ['mute', 'unmute']) {
      camera.addEventListener(type, () => { for (const track of owner.holders) track.dispatchEvent(new Event(type)); });
    }

    processor.readable.pipeThrough(transform).pipeTo(output.writable).catch((error) => {
      if (released) return;   // the page stopped the camera: the pipe closing is expected
      // The pipe broke while the camera was on. A frozen picture would be worse than none:
      // end the track so the page shows the camera as off and the user can turn it on again.
      fail(error);
      owner.release();
      endForPage();
    });
    return adopt(output, owner);
  }

  // A video track the page makes itself, which is how Meet makes the one it sends. The page keeps its
  // track, but what it writes goes to a hidden track first and passes through here on the way.
  // Frames that turn out to be the camera's get the running effect; any other track's frames
  // (a shared screen, say) go straight on.
  function follow(made) {
    const hidden = new Generator({ kind: 'video' });
    const frames = new Processor({ track: hidden, maxBufferSize: 2 }).readable;
    const stage = { at: 0, latest: null };
    const forget = () => { stage.latest?.close(); stage.latest = null; };
    let carriesCamera = false, hits = 0, misses = 0;
    const transform = new TransformStream({
      async transform(frame, controller) {
        let out = frame;
        try {
          if (!carriesCamera && fromCamera(frame.timestamp)) {
            if (++hits === HITS_NEEDED) { carriesCamera = true; state.cameraPageTracks++; }
          } else if (!carriesCamera) {
            state.unmatchedFrames++;
            if (++misses === HITS_WITHIN) hits = misses = 0;
          }
          // Only while the page reads the camera through a feed: otherwise the picture arriving here already has the effect.
          if (carriesCamera && feeds) {
            lead = stage;
            stage.at = performance.now();
            if (composing) out = await draw(frame, false);
            forget();
            if (out !== frame) stage.latest = out.clone();
          }
        } catch (error) {
          fail(error);
          stopEffect();
        }
        controller.enqueue(out);
      },
    });
    const real = made.writable;
    Object.defineProperty(made, 'writable', { value: hidden.writable, configurable: true });
    state.pageTracks++;
    frames.pipeThrough(transform).pipeTo(real).catch(() => {}).then(() => {
      forget();
      if (lead === stage) lead = null;
      nativeStop.call(hidden);
    });
  }

  // A reader the page makes on one of our tracks reads the feed; a video track the page makes is followed.
  // Either falls back to the browser's own behaviour on any error.
  window.MediaStreamTrackProcessor = new Proxy(Processor, {
    construct(target, args, newTarget) {
      let [init] = args;
      try {
        const track = owners.get(init?.track)?.feed();
        if (track) init = { ...init, track };
      } catch (error) {
        fail(error);
        [init] = args;
      }
      return Reflect.construct(target, [init, ...args.slice(1)], newTarget);
    },
  });
  window.MediaStreamTrackGenerator = new Proxy(Generator, {
    construct(target, args, newTarget) {
      const made = Reflect.construct(target, args, newTarget);
      try { if (made.kind === 'video') follow(made); } catch (error) { fail(error); }
      return made;
    },
  });

  const getUserMedia = devices.getUserMedia.bind(devices);
  devices.getUserMedia = async (constraints) => {
    const stream = await getUserMedia(constraints);
    try {
      const [camera] = stream.getVideoTracks();
      if (!camera) return stream;
      send({ memecam: 'hello' });
      return new MediaStream([wrap(camera), ...stream.getAudioTracks()]);
    } catch (error) {
      fail(error);
      return stream;
    }
  };

  // Kill switch that works while Meet has focus: Alt+Shift+X ends the running effect.
  addEventListener('keydown', (event) => {
    if (event.altKey && event.shiftKey && event.code === 'KeyX') send({ memecam: 'stop' });
  }, true);
})();
