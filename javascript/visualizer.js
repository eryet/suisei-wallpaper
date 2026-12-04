/* eslint-disable no-undef */
// MUSIC VISUALIZER: SUISEI'S LIVE UNDER THE STARS
// While music plays the scene is lit like one of her concerts (the levels come
// from audio.js). "Suisei" means comet (her fan mark is ☄️), "Hoshimachi" is
// "city of stars", and she sings that she is a star herself:
//   - SHE GLOWS: the line art itself lights up. Her figure pulses with the
//     kick drum, the planets and the comet get halos, and every beat runs
//     outward over the water's ripples as a wave of light, to the horizon,
//     whose rim lights up when it gets there. The star on her choker glints
//     on the beat, the crown on her beret with the highs.
//     (These are the glow layers of tools/make_glow.py over the art; the
//     script only sets how bright each one is.)
//   - STAGE LIGHT: a halo and rays of light behind her, and spotlights
//     sweeping the sky from beyond the horizon
//   - PENLIGHTS: a sea of them along the horizon, the way her fans wave theirs
//     at a concert. They swing from side to side with each beat and are
//     brighter where the music is: left channel on the left, right on the
//     right, low notes near her, high ones toward the edges. A haze of light
//     and thin rays rise behind them.
//   - THE COMET in the art streams: a straight ion tail that follows the
//     highs and a wide dust tail that follows the bass, with dust drifting off
//   - A METEOR SHOWER (her song "Ryuseigun"): shooting stars on the beats
//   - SUPERNOVA (her Budokan live "SuperNova"): when the beat comes back after
//     a break or a build-up, light blooms behind her, a wave of light rolls
//     out, and a great comet crosses the whole sky, shedding stardust
//   - the planets kick toward the viewer with the bass
// Positions are in the artwork's 1920x1080 pixels, placed the way the images
// are (object-fit: cover), so everything stays in place on any screen.

var MUSIC_EFFECTS = true; // setting: these effects on / off

// the same "random" numbers every time, so things stand in the same places
var seededRandom = (function () {
  var seed = 7;
  return function () {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
})();

// behind her (in artwork pixels)
var HEAD_X = 965;
var HEAD_Y = 320;
var BODY_Y = 520;

// the horizon: the top of the water in images/suisei_layer_2.png, roughly
// y = HORIZON_Y + HORIZON_DROP * ((x - 960) / 960)^2 (within 5 pixels; what
// stands on it starts a little lower, hidden behind the water's edge)
var HORIZON_Y = 868;
var HORIZON_DROP = 62;
var CURTAIN_STRANDS = 48; // columns of the haze, overlapping into one glow
var CURTAIN_HEIGHT = 330; // the tallest it grows, in artwork pixels
var HIDDEN_FROM = 700; // the horizon between these is behind her: not drawn
var HIDDEN_TO = 1220;

// thin rays of light in the haze, like an aurora's, at uneven places:
// { x, reach (height factor), speed and phase of their flicker }
var HORIZON_RAYS = [];
while (HORIZON_RAYS.length < 24) {
  var rayX = seededRandom() * 1920;
  if (rayX < HIDDEN_FROM || rayX > HIDDEN_TO) {
    HORIZON_RAYS.push({
      x: rayX,
      reach: 0.55 + seededRandom() * 0.7,
      speed: 1 + seededRandom() * 2.5,
      phase: seededRandom() * Math.PI * 2,
    });
  }
}

// the penlights: { x, length, lean (how far it swings), pace and phase of its
// own little wobble, jump (how much it hops with the kick), white (a few are) }
var PENLIGHTS = [];
while (PENLIGHTS.length < 110) {
  var penX = seededRandom() * 1920;
  if (penX < HIDDEN_FROM + 40 || penX > HIDDEN_TO + 10) {
    PENLIGHTS.push({
      x: penX,
      length: 24 + seededRandom() * 30,
      lean: 0.6 + seededRandom() * 0.7,
      pace: 2 + seededRandom() * 3,
      phase: seededRandom() * Math.PI * 2,
      jump: seededRandom(),
      white: seededRandom() < 0.16,
    });
  }
}

// stage spotlights standing beyond the horizon: where (artwork x), which way
// they lean (degrees from straight up), how fast and from where they sweep
var SPOTLIGHTS = [
  { x: 200, lean: 26, speed: 0.31, phase: 0 },
  { x: 520, lean: 11, speed: 0.43, phase: 2.1 },
  { x: 1400, lean: -11, speed: 0.37, phase: 4 },
  { x: 1720, lean: -26, speed: 0.29, phase: 1.2 },
];

// the comet in images/planet.png
var COMET_X = 752; // its head
var COMET_Y = 276;
var COMET_ANGLE = -25.4; // its tail points up and to the right, in degrees

var METEOR_GAP = 0.3; // at least this many seconds between shooting stars

// a supernova: a beat after this many seconds without one, where within
// NOVA_WINDOW s the bass gets NOVA_JUMP times louder (not adjusted to the
// volume) than its average over the last few seconds, and louder than
// NOVA_FLOOR; so a chord change in a quiet part isn't one
var NOVA_AFTER = 1.2;
var NOVA_WINDOW = 0.15;
var NOVA_JUMP = 2.5;
var NOVA_FLOOR = 0.06;
var NOVA_LIFE = 1.6; // seconds
var NOVA_REACH = 900; // how far its wave rolls out, in artwork pixels

// the great comet: with each supernova, and in a song that never stops for
// one, on a strong beat every GREAT_COMET_EVERY seconds
var GREAT_COMET_EVERY = 28;
var GREAT_COMET_SPEED = 1250; // artwork pixels a second
var GREAT_COMET_LIFE = 2.5; // seconds: from beyond the top right to beyond the left
// where it starts: from there its path runs over the top of the ringed
// planet, under the small dark one, behind her head and out on the left
var GREAT_COMET_FROM = [2100, -190];

var RIPPLE_STEP = 0.1; // seconds a beat's light takes from one ring of water to the next
var PLANET_KICK = 0.018; // planets grow by up to 1.8% with the bass

// the star on her choker and the crown on her beret (the flares sit on them)
var CHOKER_STAR = [967, 515];
var CROWN = [1045, 283];

var visualizer = {
  presence: 0, // 0..1, how much music is playing
  flash: 0, // 1 on a beat, fading fast
  mids: 0, // 0..1, smoothed level of the middle of the spectrum
  groove: 0, // 0..1, 1 while beats keep coming
  swing: 0, // -1..1, the penlights' side-to-side swing
  swingSide: 1, // the side they swing to next: flips on each beat
  sweep: 0, // the spotlights' clock, faster when the music is busy
  glint: 0, // the crown's glint, 1 when it starts, fading
  curtain: new Float32Array(CURTAIN_STRANDS), // smoothed levels, 0..1.4
  ripples: [], // beats running out over the water: { age, power }
  meteors: [], // { x, y, vx, vy, age, life, length, power }
  dust: [], // off the art's comet: { x, y, vx, vy, age, life, size }
  motes: [], // rising from the horizon: { x, y, vy, age, life, size, phase }
  stardust: [], // shed by the great comet: { x, y, vx, vy, age, life, size, phase }
  greatComet: null, // { x, y, vx, vy, age, life }
  sinceGreatComet: 0,
  sinceMeteor: 1,
  sinceBeat: 0,
  bassAverage: 0, // the bass's actual loudness over the last ~3 s
  novaWatch: 0, // seconds left to watch for a supernova after a beat
  novaBase: 0, // bassAverage when that beat came
  nova: -1, // seconds since the last supernova started, -1 = none
  dustOwed: 0, // particles still to send, so the rates are right at any fps
  motesOwed: 0,
  stardustOwed: 0,
  planetScale: 1,
  scene: document.getElementById("scene1"),
  planet: document.getElementById("planet"),
  sceneTransform: null, // what parallax.js set on the scene; the kick goes after it

  // the glow layers and flares over the art (index.html)
  layers: {
    boxes: Array.prototype.slice.call(document.querySelectorAll(".artspace")),
    figure: document.getElementById("glow-figure"),
    planets: document.getElementById("glow-planets"),
    rim: document.getElementById("glow-rim"),
    water: [1, 2, 3, 4].map(function (n) {
      return document.getElementById("glow-water" + n);
    }),
    star: document.getElementById("flare-star"),
    crown: document.getElementById("flare-crown"),
  },
  lit: false, // the glow layers are showing
  placedFor: "", // the screen size the glow layers were placed for

  update: function (dt) {
    this.flash *= Math.exp(-dt / 0.2);
    this.glint *= Math.exp(-dt / 0.25);
    this.sinceMeteor += dt;
    this.sinceBeat += dt;
    this.sinceGreatComet += dt;
    if (this.nova >= 0) {
      this.nova = this.nova + dt < NOVA_LIFE ? this.nova + dt : -1;
    }

    // how much music is playing: fades in quickly, out slowly
    var energy = 0,
      mids = 0;
    for (var b = 0; b < 64; b++) {
      energy += music.bands[b];
      if (b % 32 >= 6 && b % 32 < 20) {
        mids += music.bands[b];
      }
    }
    var target = Math.min(1, (energy / 64) * 3);
    this.presence +=
      (target - this.presence) *
      (1 - Math.exp(-(target > this.presence ? 2 : 0.6) * dt));
    this.mids += (mids / 28 - this.mids) * (1 - Math.exp(-6 * dt));
    this.sweep += dt * (0.5 + 1.5 * this.mids);

    if (music.beat) {
      // the beat is back after a break or a build-up, while music plays
      if (this.sinceBeat > NOVA_AFTER) {
        this.novaWatch = NOVA_WINDOW;
        this.novaBase = this.bassAverage;
      }
      this.sinceBeat = 0;
      this.flash = 1;
      this.swingSide = -this.swingSide;
      this.dustOwed += 8;
      this.ripples.push({ age: 0, power: Math.min(1, 0.45 + music.bass * 0.6) });
      // not every beat, so it stays a shower and not a storm
      if (this.sinceMeteor > METEOR_GAP && Math.random() < 0.7) {
        this.sendMeteor(Math.min(1, 0.45 + music.bass));
      }
      if (
        this.sinceGreatComet > GREAT_COMET_EVERY &&
        this.groove > 0.8 &&
        music.bass > 0.7
      ) {
        this.sendGreatComet();
      }
    }

    // the beat came back after a gap: a supernova if the bass jumps
    // (a kick can take a moment to show up fully)
    if (this.novaWatch > 0) {
      this.novaWatch -= dt;
      if (
        this.presence > 0.3 &&
        music.raw > NOVA_FLOOR &&
        music.raw > this.novaBase * NOVA_JUMP
      ) {
        this.nova = 0;
        this.novaWatch = 0;
        this.sendGreatComet();
      }
    }
    this.bassAverage += (music.raw - this.bassAverage) * (1 - Math.exp(-dt / 3));

    // the penlights swing to the other side on each beat; with no beat
    // they sway gently
    var grooving = this.sinceBeat < 1.3 ? 1 : 0;
    this.groove += (grooving - this.groove) * (1 - Math.exp(-dt * (grooving ? 3 : 0.8)));
    var side = this.groove > 0.3 ? this.swingSide : 0.5 * Math.sin(music.time * 1.4);
    this.swing += (side - this.swing) * (1 - Math.exp(-dt * 9));

    // the crown glints now and then, more often when the highs are busy
    if (this.glint < 0.05 && Math.random() < Math.min(music.treble, 1.5) * 2.5 * dt) {
      this.glint = 1;
    }

    this.updateCurtain(dt);
    this.move(this.ripples, dt, 0);
    this.move(this.meteors, dt, 0);
    this.move(this.dust, dt, 0.5);
    this.move(this.motes, dt, 0);
    this.move(this.stardust, dt, 1.2);

    // dust drifts off the art's comet, more with the bass
    this.dustOwed += (0.3 + Math.min(music.bass, 1.5)) * 14 * this.presence * dt;
    for (; this.dustOwed >= 1; this.dustOwed--) {
      if (this.dust.length < 150) {
        this.sendDust();
      }
    }
    // motes of light rise from the horizon, more with the highs
    this.motesOwed += (0.4 + Math.min(music.treble, 1.5) * 4) * this.presence * dt;
    for (; this.motesOwed >= 1; this.motesOwed--) {
      if (this.motes.length < 60) {
        this.sendMote();
      }
    }
    this.moveGreatComet(dt);

    this.kickPlanets();
    this.lightArt();
  },

  // the curtain's strands rise quickly and settle slowly, so it flows
  updateCurtain: function (dt) {
    var up = 1 - Math.exp(-10 * dt),
      down = 1 - Math.exp(-2.5 * dt);
    for (var i = 0; i < CURTAIN_STRANDS; i++) {
      var x = ((i + 0.5) / CURTAIN_STRANDS) * 1920;
      // low notes next to her, high ones toward the edges, between bands smoothly
      var f = (Math.abs(x - 960) / 960) * 30;
      var b = Math.floor(f);
      var side = x < 960 ? 0 : 32;
      var level =
        music.bands[side + b] * (1 - (f - b)) + music.bands[side + b + 1] * (f - b);
      var target = Math.min(level * MUSIC_STRENGTH, 1.4);
      this.curtain[i] += (target - this.curtain[i]) * (target > this.curtain[i] ? up : down);
    }
  },

  // moves things along, slowing them by drag, and drops the old ones
  // (things without a life last 2 seconds)
  move: function (list, dt, drag) {
    var slow = Math.exp(-dt * drag);
    for (var i = list.length - 1; i >= 0; i--) {
      var p = list[i];
      p.age += dt;
      if (p.vy !== undefined) {
        p.x += (p.vx || 0) * dt;
        p.y += p.vy * dt;
        if (p.vx) {
          p.vx *= slow;
          p.vy *= slow;
        }
      }
      if (p.age > (p.life || 2)) {
        list.splice(i, 1);
      }
    }
  },

  // a shooting star across the upper sky, flying down and left like the comet
  sendMeteor: function (power) {
    var angle = (180 + COMET_ANGLE + (Math.random() - 0.5) * 12) * (Math.PI / 180);
    var speed = 1300 + Math.random() * 700;
    this.meteors.push({
      x: 450 + Math.random() * 1600,
      y: -60 + Math.random() * 380,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      age: 0,
      life: 0.55 + Math.random() * 0.4,
      length: (260 + Math.random() * 300) * (0.6 + 0.4 * power),
      power: power,
    });
    this.sinceMeteor = 0;
  },

  // dust leaves the comet's head and drifts out along its tail
  sendDust: function () {
    var angle = (COMET_ANGLE + (Math.random() - 0.3) * 16) * (Math.PI / 180);
    var speed = 25 + Math.random() * 110;
    this.dust.push({
      x: COMET_X + (Math.random() - 0.5) * 20,
      y: COMET_Y + (Math.random() - 0.5) * 20,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      age: 0,
      life: 1.5 + Math.random() * 2,
      size: 0.6 + Math.random() * 1.2,
    });
  },

  sendMote: function () {
    var x = Math.random() * 1920;
    this.motes.push({
      x: x,
      y: this.horizon(x) - Math.random() * 120,
      vy: -(12 + Math.random() * 30),
      age: 0,
      life: 4 + Math.random() * 4,
      size: 0.8 + Math.random() * 1.6,
      phase: Math.random() * Math.PI * 2,
    });
  },

  // the great comet crosses the whole sky the way the art's comet points:
  // from beyond the top right, behind her head, out on the left
  sendGreatComet: function () {
    if (this.greatComet) {
      return;
    }
    var angle = (180 + COMET_ANGLE) * (Math.PI / 180);
    this.greatComet = {
      x: GREAT_COMET_FROM[0],
      y: GREAT_COMET_FROM[1],
      vx: Math.cos(angle) * GREAT_COMET_SPEED,
      vy: Math.sin(angle) * GREAT_COMET_SPEED,
      age: 0,
      life: GREAT_COMET_LIFE,
    };
    this.sinceGreatComet = 0;
  },

  moveGreatComet: function (dt) {
    var comet = this.greatComet;
    if (!comet) {
      return;
    }
    comet.age += dt;
    comet.x += comet.vx * dt;
    comet.y += comet.vy * dt;
    if (comet.age > comet.life) {
      this.greatComet = null;
      return;
    }
    // stardust falls behind it and hangs in the sky, twinkling
    this.stardustOwed += 190 * dt;
    for (; this.stardustOwed >= 1; this.stardustOwed--) {
      if (this.stardust.length >= 420) {
        continue;
      }
      var back = Math.random() * 120; // how far behind the head it starts
      var off = (Math.random() - 0.5) * 60; // and how far off its path
      var drift = 0.03 + Math.random() * 0.1;
      this.stardust.push({
        x: comet.x - (comet.vx / GREAT_COMET_SPEED) * back - (comet.vy / GREAT_COMET_SPEED) * off,
        y: comet.y - (comet.vy / GREAT_COMET_SPEED) * back + (comet.vx / GREAT_COMET_SPEED) * off,
        vx: comet.vx * drift + (Math.random() - 0.5) * 70,
        vy: comet.vy * drift + (Math.random() - 0.5) * 70 + 14,
        age: 0,
        life: 0.9 + Math.random() * 1.8,
        size: 0.7 + Math.random() * 1.9,
        phase: Math.random() * Math.PI * 2,
      });
    }
  },

  horizon: function (x) {
    var d = (x - 960) / 960;
    return HORIZON_Y + HORIZON_DROP * d * d;
  },

  // a CSS transform on the planet scene: the compositor scales it, no redraw
  kickPlanets: function () {
    if (!this.scene) {
      return;
    }
    var scale = Math.round((1 + Math.min(music.bass, 2) * PLANET_KICK) * 2000) / 2000;
    if (scale === this.planetScale) {
      return;
    }
    if (this.sceneTransform === null) {
      this.sceneTransform = this.scene.style.transform || "";
    }
    this.planetScale = scale;
    this.scene.style.transform =
      scale === 1 ? this.sceneTransform : this.sceneTransform + " scale(" + scale + ")";
  },

  // LIGHT ON THE ART
  // How bright each glow layer is. Only opacities and two small transforms
  // change, which the browser's compositor blends without redrawing anything.
  lightArt: function () {
    var layers = this.layers;
    var on = MUSIC_EFFECTS && this.presence > 0.005;
    if (on !== this.lit) {
      this.lit = on;
      layers.boxes.forEach(function (box) {
        box.style.display = on ? "block" : "none";
      });
    }
    if (!on) {
      return;
    }
    this.place();

    var level = this.presence;
    var bass = Math.min(music.bass, 1.2);
    var nova = this.nova >= 0 ? Math.pow(1 - this.nova / NOVA_LIFE, 2) : 0;

    // she pulses with the kick, and blazes in a supernova
    this.light(layers.figure, level * (0.12 + 0.4 * bass + 0.12 * this.flash) + 0.55 * nova);
    this.light(
      layers.planets,
      this.planet && this.planet.classList.contains("hidden")
        ? 0
        : level * (0.3 + 0.3 * this.mids + 0.25 * this.flash) + 0.4 * nova
    );

    // each beat runs out over the water, ring after ring, then lights the rim
    var rim = level * (0.22 + 0.18 * bass);
    for (var n = 0; n < 4; n++) {
      var water = level * 0.07;
      for (var i = 0; i < this.ripples.length; i++) {
        water += this.ripples[i].power * 0.9 * this.rippleAt(this.ripples[i].age - n * RIPPLE_STEP);
      }
      this.light(layers.water[n], water);
    }
    for (i = 0; i < this.ripples.length; i++) {
      rim += this.ripples[i].power * 0.55 * this.rippleAt(this.ripples[i].age - 4 * RIPPLE_STEP);
    }
    this.light(layers.rim, rim + 0.4 * nova);

    // the star on her choker glints on the beat, the crown with the highs
    this.flare(layers.star, level * (0.2 + 0.75 * this.flash) + nova, 0.45 + 0.75 * this.flash + nova, 0);
    this.flare(layers.crown, level * this.glint, 0.3 + 0.6 * this.glint, 45 * (1 - this.glint));
  },

  // how bright a ring of water is t seconds after the beat's light got to it
  rippleAt: function (t) {
    if (t < 0) {
      return 0;
    }
    return t < 0.06 ? t / 0.06 : Math.exp(-(t - 0.06) / 0.26);
  },

  // sets a layer's opacity, only when it changed by 1% or more (writing a
  // style costs a little even when the value is the same)
  light: function (element, value) {
    if (!element) {
      return;
    }
    var percent = Math.round(Math.min(Math.max(value, 0), 1) * 100);
    if (element.lightPercent !== percent) {
      element.lightPercent = percent;
      element.style.opacity = percent / 100;
    }
  },

  flare: function (element, value, size, turn) {
    if (!element) {
      return;
    }
    this.light(element, value);
    var transform = "scale(" + size.toFixed(2) + ") rotate(" + Math.round(turn) + "deg)";
    if (element.flareTransform !== transform) {
      element.flareTransform = transform;
      element.style.transform = transform;
    }
  },

  // where artwork pixel (0, 0) is on the screen, and how big a pixel is
  place: function () {
    this.s = RES_SCALE;
    this.ox = (width - 1920 * this.s) / 2;
    this.oy = (height - 1080 * this.s) / 2;
    // the boxes holding the glow layers cover the screen the way the art does
    var size = width + "x" + height;
    if (size !== this.placedFor) {
      this.placedFor = size;
      var transform =
        "translate(" + this.ox + "px, " + this.oy + "px) scale(" + this.s + ")";
      this.layers.boxes.forEach(function (box) {
        box.style.transform = transform;
      });
    }
  },

  // the color of the stars of the animation that is showing
  color: function () {
    if (currentAnimation === spaceAnimation) {
      return parseColor(A2_SPACECOLOR);
    }
    if (currentAnimation === motionAnimation) {
      return parseColor("rgb(" + A3_COLOR + ")");
    }
    return parseColor(starsAnimation.color);
  },

  // shades of the star color (light blue, by default): deep for wide glows,
  // mid for light, pale (the color itself) and white-ish for the brightest bits
  palette: function () {
    var c = this.color();
    this.deep = [Math.pow(c[0], 4), Math.pow(c[1], 4), Math.pow(c[2], 4)];
    this.mid = [Math.pow(c[0], 1.8), Math.pow(c[1], 1.8), Math.pow(c[2], 1.8)];
    this.pale = c;
    this.white = [c[0] + (1 - c[0]) * 0.7, c[1] + (1 - c[1]) * 0.7, c[2] + (1 - c[2]) * 0.7];
  },

  // drawn before the stars: the stage light and the haze beyond the horizon
  drawBack: function (list) {
    if (!MUSIC_EFFECTS || this.presence < 0.005) {
      return;
    }
    this.palette();
    this.place();
    this.drawStageLight(list);
    this.drawSpotlights(list);
    this.drawCurtain(list);
    this.drawNova(list);
    list.soft = 0;
    list.fade = 1;
  },

  // drawn over the stars: the comets, the shooting stars, the penlights
  drawFront: function (list) {
    if (!MUSIC_EFFECTS) {
      return;
    }
    this.palette();
    this.place();
    this.drawGreatComet(list);
    if (this.presence > 0.005) {
      if (this.planet && !this.planet.classList.contains("hidden")) {
        this.drawComet(list);
      }
      this.drawPenlights(list);
    }
    this.drawMeteors(list);
    this.drawMotes(list);
    list.soft = 0;
    list.fade = 1;
  },

  drawStageLight: function (list) {
    var s = this.s;
    var hx = this.ox + HEAD_X * s,
      hy = this.oy + HEAD_Y * s;
    var bass = Math.min(music.bass, 1.3);
    var on = this.presence;

    // a wide glow behind her and a halo behind her head, swelling with the kick
    list.soft = 0.8;
    list.fade = 1;
    this.paint(list, this.deep);
    list.alpha = on * (0.08 + 0.24 * bass + 0.1 * this.flash);
    var by = this.oy + BODY_Y * s;
    list.add(hx, by, 400 * s, hx, by, 400 * s, CAP_ROUND);
    this.paint(list, this.mid);
    list.alpha = on * (0.1 + 0.3 * bass + 0.16 * this.flash);
    var halo = (250 + 70 * bass) * s;
    list.add(hx, hy, halo, hx, hy, halo, CAP_ROUND);

    // slow rays of light fanning out from behind her head
    list.soft = 0.9;
    list.fade = 0;
    var t = music.time;
    for (var k = 0; k < 7; k++) {
      var angle = ((k - 3) * 27 + Math.sin(t * 0.23 + k * 1.9) * 8) * (Math.PI / 180);
      var dx = Math.sin(angle),
        dy = -Math.cos(angle);
      var length = (640 + 120 * Math.sin(t * 0.31 + k)) * s;
      // each ray breathes on its own, all flare with the music
      list.alpha =
        on *
        (0.06 + 0.1 * this.mids + 0.16 * this.flash) *
        (0.6 + 0.4 * Math.sin(t * 0.5 + k * 2.3));
      list.add(hx, hy, 14 * s, hx + dx * length, hy + dy * length, 66 * s, CAP_ROUND);
    }
  },

  // beams from beyond the horizon, sweeping slowly across the sky
  drawSpotlights: function (list) {
    var s = this.s;
    list.fade = 0;
    for (var i = 0; i < SPOTLIGHTS.length; i++) {
      var spot = SPOTLIGHTS[i];
      var angle =
        (spot.lean + 22 * Math.sin(this.sweep * spot.speed * 3 + spot.phase)) * (Math.PI / 180);
      var x = this.ox + spot.x * s,
        y = this.oy + (this.horizon(spot.x) + 20) * s;
      var tx = x + Math.sin(angle) * 900 * s,
        ty = y - Math.cos(angle) * 900 * s;
      var strength = this.presence * (0.35 + 0.65 * this.groove);
      // one wide, soft cone of light
      list.soft = 0.8;
      this.paint(list, this.deep);
      list.alpha = strength * (0.12 + 0.2 * this.mids + 0.14 * this.flash);
      list.add(x, y, 14 * s, tx, ty, 120 * s, CAP_ROUND);
    }
  },

  // the curtain's level at artwork x, between its columns smoothly
  levelAt: function (x) {
    var f = Math.min(Math.max((x / 1920) * CURTAIN_STRANDS - 0.5, 0), CURTAIN_STRANDS - 1);
    var i = Math.min(Math.floor(f), CURTAIN_STRANDS - 2);
    return this.curtain[i] + (this.curtain[i + 1] - this.curtain[i]) * (f - i);
  },

  // light beyond the horizon: a smooth haze rising with the spectrum and
  // thin rays flickering in it (the horizon's rim itself is a glow layer)
  drawCurtain: function (list) {
    var s = this.s,
      ox = this.ox,
      oy = this.oy;
    var spacing = 1920 / CURTAIN_STRANDS;
    var t = music.time;

    // the haze: wide soft columns, fading out upward, overlapping into one
    list.soft = 0.6;
    list.fade = 0;
    this.paint(list, this.deep);
    for (var i = 0; i < CURTAIN_STRANDS; i++) {
      var ax = (i + 0.5) * spacing;
      if (ax > HIDDEN_FROM && ax < HIDDEN_TO) {
        continue;
      }
      var level = this.curtain[i];
      // slow waves through it, so it ripples like an aurora
      var wave =
        0.75 + 0.25 * Math.sin(ax * 0.011 - t * 0.8) * Math.sin(ax * 0.004 + t * 0.37);
      var h = (50 + CURTAIN_HEIGHT * level * wave) * s;
      var x = ox + ax * s;
      var base = oy + (this.horizon(ax) + 20) * s;
      list.alpha = this.presence * (0.1 + 0.26 * Math.min(level, 1));
      list.add(x, base, spacing * 1.1 * s, x, base - h, spacing * 0.8 * s, CAP_ROUND);
    }

    // the rays
    list.soft = 0.8;
    this.paint(list, this.mid);
    for (i = 0; i < HORIZON_RAYS.length; i++) {
      var ray = HORIZON_RAYS[i];
      level = this.levelAt(ray.x);
      h = (20 + CURTAIN_HEIGHT * 1.1 * level * ray.reach) * s;
      x = ox + ray.x * s;
      base = oy + (this.horizon(ray.x) + 10) * s;
      var sway = Math.sin(t * 0.6 + ray.phase) * 10 * s;
      list.alpha =
        this.presence *
        (0.05 + 0.3 * Math.min(level, 1)) *
        (0.6 + 0.4 * Math.sin(t * ray.speed + ray.phase));
      list.add(x, base, 1.6 * s, x + sway, base - h, 0.5 * s, CAP_ROUND);
    }
  },

  // each penlight is a stick of light standing on the horizon (its foot is
  // hidden behind the water's edge), with a glow around its tip
  drawPenlights: function (list) {
    var s = this.s,
      ox = this.ox,
      oy = this.oy;
    var t = music.time;
    var bass = Math.min(music.bass, 1.2);
    // they are out whenever music plays, and brighter while there is a beat
    var crowd = this.presence * (0.45 + 0.55 * this.groove);
    for (var i = 0; i < PENLIGHTS.length; i++) {
      var pen = PENLIGHTS[i];
      var level = Math.min(this.levelAt(pen.x), 1);
      var bright = crowd * (0.3 + 0.7 * level);
      // swinging with the others, wobbling a little on its own
      var angle = this.swing * 0.42 * pen.lean + 0.07 * Math.sin(t * pen.pace + pen.phase);
      var x = ox + pen.x * s,
        // hopping with the kick
        y = oy + (this.horizon(pen.x) + 10 - bass * 7 * pen.jump) * s;
      var tx = x + Math.sin(angle) * pen.length * s,
        ty = y - Math.cos(angle) * pen.length * s;

      // the glow around the tube, then the tube: a bright tip, dimmer below
      list.fade = 0.3;
      list.soft = 1;
      this.paint(list, pen.white ? this.pale : this.mid);
      list.alpha = bright * 0.55;
      list.add(tx, ty, 10 * s, x, y, 7 * s, CAP_ROUND);
      list.fade = 0.45;
      list.soft = 0.25;
      this.paint(list, pen.white ? this.white : this.pale);
      list.alpha = bright;
      list.add(tx, ty, 2.4 * s, x, y, 2 * s, CAP_ROUND);
    }
  },

  drawNova: function (list) {
    if (this.nova < 0) {
      return;
    }
    var s = this.s;
    var cx = this.ox + HEAD_X * s,
      cy = this.oy + HEAD_Y * s;
    var t = this.nova / NOVA_LIFE;
    var fading = Math.pow(1 - t, 2);

    // the bloom: blazes up at once and dies away
    list.soft = 1;
    list.fade = 1;
    this.paint(list, this.mid);
    list.alpha = 0.42 * fading;
    var bloom = (320 + 260 * t) * s;
    list.add(cx, cy, bloom, cx, cy, bloom, CAP_ROUND);

    // the wave: a soft ring rolling out fast, then slower, thinning out
    var radius = (150 + (NOVA_REACH - 150) * (1 - Math.pow(1 - t, 3))) * s;
    var half = (70 - 40 * t) * s;
    this.paint(list, this.pale);
    list.alpha = 0.36 * fading;
    list.add(cx, cy, radius, cx, cy, half, CAP_RING);
  },

  drawGreatComet: function (list) {
    var s = this.s,
      ox = this.ox,
      oy = this.oy;
    var t = music.time;

    // the stardust it left behind
    list.fade = 1;
    for (var i = 0; i < this.stardust.length; i++) {
      var d = this.stardust[i];
      var age = d.age / d.life;
      var on =
        Math.min(1, age * 8) * Math.pow(1 - age, 1.3) * (0.55 + 0.45 * Math.sin(t * 9 + d.phase));
      var dx = ox + d.x * s,
        dy = oy + d.y * s;
      if (d.size > 1.7) {
        list.soft = 1;
        this.paint(list, this.mid);
        list.alpha = 0.22 * on;
        list.add(dx, dy, d.size * 5 * s, dx, dy, d.size * 5 * s, CAP_ROUND);
      }
      list.soft = 0.3;
      this.paint(list, this.white);
      list.alpha = 0.9 * on;
      list.add(dx, dy, d.size * s, dx, dy, d.size * s, CAP_ROUND);
    }

    var comet = this.greatComet;
    if (!comet) {
      return;
    }
    // in and out softly at the ends of its flight
    var shown = Math.min(1, comet.age / 0.15, (comet.life - comet.age) / 0.3);
    var hx = ox + comet.x * s,
      hy = oy + comet.y * s;
    var ux = -comet.vx / GREAT_COMET_SPEED,
      uy = -comet.vy / GREAT_COMET_SPEED; // toward its tail

    // a wide tail of dust, a narrower bright one, and a white streak in it
    list.fade = 0;
    list.soft = 0.5;
    this.paint(list, this.deep);
    list.alpha = 0.6 * shown;
    list.add(hx, hy, 44 * s, hx + ux * 900 * s, hy + uy * 900 * s, 190 * s, CAP_ROUND);
    list.soft = 0.6;
    this.paint(list, this.mid);
    list.alpha = 0.85 * shown;
    list.add(hx, hy, 24 * s, hx + ux * 1100 * s, hy + uy * 1100 * s, 60 * s, CAP_ROUND);
    list.soft = 0.6;
    this.paint(list, this.white);
    list.alpha = shown;
    list.add(hx, hy, 9 * s, hx + ux * 620 * s, hy + uy * 620 * s, 2 * s, CAP_ROUND);

    // its head: a wide glow, a hot one, a white heart
    list.fade = 1;
    list.soft = 0.6;
    this.paint(list, this.mid);
    list.alpha = 0.65 * shown;
    list.add(hx, hy, 170 * s, hx, hy, 170 * s, CAP_ROUND);
    list.soft = 0.7;
    this.paint(list, this.pale);
    list.alpha = 0.9 * shown;
    list.add(hx, hy, 62 * s, hx, hy, 62 * s, CAP_ROUND);
    list.soft = 0.5;
    this.paint(list, this.white);
    list.alpha = shown;
    list.add(hx, hy, 20 * s, hx, hy, 20 * s, CAP_ROUND);
  },

  // the comet is on the planet layer, which parallax.js moves with the mouse
  // and kickPlanets scales from the middle of the screen: follow both
  drawComet: function (list) {
    var p = window.parallaxInstance1;
    var lx = 0,
      ly = 0;
    if (p && p.depthsX && p.depthsX.length) {
      lx = p.velocityX * Number(p.depthsX[0]) * (p.invertX ? -1 : 1);
      ly = p.velocityY * Number(p.depthsY[0]) * (p.invertY ? -1 : 1);
    }
    var k = this.planetScale;
    var cx = width / 2,
      cy = height / 2;
    // artwork (x, y) on the planet layer -> screen (ax + s * x, ay + s * y)
    var s = this.s * k;
    var ax = cx + (this.ox + lx - cx) * k;
    var ay = cy + (this.oy + ly - cy) * k;
    var hx = ax + COMET_X * s,
      hy = ay + COMET_Y * s;
    var bass = Math.min(music.bass, 1.5);
    var treble = Math.min(music.treble, 1.5);
    var base = COMET_ANGLE * (Math.PI / 180);
    var on = this.presence;

    // the wide dust tail, curving gently away from the straight line
    list.soft = 1;
    this.paint(list, this.deep);
    var dustLength = (260 + 300 * this.mids + 80 * bass) * s;
    var px = hx,
      py = hy,
      pr = 14 * s;
    for (var n = 1; n <= 4; n++) {
      var f = n / 4;
      var bend = base + 0.16 * f * f;
      var x = hx + Math.cos(bend) * dustLength * f,
        y = hy + Math.sin(bend) * dustLength * f;
      var r = (14 + 60 * f) * s;
      list.alpha = on * (0.24 + 0.24 * bass) * (1 - (n - 1) / 4);
      list.fade = (1 - f) / (1 - (n - 1) / 4);
      list.add(px, py, pr, x, y, r, CAP_ROUND);
      px = x;
      py = y;
      pr = r;
    }

    // the narrow, straight ion tail, brighter with the highs
    list.soft = 1;
    list.fade = 0;
    this.paint(list, this.mid);
    var ionLength = (380 + 360 * treble) * s;
    list.alpha = on * (0.3 + 0.3 * treble);
    list.add(
      hx,
      hy,
      6 * s,
      hx + Math.cos(base) * ionLength,
      hy + Math.sin(base) * ionLength,
      24 * s,
      CAP_ROUND
    );

    // the glowing head (the art's comet head is drawn over it)
    list.fade = 1;
    list.soft = 0.7;
    this.paint(list, this.mid);
    list.alpha = on * (0.22 + 0.24 * bass + 0.15 * this.flash);
    list.add(hx, hy, 90 * s, hx, hy, 90 * s, CAP_ROUND);
    list.soft = 1.5;
    this.paint(list, this.white);
    list.alpha = on * (0.45 + 0.3 * bass + 0.3 * this.flash);
    list.add(hx, hy, 28 * s, hx, hy, 28 * s, CAP_ROUND);

    // dust drifting off it
    list.soft = 0.5;
    this.paint(list, this.pale);
    for (var i = 0; i < this.dust.length; i++) {
      var d = this.dust[i];
      var t = d.age / d.life;
      list.alpha = 0.55 * Math.min(1, t * 6) * (1 - t);
      var dx = ax + d.x * s,
        dy = ay + d.y * s;
      list.add(dx, dy, d.size * s, dx, dy, d.size * s, CAP_ROUND);
    }
  },

  drawMeteors: function (list) {
    var s = this.s,
      ox = this.ox,
      oy = this.oy;
    for (var i = 0; i < this.meteors.length; i++) {
      var m = this.meteors[i];
      var t = m.age / m.life;
      // in quickly, out slowly
      var on = Math.min(1, t / 0.1) * Math.pow(1 - t, 1.2);
      var x = ox + m.x * s,
        y = oy + m.y * s;
      var speed = Math.sqrt(m.vx * m.vx + m.vy * m.vy);
      // the trail grows out behind it as it starts
      var length = m.length * Math.min(1, m.age * 5) * s;
      var tx = x - (m.vx / speed) * length,
        ty = y - (m.vy / speed) * length;

      // a soft glow along the trail, then the bright thin trail, fading back
      list.fade = 0;
      list.soft = 1;
      this.paint(list, this.mid);
      list.alpha = 0.5 * on * m.power;
      list.add(x, y, 9 * s, tx, ty, 2 * s, CAP_ROUND);
      list.soft = 0.4;
      this.paint(list, this.white);
      list.alpha = on;
      list.add(x, y, 1.8 * s, tx, ty, 0.3 * s, CAP_ROUND);

      // its head: a glow and a bright point
      list.fade = 1;
      list.soft = 1.2;
      this.paint(list, this.pale);
      list.alpha = 0.8 * on;
      list.add(x, y, 16 * s, x, y, 16 * s, CAP_ROUND);
      list.soft = 0.3;
      this.paint(list, this.white);
      list.alpha = on;
      list.add(x, y, 2.2 * s, x, y, 2.2 * s, CAP_ROUND);
    }
  },

  drawMotes: function (list) {
    var s = this.s,
      ox = this.ox,
      oy = this.oy;
    var t = music.time;
    list.fade = 1;
    for (var i = 0; i < this.motes.length; i++) {
      var m = this.motes[i];
      var age = m.age / m.life;
      // fade in and out, sway, and twinkle with the highs
      var on = Math.sin(age * Math.PI) * (0.6 + 0.4 * Math.sin(t * 4 + m.phase));
      var x = ox + (m.x + Math.sin(t * 0.7 + m.phase) * 12) * s,
        y = oy + m.y * s;
      list.soft = 1;
      this.paint(list, this.mid);
      list.alpha = 0.18 * on;
      list.add(x, y, m.size * 5 * s, x, y, m.size * 5 * s, CAP_ROUND);
      list.soft = 0.3;
      this.paint(list, this.white);
      list.alpha = 0.8 * on;
      list.add(x, y, m.size * s, x, y, m.size * s, CAP_ROUND);
    }
  },

  paint: function (list, c) {
    list.red = c[0];
    list.green = c[1];
    list.blue = c[2];
  },
};
