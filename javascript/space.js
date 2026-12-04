/* eslint-disable no-undef */
// ANIMATION 2
// Particles fly toward the screen. Each one is drawn as a streak from where it
// was a 60th of a second ago to where it is now, so the streaks look the same
// at any frame rate. Sizes are multiplied by RES_SCALE to match the 1080p look.

var mouseMoveHandler;

var spaceAnimation = {
  start: function () {
    // canvas size / center are kept up to date by resizeCanvas() in properties.js
    mouseX = centerX;
    mouseY = centerY;

    particles = [];
    for (var i = 0; i < A2_PARTICLE_NUM; i++) {
      particles[i] = randomizeParticle(new Particle());
      particles[i].z -= 500 * Math.random();
    }

    mouseMoveHandler = function (e) {
      mouseX = e.clientX;
      mouseY = e.clientY;
    };

    document.addEventListener("mousemove", mouseMoveHandler);
  },

  stop: function () {
    document.removeEventListener("mousemove", mouseMoveHandler);
    mouseMoveHandler = null;

    particles = [];
  },

  // speed this frame: the speed setting, up to 4x faster when the bass hits
  speed: A2_DEFAULT_SPEED,

  update: function (dt) {
    var frames = dt * 60;

    if (A2_SPACERPGMODE) {
      A2_SPACECOLOR = changeColor(frames);
    }

    this.speed = A2_DEFAULT_SPEED * (1 + music.bass * 3);

    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      p.z -= this.speed * frames;
      if (p.z <= 0) {
        randomizeParticle(p);
      }
    }
  },

  draw: function (list) {
    list.setColor(A2_SPACECOLOR);
    var alpha = list.alpha;

    var cx = centerX - (mouseX - centerX) * A2_XY_SCALE;
    var cy = centerY - (mouseY - centerY) * A2_XY_SCALE;
    var radius = A2_PARTICLE_BASE_RADIUS * RES_SCALE;

    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];

      var rx = p.x - cx;
      var ry = p.y - cy;

      // now
      var f = A2_FL / p.z;
      var x = cx + rx * f;
      var y = cy + ry * f;
      var r = radius * f;

      // a 60th of a second ago
      var pf = A2_FL / (p.z + this.speed);
      var px = cx + rx * pf;
      var py = cy + ry * pf;
      var pr = radius * pf;

      // skip streaks that are completely off screen
      if (
        Math.max(x, px) + r < 0 ||
        Math.min(x, px) - r > width ||
        Math.max(y, py) + r < 0 ||
        Math.min(y, py) - r > height
      ) {
        continue;
      }

      list.alpha = alpha * music.twinkle(p.phase);
      list.add(px, py, pr, x, y, r, CAP_ROUND);
    }
  },
};

function Particle() {
  this.phase = Math.random() * Math.PI * 2; // twinkle with the music
  this.x = Math.random() * canvasWidth;
  this.y = Math.random() * canvasHeight;
  this.z = Math.random() * 1000;
}

function randomizeParticle(p) {
  p.x = Math.random() * canvasWidth;
  p.y = Math.random() * canvasHeight;
  p.z = Math.random() * 1000 + 500;
  return p;
}
