const card = document.querySelector(".card");
const closed = document.querySelector(".closed");
const opened = document.querySelector(".opened");
const openButton = document.querySelector(".open-button");
const repeatButton = document.querySelector(".repeat");
const title = document.querySelector("#greeting-title");
const year = document.querySelector(".year");
const digits = [...year.querySelectorAll(".year-digit")];
const digitPoses = [
  { anchor: [380.41, 154.6], shift: 0.6, lift: 3.2, tilt: 5.2 },
  { anchor: [416.077, 142], shift: 0, lift: 3.7, tilt: 5.8 },
  { anchor: [454.488, 161.5], shift: 0, lift: 3.6, tilt: 5.5 },
  { anchor: [463, 194.642], shift: 0.5, rise: 1.6, lift: 1.1, tilt: 5 }
];
const brand = document.querySelector(".brand");
const wish = document.querySelector(".wish");
const originalWish = wish.querySelector(".wish-original");
const wishCopy = wish.querySelector(".wish-copy");
const stage = document.querySelector(".cracker-stage");
const caption = document.querySelector(".open-caption");
const rain = document.querySelector(".confetti");
const flash = document.querySelector(".flash");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const whole = document.querySelector(".whole");
const halves = [document.querySelector(".split-left"), document.querySelector(".split-right")];
const fragments = halves.map((canvas, index) => ({
  canvas, wing: canvas.parentElement, side: index ? 1 : -1,
  x: 0, y: 0, angle: 0, vx: 0, vy: 0, spin: 0,
  pushX: 0, pushY: 0, pushSpin: 0, touched: false, lastHit: -Infinity, lastStep: 0,
  minX: 0, maxX: 0, maxY: 0
}));
const lastBrush = { id: null, x: 0, y: 0, time: 0 };
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const camera = { yaw: -.30, turn: .23, roll: -.42, stretch: 1, pinch: 0 };
const breakaway = { amount: 0 };
const pointerTilt = { x: 0, y: 0 };
let audio;
let sceneFrame = 0;
let lastRender = -Infinity;
let editions = 0;

function updatePearlMotion() {
  for (const image of document.querySelectorAll(".cracker, .half")) {
    const source = image.getAttribute("src").split("#")[0];
    const variant = reducedMotion.matches ? source + "#still" : source;
    if (image.getAttribute("src") !== variant) image.setAttribute("src", variant);
  }
  requestScene();
}

function requestScene() {
  if (!sceneFrame) sceneFrame = requestAnimationFrame(renderScene);
}

function renderScene(now) {
  sceneFrame = 0;
  if (typeof ToonCracker === "undefined") return;
  const still = reducedMotion.matches;
  const seconds = still ? 1 : now / 1000;
  const state = card.dataset.state;
  const fragmentsMoving = state === "opened" && fragments.some(isFragmentMoving);
  const frameDelay = state === "pulling" || breakaway.amount > .01 || fragmentsMoving ? 15 : state === "closed" ? 27 : 36;
  if (now - lastRender < frameDelay && !still) {
    requestScene();
    return;
  }
  lastRender = now;

  function draw(canvas, half, pose) {
    canvas.hidden = false;
    canvas.parentElement.classList.toggle("rendered", ToonCracker.draw(canvas, half, { ...pose, seconds }));
  }

  if (state === "opened" || state === "discarding") {
    const kick = breakaway.amount;
    for (const fragment of fragments) {
      if (!still && state === "opened") glideFragment(fragment, now);
      const { side, angle } = fragment;
      draw(fragment.canvas, side, {
        yaw: (side < 0 ? .44 - .74 * kick : -.40 + .68 * kick) + angle * .27,
        turn: (side < 0 ? .52 + 1.8 * kick : -.32 - 1.65 * kick) + angle * .36,
        roll: fragmentRoll(side, kick, angle), stretch: 1, pinch: 0
      });
    }
  } else {
    const idle = state === "closed" && !still;
    draw(whole, 0, { ...camera,
      yaw: camera.yaw + (idle ? .15 * Math.sin(seconds * 1.23) + pointerTilt.x * .2 : 0),
      turn: camera.turn + (idle ? .22 * Math.sin(seconds * 1.38) + pointerTilt.y * .24 : 0),
      roll: camera.roll + (idle ? .035 * Math.sin(seconds * .8) : 0) });
  }
  if (!still) requestScene();
}

function fragmentRoll(side, kick, angle) {
  return (side < 0 ? -.50 + .66 * kick : -.48 - .60 * kick) + angle;
}

function setFragmentBounds() {
  for (const fragment of fragments) {
    const bounds = fragment.wing.getBoundingClientRect();
    const travel = Math.min(115, bounds.width * .28);
    const margin = bounds.width * .07;
    fragment.minX = -clamp(bounds.left - fragment.x + margin, 0, travel);
    fragment.maxX = clamp(innerWidth - bounds.right + fragment.x + margin, 0, travel);
    fragment.maxY = Math.min(86, bounds.height * .24);
    fragment.x = clamp(fragment.x, fragment.minX, fragment.maxX);
    fragment.y = clamp(fragment.y, -fragment.maxY, fragment.maxY);
    placeFragment(fragment);
  }
}

function placeFragment(fragment) {
  fragment.wing.style.transform = fragment.x || fragment.y
    ? `translate3d(${fragment.x.toFixed(2)}px,${fragment.y.toFixed(2)}px,0)` : "";
}

function resetFragments() {
  lastBrush.id = null;
  for (const fragment of fragments) {
    Object.assign(fragment, {
      x: 0, y: 0, angle: 0, vx: 0, vy: 0, spin: 0,
      pushX: 0, pushY: 0, pushSpin: 0, touched: false, lastHit: -Infinity, lastStep: 0
    });
    placeFragment(fragment);
  }
}

function isFragmentMoving(fragment) {
  return fragment.vx || fragment.vy || fragment.spin || fragment.pushX || fragment.pushY || fragment.pushSpin;
}

function advanceWithin(value, velocity, min, max, dt, buffer) {
  const room = velocity > 0 ? max - value : value - min;
  return clamp(value + velocity * dt * clamp(room / buffer, 0, 1), min, max);
}

function glideFragment(fragment, now) {
  if (!isFragmentMoving(fragment)) return;
  const dt = clamp((now - fragment.lastStep) / 1000, 0, .033);
  fragment.lastStep = now;
  const release = Math.exp(-10 * dt);
  const impulse = 1 - release;
  const drag = Math.exp(-4.4 * dt);

  fragment.vx = (fragment.vx + fragment.pushX * impulse) * drag;
  fragment.vy = (fragment.vy + fragment.pushY * impulse) * drag;
  fragment.spin = (fragment.spin + fragment.pushSpin * impulse) * Math.exp(-5.1 * dt);
  fragment.pushX *= release;
  fragment.pushY *= release;
  fragment.pushSpin *= release;

  fragment.x = advanceWithin(fragment.x, fragment.vx, fragment.minX, fragment.maxX, dt, 18);
  fragment.y = advanceWithin(fragment.y, fragment.vy, -fragment.maxY, fragment.maxY, dt, 15);
  fragment.angle = advanceWithin(fragment.angle, fragment.spin, -.36, .36, dt, .085);

  if (Math.abs(fragment.vx) < .55) fragment.vx = 0;
  if (Math.abs(fragment.vy) < .55) fragment.vy = 0;
  if (Math.abs(fragment.spin) < .009) fragment.spin = 0;
  if (Math.abs(fragment.pushX) < .50) fragment.pushX = 0;
  if (Math.abs(fragment.pushY) < .50) fragment.pushY = 0;
  if (Math.abs(fragment.pushSpin) < .008) fragment.pushSpin = 0;
  placeFragment(fragment);
}

function hitFragment(fragment, x, y, fromX, fromY) {
  const box = fragment.canvas.getBoundingClientRect();
  const scale = Math.min(box.width / 3.75, box.height / 2.85);
  if (!scale) return null;
  const angle = fragmentRoll(fragment.side, breakaway.amount, fragment.angle);
  const ux = Math.cos(angle), uy = Math.sin(angle);
  const cx = box.left + box.width / 2, cy = box.top + box.height / 2;
  const radius = scale * .73;
  const travel = Math.hypot(x - fromX, y - fromY);
  const steps = clamp(Math.ceil(travel / (radius * .54)), 1, 36);

  // Approximate the paper tube by a capsule and sweep the input through it.
  for (let i = steps; i >= 0; i--) {
    const px = fromX + (x - fromX) * i / steps - cx;
    const py = fromY + (y - fromY) * i / steps - cy;
    const along = clamp(px * ux + py * uy, -scale * 1.10, scale * 1.10);
    if (Math.hypot(px - along * ux, py - along * uy) <= radius) {
      return { px, py, radius, atPointer: i === steps };
    }
  }
  return null;
}

function brushFragments(event) {
  if (card.dataset.state !== "opened" || opened.inert || reducedMotion.matches || !event.isPrimary) return;
  const now = event.timeStamp;
  const x = event.clientX, y = event.clientY;
  const down = event.type === "pointerdown";
  const tracking = !down && lastBrush.id === event.pointerId && now - lastBrush.time < 145;
  const fromX = tracking ? lastBrush.x : x;
  const fromY = tracking ? lastBrush.y : y;
  const dx = x - fromX, dy = y - fromY;
  const distance = Math.hypot(dx, dy);
  const interval = tracking ? Math.max(12, now - lastBrush.time) : 18;
  Object.assign(lastBrush, { id: event.pointerId, x, y, time: now });
  if (event.target.closest?.("button") || (event.pointerType === "touch" && !down && !event.buttons)) return;
  if (tracking && distance < 1.5) return;

  for (const fragment of fragments) {
    const wasTouched = fragment.touched;
    const hit = hitFragment(fragment, x, y, fromX, fromY);
    fragment.touched = Boolean(hit?.atPointer);
    if (!hit || (!down && wasTouched) || now - fragment.lastHit < 148) continue;
    if (!isFragmentMoving(fragment)) fragment.lastStep = performance.now();
    fragment.lastHit = now;
    const direction = distance > 1.5 ? Math.atan2(dy, dx)
      : Math.atan2(hit.py - 11, hit.px || fragment.side);
    const ux = Math.cos(direction), uy = Math.sin(direction);
    const force = distance > 1.5 ? clamp(distance * 540 / interval, 118, 258) : 142;
    fragment.pushX = clamp(fragment.pushX + ux * force, -295, 295);
    fragment.pushY = clamp(fragment.pushY + uy * force, -268, 268);
    const torque = (hit.px * uy - hit.py * ux) / hit.radius;
    fragment.pushSpin = clamp(fragment.pushSpin + torque * force * .006 + fragment.side * .28, -1.64, 1.64);
    requestScene();
  }
}

addEventListener("pointermove", brushFragments, { passive: true });
addEventListener("pointerdown", brushFragments, { passive: true });
for (const name of ["pointerup", "pointercancel"]) {
  addEventListener(name, event => {
    if (event.pointerType === "touch") clearBrush();
  }, { passive: true });
}

function clearBrush() {
  lastBrush.id = null;
  for (const fragment of fragments) fragment.touched = false;
}

document.documentElement.addEventListener("pointerleave", event => {
  if (event.pointerType !== "touch") clearBrush();
});

openButton.addEventListener("pointermove", event => {
  if (event.pointerType === "touch") return;
  const box = openButton.getBoundingClientRect();
  pointerTilt.x = (event.clientX - box.left) / box.width * 2 - 1;
  pointerTilt.y = (event.clientY - box.top) / box.height * 2 - 1;
});
openButton.addEventListener("pointerleave", () => { pointerTilt.x = pointerTilt.y = 0; });

openButton.addEventListener("click", () => {
  if (card.dataset.state !== "closed") return;
  card.dataset.state = "pulling";
  armAudio();

  if (reducedMotion.matches || !window.gsap) {
    playPop();
    reveal(false);
    return;
  }

  const timeline = gsap.timeline();
  timeline
    .to(camera, { yaw: -.46, turn: -.25, roll: -.32, stretch: .95, pinch: -.095, duration: .19, ease: "sine.out" })
    .to(camera, { yaw: -.10, turn: .78, roll: -.43, stretch: 1.24, pinch: .58, duration: .60, ease: "power2.in" })
    .to(camera, { yaw: .09, turn: 1.22, roll: -.44, stretch: 1.35, pinch: .71, duration: .09, ease: "power1.in" })
    .call(() => {
      flash.hidden = false;
      playPop();
      reveal(true);
      flash.animate([
        { opacity: 1, offset: 0 },
        { opacity: 1, offset: .10, easing: "cubic-bezier(.19,.62,.32,1)" },
        { opacity: 0, offset: 1 }
      ], { duration: 440 }).onfinish = () => {
        flash.hidden = true;
        opened.inert = false;
        title.focus({ preventScroll: true });
      };
    });
});

repeatButton.addEventListener("click", () => {
  if (card.dataset.state !== "opened" || opened.inert) return;
  if (reducedMotion.matches || !window.gsap) {
    returnToCover(false);
    return;
  }

  card.dataset.state = "discarding";
  opened.inert = true;
  const objects = [repeatButton, wish, ...fragments.map(piece => piece.wing), year, title];
  const distance = window.innerHeight + 130;
  const departure = confetti.beginDeparture();
  gsap.timeline({ onComplete: () => returnToCover(!reducedMotion.matches, objects) })
    .to(objects, {
      y: distance,
      rotation: i => [4, -5, -12, 12, 6, -4][i],
      duration: .62, stagger: .026, ease: "power2.in"
    })
    .to(departure, { progress: 1, duration: .76, ease: "none" }, 0);
});

function returnToCover(animated, fallen = []) {
  const logoBefore = animated ? brand.getBoundingClientRect() : null;
  opened.hidden = true;
  closed.hidden = false;
  closed.inert = animated;
  card.dataset.state = animated ? "arriving" : "closed";
  Object.assign(camera, { yaw: -.30, turn: .23, roll: -.42, stretch: 1, pinch: 0 });
  Object.assign(pointerTilt, { x: 0, y: 0 });
  breakaway.amount = 0;
  openButton.setAttribute("aria-expanded", "false");
  confetti.clear();
  if (fallen.length) gsap.set(fallen, { clearProps: "transform" });
  resetFragments();
  requestScene();
  if (!animated) {
    openButton.focus({ preventScroll: true });
    return;
  }

  const logoAfter = brand.getBoundingClientRect();
  const dropFrom = -stage.getBoundingClientRect().bottom - 32;
  gsap.set(stage, { y: dropFrom });
  gsap.set(caption, { autoAlpha: 0, y: 8 });
  gsap.timeline({
    onComplete: () => {
      gsap.set([brand, stage, caption], { clearProps: "transform,transformOrigin,opacity,visibility" });
      card.dataset.state = "closed";
      closed.inert = false;
      openButton.focus({ preventScroll: true });
    }
  })
    .fromTo(brand, {
      y: logoBefore.top - logoAfter.top, scale: logoBefore.width / logoAfter.width,
      transformOrigin: "center top"
    }, { y: 0, scale: 1, duration: .55, ease: "power3.inOut" }, 0)
    .to(stage, { y: 7, duration: .68, ease: "power2.in" }, .09)
    .to(stage, { y: 0, duration: .18, ease: "power2.out" })
    .to(caption, { autoAlpha: 1, y: 0, duration: .25, ease: "power2.out" }, .75);
}

function showEdition() {
  const first = editions === 0;
  originalWish.hidden = !first;
  wishCopy.hidden = first;
  wishCopy.textContent = first ? "" : coffeeWishes[(editions - 1) % coffeeWishes.length];

  const vary = amount => (2 * Math.random() - 1) * amount;
  for (const [i, digit] of digits.entries()) {
    const { anchor: [x, y], shift, rise = 0, lift, tilt } = digitPoses[i];
    const dx = (shift + vary(1)).toFixed(3);
    const dy = (rise + vary(lift)).toFixed(3);
    const angle = vary(tilt).toFixed(3);
    digit.setAttribute("transform", `translate(${dx} ${dy}) rotate(${angle} ${x} ${y})`);
  }
  editions++;
}

function reveal(animated) {
  closed.hidden = true;
  showEdition();
  opened.hidden = false;
  opened.inert = animated;
  openButton.setAttribute("aria-expanded", "true");
  card.dataset.state = "opened";
  setFragmentBounds();
  breakaway.amount = animated ? 1 : 0;
  if (animated) {
    gsap.to(breakaway, { amount: 0, duration: .84, ease: "power3.out" });
    gsap.from(".wing-left .toon, .wing-left .half", {
      xPercent: 33, yPercent: -19, duration: .78, ease: "expo.out", clearProps: "transform"
    });
    gsap.from(".wing-right .toon, .wing-right .half", {
      xPercent: -33, yPercent: 19, duration: .78, ease: "expo.out", clearProps: "transform"
    });
  }
  confetti.start(animated, true);
  requestScene();
  if (!animated) title.focus({ preventScroll: true });
}

function armAudio() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  try {
    audio ??= new Audio();
    if (audio.state !== "running") audio.resume().catch(() => {});
  } catch {
    // The animation also works with audio unavailable.
  }
}

function playPop() {
  if (!audio || audio.state !== "running") return;
  const now = audio.currentTime;
  const noise = audio.createBuffer(1, Math.round(audio.sampleRate * .19), audio.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    const t = i / audio.sampleRate;
    samples[i] = (2 * Math.random() - 1) * (1 - Math.exp(-t * 710)) * Math.exp(-t * 28);
  }
  const paper = audio.createBufferSource();
  const damp = audio.createBiquadFilter();
  const paperLevel = audio.createGain();
  paper.buffer = noise;
  damp.type = "lowpass";
  damp.frequency.setValueAtTime(810, now);
  damp.frequency.exponentialRampToValueAtTime(270, now + .13);
  damp.Q.value = .55;
  paperLevel.gain.value = .22;

  const body = audio.createOscillator();
  const level = audio.createGain();
  body.type = "sine";
  body.frequency.setValueAtTime(133, now);
  body.frequency.exponentialRampToValueAtTime(62, now + .14);
  level.gain.setValueAtTime(.001, now);
  level.gain.linearRampToValueAtTime(.49, now + .008);
  level.gain.exponentialRampToValueAtTime(.001, now + .225);
  paper.connect(damp).connect(paperLevel).connect(audio.destination);
  body.connect(level).connect(audio.destination);
  paper.start(now);
  body.start(now);
  body.stop(now + .23);
}

const silverStops = ["#a3aabc", "#e3e7ed", "#c6ccda", "#f1f3f6", "#a7afc1", "#d6dbe6"];
const silverOffsets = [0, .20, .38, .57, .76, 1];
const pearlStops = ["#aeb8d400", "#aeb8d4cc", "#d6d7f0f0", "#f2e4f1f7", "#fff8ed", "#d9f0eef0", "#b4cbe0d1", "#b4cbe000"];
const pearlOffsets = [0, .19, .34, .48, .57, .68, .81, 1];

function paintSilver(context, mask, width, height, time) {
  context.clearRect(0, 0, width, height);
  context.drawImage(mask, 0, 0, width, height);
  context.globalCompositeOperation = "source-in";
  const body = context.createLinearGradient(width * .12, height * .04, width * .77, height);
  silverStops.forEach((color, i) => body.addColorStop(silverOffsets[i], color));
  context.fillStyle = body;
  context.fillRect(0, 0, width, height);

  const phase = reducedMotion.matches ? .4 : Math.min(time % 6.4 / (6.4 * .78), 1);
  const band = width * (-.44 + phase * 1.77);
  context.globalCompositeOperation = "source-atop";
  const pearl = context.createLinearGradient(band, height * .68, band + width * .62, height * .33);
  pearlStops.forEach((color, i) => pearl.addColorStop(pearlOffsets[i], color));
  context.fillStyle = pearl;
  context.fillRect(band, 0, width * .62, height);
  context.globalCompositeOperation = "source-over";
}

function makeConfetti(canvas, flashCanvas) {
  const context = canvas.getContext("2d");
  const flashContext = flashCanvas.getContext("2d");
  const sprites = Array.from({ length: 9 }, (_, i) => {
    const image = new Image();
    image.src = `./confetti-${i}.svg`;
    image.addEventListener("load", () => { if (active && !animated) wake(); });
    return image;
  });
  const silverSprites = new Map([2, 6].map(index => {
    const texture = document.createElement("canvas");
    texture.width = texture.height = 112;
    return [sprites[index], texture];
  }));
  const pointer = { x: 0, y: 0, fromX: 0, fromY: 0, sweepUntil: 0, expires: 0, touchId: null };
  const range = (min, max) => min + Math.random() * (max - min);
  const limit = (v, min, max) => Math.min(max, Math.max(min, v));
  const pieces = [];
  let impactPieces = [], flashShapes = [];
  let departure = null;
  let explodedAt = 0;
  let width = 0, height = 0, frame = 0, previous = 0, budget = 0;
  let active = false, animated = false;
  let lastShimmer = -Infinity;

  function resize() {
    if (!active) return;
    const nextWidth = canvas.clientWidth, nextHeight = canvas.clientHeight;
    if (!nextWidth || !nextHeight) return;
    if (width && height && (width !== nextWidth || height !== nextHeight)) {
      for (const piece of pieces) {
        piece.x *= nextWidth / width;
        piece.y *= nextHeight / height;
        piece.speed *= nextHeight / height;
        if (piece.landY !== null) piece.landY *= nextHeight / height;
      }
    }
    width = nextWidth;
    height = nextHeight;
    updateTouchField();
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (flashContext && !flashCanvas.hidden) sizeFlash(ratio);
    wake();
  }

  function updateTouchField() {
    const fits = card.scrollHeight <= height + 1;
    const unzoomed = (window.visualViewport?.scale ?? 1) <= 1.01;
    card.toggleAttribute("data-touch-field", active && animated && fits && unzoomed);
  }

  function sizeFlash(ratio) {
    flashCanvas.width = Math.round(width * ratio);
    flashCanvas.height = Math.round(height * ratio);
    flashContext.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  function seedExplosion() {
    explodedAt = performance.now();
    const narrow = width < height;
    const columns = narrow ? 4 : 6;
    const rows = narrow ? 6 : 4;
    const flashOrder = [3, 5, 1, 8, 4, 7, 5, 2, 0];
    flashShapes = Array.from({ length: columns * rows }, (_, i) => {
      const slot = (i + Math.floor(range(0, 4))) % flashOrder.length;
      const shape = flashOrder[slot];
      return {
        sprite: sprites[shape],
        x: (i % columns + range(-.14, 1.14)) / columns,
        y: (Math.floor(i / columns) + range(-.12, 1.12)) / rows,
        size: [3, 4, 5, 7, 8].includes(shape) ? range(.30, .58) : range(.16, .37),
        angle: range(0, Math.PI * 2),
        turn: range(-.56, .56)
      };
    });

    const contacts = narrow
      ? [[.08,.12], [.92,.19], [.07,.43], [.93,.56], [.12,.78], [.86,.90]]
      : [[.11,.12], [.36,.07], [.85,.12], [.93,.37], [.08,.56], [.21,.86], [.81,.87], [.94,.71]];
    const paper = [5, 8, 4, 0, 6, 3, 7, 2];
    const sizes = narrow ? [.058, .139, .094, .061, .167, .111] : [.064, .179, .108, .058, .132, .154, .090, .122];
    impactPieces = contacts.map(([x, y], i) => ({
      sprite: sprites[paper[i]],
      x: x + range(-.031, .031),
      y: y + range(-.04, .04),
      delay: range(.025, .14),
      flight: range(.19, .32),
      hold: range(2.8, 4.8),
      size: sizes[i] * range(.90, 1.10),
      angle: range(-Math.PI, Math.PI),
      spin: range(-3.2, 3.2),
      slip: (i % 2 ? 1 : -1) * range(.04, .09)
    }));
  }

  function drawShape(target, sprite, x, y, size, angle, squash = 1) {
    if (!sprite.complete || !sprite.naturalWidth) return;
    const scale = size / Math.max(sprite.naturalWidth, sprite.naturalHeight);
    const w = sprite.naturalWidth * scale;
    const h = sprite.naturalHeight * scale * squash;
    target.save();
    target.translate(x, y);
    target.rotate(angle);
    const texture = target === context ? silverSprites.get(sprite) : null;
    target.drawImage(texture || sprite, -w / 2, -h / 2, w, h);
    target.restore();
  }

  function paintFlash(elapsed) {
    if (!flashContext || flashCanvas.hidden) return;
    const phase = limit(elapsed / .44, 0, 1);
    const scale = Math.min(width, height);
    flashContext.clearRect(0, 0, width, height);
    for (const shape of flashShapes) {
      const x = width * (shape.x + (shape.x - .5) * phase * .42);
      const y = height * (shape.y + (shape.y - .48) * phase * .35);
      drawShape(flashContext, shape.sprite, x, y,
        shape.size * scale * (.94 + .30 * phase), shape.angle + shape.turn * phase);
    }
    // Preserve the artwork silhouettes and their open spaces when turning the print white.
    flashContext.globalCompositeOperation = "source-in";
    flashContext.fillStyle = "#fff";
    flashContext.fillRect(0, 0, width, height);
    flashContext.globalCompositeOperation = "source-over";
  }

  function paintImpacts(elapsed) {
    const scale = Math.min(width, height);
    for (let i = impactPieces.length - 1; i >= 0; i--) {
      const piece = impactPieces[i];
      const age = elapsed - piece.delay;
      if (age < 0) continue;
      const approach = limit(age / piece.flight, 0, 1);
      const travel = 1 - (1 - approach) ** 2.45;
      const pressed = age - piece.flight;
      const drop = Math.max(0, pressed - piece.hold);
      if (drop >= 1.22) {
        impactPieces.splice(i, 1);
        continue;
      }

      const x = width * (.50 + (piece.x - .50) * travel + piece.slip * drop * drop);
      const y = height * (.47 + (piece.y - .47) * travel + .24 * drop * drop)
        + departureDistance(piece.angle);
      const bump = pressed < 0 ? 0 : Math.exp(-pressed * 34) * Math.cos(pressed * 38);
      const size = piece.size * scale * (.17 + .83 * approach ** 1.69) * (1 + bump * .09);
      context.save();
      context.globalAlpha = (.36 + .61 * approach) * (1 - (drop / 1.22) ** 1.5);
      if (pressed >= 0) {
        context.shadowColor = "#080d28b8";
        context.shadowBlur = 3 + drop * 3;
        context.shadowOffsetX = 1;
        context.shadowOffsetY = 2.5;
      }
      drawShape(context, piece.sprite, x, y, size,
        piece.angle + piece.spin * (approach - 1 + drop * .55 + (departure?.progress ?? 0) * .5),
        1 - .20 * bump - .18 * drop);
      context.restore();
    }
  }

  function addPiece(x, y, { burst = false, still = false, willLand = false } = {}) {
    const compact = width < 600 || height < 500;
    const depth = range(0, 1);
    const fallDistance = willLand && !still ? height * range(.12, .23) : 0;
    pieces.push({
      sprite: sprites[Math.floor(Math.random() * sprites.length)],
      x, y: y - fallDistance, depth,
      age: still ? 4 : burst ? -range(.02, .38) : 0,
      speed: willLand ? fallDistance / range(1.05, 2.45) : height * range(.092, .19) * (1.13 - depth * .23),
      vx: burst ? (x - width / 2) * range(.09, .16) : range(-14, 14),
      vy: burst ? range(-18, 30) : 0,
      size: range(compact ? 8 : 10, compact ? 23 : 29),
      alpha: range(.34, .77),
      angle: range(0, Math.PI * 2),
      spin: range(-1.85, 1.85),
      phase: range(0, Math.PI * 2),
      flutter: range(1.7, 3.5),
      landY: willLand && !still ? y : null,
      resting: still
    });
  }

  function start(animate, explosion = false) {
    if (!context) return;
    active = true;
    animated = animate;
    budget = 0;
    previous = 0;
    lastShimmer = -Infinity;
    pieces.length = 0;
    impactPieces = [];
    flashShapes = [];
    pointer.expires = 0;
    pointer.touchId = null;
    canvas.hidden = false;
    resize();
    if (animate && explosion) {
      seedExplosion();
      paintFlash(0);
    }
    const columns = width < 600 ? 6 : 10;
    const rows = width < 600 ? 6 : 7;
    // The opening fills the whole viewport. Random offsets keep the initial scatter irregular.
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < columns; col++) {
        const x = width * (col + range(.07, .93)) / columns;
        const y = height * (row + range(.07, .93)) / rows;
        const willLand = (row + col * 2) % 5 < 2;
        addPiece(x, y, { burst: animate, still: !animate, willLand });
      }
    }
  }

  function nudge(event) {
    if (!active || !animated || departure) return;
    if (event.pointerType === "touch") {
      if (!event.isPrimary) return;
      if (event.type === "pointerdown") pointer.touchId = event.pointerId;
      if (pointer.touchId !== event.pointerId) return;
    }
    const now = performance.now();
    const continued = event.type === "pointermove" && now < pointer.expires;
    pointer.fromX = continued ? pointer.x : event.clientX;
    pointer.fromY = continued ? pointer.y : event.clientY;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.sweepUntil = now + 65;
    pointer.expires = Infinity;
  }

  function releasePointer(event) {
    if (pointer.touchId !== event.pointerId) return;
    pointer.touchId = null;
    pointer.expires = event.type === "pointercancel" ? 0 : performance.now() + 300;
  }

  function wake() {
    if (!frame) frame = requestAnimationFrame(tick);
  }

  function seedRain(dt) {
    // Layer a gentle top shower with a few flakes entering the view at camera depth.
    const perSecond = limit(width / 110 + 5, 9, 20);
    budget += dt * perSecond;
    while (budget >= 1) {
      const nearCamera = Math.random() < .20;
      addPiece(range(0, width), nearCamera ? range(.05, .69) * height : -32);
      budget--;
    }
  }

  function repel(piece, dt, reach) {
    const dx = piece.x - reach.x, dy = piece.y - reach.y;
    const along = reach.squared
      ? limit((dx * reach.sx + dy * reach.sy) / reach.squared, 0, 1)
      : 0;
    const awayX = dx - along * reach.sx;
    const awayY = dy - along * reach.sy;
    const squared = awayX * awayX + awayY * awayY;
    if (squared >= reach.radius * reach.radius) return;
    const distance = Math.sqrt(squared);
    const acceleration = piece.resting ? 3870 : 3060;
    const force = (1 - distance / reach.radius) ** 1.45 * acceleration * dt;
    const angle = distance > .5 ? Math.atan2(awayY, awayX) : piece.angle;
    piece.vx += Math.cos(angle) * force;
    piece.vy += Math.sin(angle) * force;
  }

  function pointerReach(now) {
    if (!animated || departure || now >= pointer.expires) return null;
    const swept = now < pointer.sweepUntil;
    const sx = swept ? pointer.x - pointer.fromX : 0;
    const sy = swept ? pointer.y - pointer.fromY : 0;
    return {
      x: pointer.x - sx,
      y: pointer.y - sy,
      sx, sy,
      squared: sx * sx + sy * sy,
      radius: width < 600 ? 70 : 105
    };
  }

  function slide(piece, dt) {
    const drag = Math.exp(-5.4 * dt);
    piece.vx *= drag;
    piece.vy *= drag;
    if (Math.abs(piece.vx) + Math.abs(piece.vy) < .75) {
      piece.vx = piece.vy = 0;
      return;
    }
    const edge = piece.size * .32;
    const x = piece.x + piece.vx * dt;
    const y = piece.y + piece.vy * dt;
    piece.x = limit(x, edge, width - edge);
    piece.y = limit(y, edge, height - edge);
    if (x !== piece.x) piece.vx *= -.31;
    if (y !== piece.y) piece.vy *= -.31;
    piece.angle += (piece.vx + piece.vy * .35) * dt * .013;
  }

  function fall(piece, now, dt) {
    const sway = Math.sin(now / 580 + piece.phase) * (12 + 15 * piece.depth);
    const drag = Math.exp(-2.2 * dt);
    piece.vx *= drag;
    piece.vy *= drag;
    piece.x += (piece.vx + sway) * dt;
    piece.y += (piece.speed + piece.vy) * dt;
    piece.angle += piece.spin * dt;
    if (piece.x < -54) piece.x = width + 45;
    if (piece.x > width + 54) piece.x = -45;

    if (piece.landY !== null && piece.y >= piece.landY) {
      piece.resting = true;
      const edge = piece.size * .32;
      piece.x = limit(piece.x, edge, width - edge);
      piece.y = limit(piece.landY, edge, height - edge);
      piece.vy *= .34;
    }
  }

  function paint(piece, now) {
    const { sprite, age, depth } = piece;
    if (!sprite.complete || !sprite.naturalWidth) return;
    const closer = Math.exp(-age * .88);
    const scale = piece.size * (.72 + .26 * (1 - depth) + .77 * closer) /
      Math.max(sprite.naturalWidth, sprite.naturalHeight);
    const wobble = animated && !piece.resting
      ? .51 + .49 * Math.abs(Math.cos(now * .001 * piece.flutter + piece.phase))
      : .84 + .16 * Math.abs(Math.cos(piece.phase));
    const w = sprite.naturalWidth * scale * wobble;
    const h = sprite.naturalHeight * scale;
    const appear = limit(age / .35, 0, 1);
    const leave = piece.resting ? 1 : limit((height + 38 - piece.y) / 88, 0, 1);
    context.save();
    context.globalAlpha = (piece.alpha + .14 * closer) * appear * leave;
    context.translate(piece.x, piece.y + departureDistance(piece.phase));
    context.rotate(piece.angle + piece.spin * (departure?.progress ?? 0) * .5);
    context.drawImage(silverSprites.get(sprite) || sprite, -w / 2, -h / 2, w, h);
    context.restore();
  }

  function beginDeparture() {
    departure = { progress: 0, impactTime: (performance.now() - explodedAt) / 1000 };
    return departure;
  }

  function departureDistance(phase) {
    if (!departure) return 0;
    const delay = .08 + Math.sin(phase) * .08;
    const progress = Math.max(0, (departure.progress - delay) / (1 - delay));
    return (height * 1.25 + 96) * progress ** 2;
  }

  function tick(now) {
    frame = 0;
    if (!active || !width || !height) return;
    const dt = previous ? Math.min((now - previous) / 1000, .05) : 1 / 60;
    previous = now;
    if (animated && !departure) seedRain(dt);
    context.clearRect(0, 0, width, height);

    if (now - lastShimmer > 54) {
      for (const [image, texture] of silverSprites) {
        if (image.complete && image.naturalWidth) paintSilver(texture.getContext("2d"), image, texture.width, texture.height, now / 1000 + 1.65);
      }
      lastShimmer = now;
    }

    const reach = pointerReach(now);
    for (let i = pieces.length - 1; i >= 0; i--) {
      const piece = pieces[i];
      if (animated) {
        piece.age += dt;
        if (piece.age < 0) continue;
        if (reach) repel(piece, dt, reach);
        if (piece.resting) slide(piece, dt);
        else fall(piece, now, dt);
        if (!piece.resting && piece.y > height + 40) {
          pieces.splice(i, 1);
          continue;
        }
      }
      paint(piece, now);
    }
    if (animated) {
      const elapsed = (now - explodedAt) / 1000;
      paintFlash(elapsed);
      paintImpacts(departure?.impactTime ?? elapsed);
      wake();
    }
  }

  function clear() {
    active = false;
    departure = null;
    card.removeAttribute("data-touch-field");
    pieces.length = 0;
    impactPieces = [];
    flashShapes = [];
    pointer.expires = 0;
    pointer.touchId = null;
    cancelAnimationFrame(frame);
    frame = 0;
    canvas.hidden = true;
  }

  addEventListener("resize", resize);
  window.visualViewport?.addEventListener("resize", updateTouchField);
  addEventListener("pointermove", nudge, { passive: true });
  addEventListener("pointerdown", nudge, { passive: true });
  addEventListener("pointerup", releasePointer, { passive: true });
  addEventListener("pointercancel", releasePointer, { passive: true });
  document.documentElement.addEventListener("pointerleave", event => {
    if (event.pointerType !== "touch") pointer.expires = 0;
  });
  reducedMotion.addEventListener("change", () => { if (active && !departure) start(!reducedMotion.matches); });
  return { start, beginDeparture, clear };
}

const confetti = makeConfetti(rain, flash);
updatePearlMotion();
reducedMotion.addEventListener("change", updatePearlMotion);
addEventListener("resize", () => {
  if (!opened.hidden) setFragmentBounds();
  requestScene();
});

// Prepare each half before it is first needed, so the white burst can start on time.
if (typeof ToonCracker !== "undefined") {
  const deferModel = window.requestIdleCallback
    ? callback => window.requestIdleCallback(callback, { timeout: 900 })
    : callback => setTimeout(callback, 80);
  requestAnimationFrame(() => deferModel(() => {
    ToonCracker.prepare(halves[0], -1);
    deferModel(() => ToonCracker.prepare(halves[1], 1));
  }));
}
