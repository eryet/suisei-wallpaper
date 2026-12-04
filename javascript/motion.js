/* eslint-disable no-undef */
// ANIMATION 3
// drawing is in CSS pixels (see resizeCanvas in properties.js);
// sizes are multiplied by RES_SCALE so they match the 1080p look.
// Speeds are per 60th of a second; update() scales them by the time since the
// last frame, so the stars move at the same speed at any frame rate.

let stars = [];

let pointerX, pointerY;

// mouse movement starts steering the stars 5 seconds after the animation starts
let mouseListenTimer = null;

function generate() {
  stars = [];
  for (let i = 0; i < A3_STAR_COUNT; i++) {
    let star = {
      x: 0,
      y: 0,
      z: STAR_MIN_SCALE + Math.random() * (1 - STAR_MIN_SCALE),
      opacity: 0.5 + 0.5 * Math.random(),
      phase: Math.random() * Math.PI * 2, // twinkle with the music
    };
    placeStar(star);
    stars.push(star);
  }
}

function placeStar(star) {
  star.x = Math.random() * width;
  star.y = Math.random() * height;
}

function recycleStar(star) {
  let direction = "z";
  let overflow = OVERFLOW_THRESHOLD * RES_SCALE;

  let vx = Math.abs(A3_VELOCITY.x),
    vy = Math.abs(A3_VELOCITY.y);

  if (vx > 1 || vy > 1) {
    let axis;

    if (vx > vy) {
      axis = Math.random() < vx / (vx + vy) ? "h" : "v";
    } else {
      axis = Math.random() < vy / (vx + vy) ? "v" : "h";
    }

    if (axis === "h") {
      direction = A3_VELOCITY.x > 0 ? "l" : "r";
    } else {
      direction = A3_VELOCITY.y > 0 ? "t" : "b";
    }
  }

  star.z = STAR_MIN_SCALE + Math.random() * (1 - STAR_MIN_SCALE);

  if (direction === "z") {
    star.z = 0.1;
    star.x = Math.random() * width;
    star.y = Math.random() * height;
  } else if (direction === "l") {
    star.x = -overflow;
    star.y = height * Math.random();
  } else if (direction === "r") {
    star.x = width + overflow;
    star.y = height * Math.random();
  } else if (direction === "t") {
    star.x = width * Math.random();
    star.y = -overflow;
  } else if (direction === "b") {
    star.x = width * Math.random();
    star.y = height + overflow;
  }
}

function movePointer(x, y) {
  if (typeof pointerX === "number" && typeof pointerY === "number") {
    let ox = x - pointerX,
      oy = y - pointerY;

    A3_VELOCITY.tx = A3_VELOCITY.tx + (ox / A3_MOVEMENT_SCALE) * -1;
    A3_VELOCITY.ty = A3_VELOCITY.ty + (oy / A3_MOVEMENT_SCALE) * -1;
  }

  pointerX = x;
  pointerY = y;
}

function onMouseMove(event) {
  movePointer(event.clientX, event.clientY);
}

function onMouseLeave() {
  pointerX = null;
  pointerY = null;
}

var motionAnimation = {
  start: function () {
    generate();
    document.addEventListener("mouseleave", onMouseLeave);
    mouseListenTimer = setTimeout(function () {
      document.addEventListener("mousemove", onMouseMove);
    }, 5000);
  },

  stop: function () {
    clearTimeout(mouseListenTimer);
    // a copy: assigning A3_DEFAULT_VELOCITY itself let later changes overwrite
    // the defaults. z is the speed setting, so it is kept.
    A3_VELOCITY = Object.assign({}, A3_DEFAULT_VELOCITY, { z: A3_VELOCITY.z });
    stars = [];
    document.removeEventListener("mousemove", onMouseMove);
    document.removeEventListener("mouseleave", onMouseLeave);
  },

  resize: function () {
    stars.forEach(placeStar);
  },

  update: function (dt) {
    let frames = dt * 60;

    A3_VELOCITY.tx *= Math.pow(0.96, frames);
    A3_VELOCITY.ty *= Math.pow(0.96, frames);

    let ease = 1 - Math.pow(0.2, frames);
    A3_VELOCITY.x += (A3_VELOCITY.tx - A3_VELOCITY.x) * ease;
    A3_VELOCITY.y += (A3_VELOCITY.ty - A3_VELOCITY.y) * ease;

    let overflow = OVERFLOW_THRESHOLD * RES_SCALE;

    // speed toward the screen: the speed setting, up to 7x when the bass hits
    let vz = A3_VELOCITY.z * (1 + music.bass * 6);

    stars.forEach((star) => {
      star.x += A3_VELOCITY.x * star.z * frames;
      star.y += A3_VELOCITY.y * star.z * frames;

      star.x += (star.x - width / 2) * vz * star.z * frames;
      star.y += (star.y - height / 2) * vz * star.z * frames;
      star.z += vz * frames;

      // recycle when out of bounds
      if (
        star.x < -overflow ||
        star.x > width + overflow ||
        star.y < -overflow ||
        star.y > height + overflow
      ) {
        recycleStar(star);
      }
    });
  },

  draw: function (list) {
    list.setColor("rgb(" + A3_COLOR + ")");
    let alpha = list.alpha;
    let cap = capOf(A3_LINECAP);

    let tailX = A3_VELOCITY.x * 2,
      tailY = A3_VELOCITY.y * 2;

    // a line of length 0 would not show
    if (Math.abs(tailX) < 0.1) tailX = 0.5;
    if (Math.abs(tailY) < 0.1) tailY = 0.5;

    stars.forEach((star) => {
      let r = (A3_STAR_SIZE * star.z * RES_SCALE) / 2;
      list.alpha = alpha * star.opacity * music.twinkle(star.phase);
      list.add(star.x, star.y, r, star.x + tailX, star.y + tailY, r, cap);
    });
  },
};
