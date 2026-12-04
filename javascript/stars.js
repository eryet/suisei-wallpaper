/* eslint-disable no-undef */
// ANIMATION 1
// sizes and speeds are multiplied by RES_SCALE so they match the 1080p look.
// Speeds are in pixels per 60th of a second; update() gets the time since the
// last frame, so the stars move at the same speed at any frame rate.

function randomInRange(min, max) {
  return Math.random() * (max - min) + min;
}

// stars
function Star(options) {
  this.phase = Math.random() * Math.PI * 2; // twinkle with the music
  this.size = randomInRange(1, A1_STARSIZE) * RES_SCALE;
  this.speed = randomInRange(0.05, 0.1) * RES_SCALE;
  this.x = options.x;
  this.y = options.y;
}

Star.prototype.reset = function () {
  this.size = randomInRange(1, A1_STARSIZE) * RES_SCALE;
  this.speed = randomInRange(0.05, 0.1) * RES_SCALE;
  this.x = width;
  this.y = randomInRange(0, height);
};

// frames: time since the last frame, in 60ths of a second
Star.prototype.update = function (frames) {
  this.x -= this.speed * frames;
  if (this.x < 0) {
    this.reset();
  }
};

Star.prototype.draw = function (list, pulse) {
  // a size x size square, as a flat-ended segment through its middle;
  // pulse (music) grows it around its center
  var size = this.size * pulse;
  var x = this.x - (size - this.size) / 2;
  var half = size / 2;
  list.add(x, this.y + half, half, x + size, this.y + half, half, CAP_BUTT);
};

function ShootingStar() {
  this.reset();
}

// shooting star properties
ShootingStar.prototype.reset = function () {
  this.x = randomInRange(0, width * 1.5);
  this.y = 0;
  this.len = randomInRange(10, A1_SHOOTINGSTARLENGTH) * RES_SCALE;
  this.speed = randomInRange(6, A1_SHOOTINGSTARSPEED) * RES_SCALE;
  this.size = randomInRange(0.5, A1_SHOOTINGSTARSIZE) * RES_SCALE;
  // seconds to wait before showing up, so the shooting stars arent constant
  this.wait = randomInRange(0.5, 3.5);
  this.active = false;
};

// shooting star update animation
ShootingStar.prototype.update = function (frames, dt) {
  if (!this.active) {
    this.wait -= dt;
    if (this.wait <= 0) {
      this.active = true;
    }
    return;
  }
  this.x -= this.speed * frames;
  this.y += this.speed * frames;
  if (this.x < 0 || this.y >= height) {
    this.reset();
  }
};

ShootingStar.prototype.draw = function (list) {
  if (!this.active) {
    return;
  }
  var half = this.size / 2;
  list.add(
    this.x,
    this.y,
    half,
    this.x + this.len,
    this.y - this.len,
    half,
    capOf(A1_LINECAP)
  );
};

var entities = [];

function entitiesUpdate() {
  for (let i = 0; i < A1_STAR_NUM; i++) {
    entities.push(
      new Star({
        x: Math.random() * width,
        y: Math.random() * height,
      })
    );
  }

  for (let i = 0; i < A1_SHOOTING_NUM; i++) {
    entities.push(new ShootingStar());
  }
}

// RGB mode: the hue turns 1 degree per 60th of a second
function changeColor(frames) {
  HUE = (HUE + frames) % 360;

  return "hsl(" + Math.round(HUE) + ", 100%, 50%)";
}

var starsAnimation = {
  color: A1_STARCOLOR,
  pulse: 1, // star size multiplier from the music

  start: function () {
    starUpdate();
  },

  stop: function () {},

  resize: function () {
    starUpdate();
  },

  update: function (dt) {
    var frames = dt * 60;
    this.color = A1_STARRPGMODE ? changeColor(frames) : A1_STARCOLOR;
    this.pulse = 1 + music.bass * 0.6;
    for (let i = 0; i < entities.length; i++) {
      entities[i].update(frames, dt);
    }

    // on a beat, send off a shooting star that is still waiting (with the
    // music effects on, their soft meteor shower does this instead)
    if (music.beat && !MUSIC_EFFECTS) {
      for (let i = 0; i < entities.length; i++) {
        if (entities[i] instanceof ShootingStar && !entities[i].active) {
          entities[i].active = true;
          break;
        }
      }
    }
  },

  draw: function (list) {
    list.setColor(this.color);
    let alpha = list.alpha;
    for (let i = 0; i < entities.length; i++) {
      let e = entities[i];
      list.alpha = e.phase === undefined ? alpha : alpha * music.twinkle(e.phase);
      e.draw(list, this.pulse);
    }
  },
};
