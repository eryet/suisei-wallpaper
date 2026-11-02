// CANVAS RELATED
var canvas = document.getElementById("particleCanvas");
var context = canvas.getContext("2d");

// The artwork and all animation values are tuned for 1920x1080.
// RES_SCALE scales them the same way the background images are scaled
// (object-fit: cover), so 2K / 4K / ultrawide look like the 1080p version.
var BASE_WIDTH = 1920;
var BASE_HEIGHT = 1080;
var RES_SCALE = 1;
var DPR = 1;

// all drawing happens in CSS pixels; the canvas backing store is DPR times larger
var width, height;
var canvasWidth, canvasHeight;
var centerX, centerY;

function resizeCanvas() {
  DPR = window.devicePixelRatio || 1;
  width = canvasWidth = window.innerWidth;
  height = canvasHeight = window.innerHeight;
  centerX = width * 0.5;
  centerY = height * 0.5;
  RES_SCALE = Math.max(width / BASE_WIDTH, height / BASE_HEIGHT);

  canvas.width = Math.round(width * DPR);
  canvas.height = Math.round(height * DPR);
  // resizing the canvas resets its state, so re-apply the DPR transform
  context.setTransform(DPR, 0, 0, DPR, 0, 0);
}

resizeCanvas();

// RGB
var HUE = 0;

// ANIMATION 1
var A1_STAR_NUM = 1000;
var A1_STARSIZE = 4;
var A1_SHOOTING_NUM = 10;
var A1_SHOOTINGSTARSIZE = 3.5;
var A1_SHOOTINGSTARSPEED = 16;
var A1_SHOOTINGSTARLENGTH = 120;
var A1_STARCOLOR = "#b1e2fdff";
var A1_STARRPGMODE = false;
var A1_LINECAP = "butt";

// ANIMATION 2
var A2_SPACERPGMODE = false;
var A2_SPACECOLOR = "#b1e2fdff";
var A2_PARTICLE_NUM = 1000;
var A2_PARTICLE_BASE_RADIUS = 0.5;
var A2_FL = 500;
var A2_DEFAULT_SPEED = 2;
var A2_XY_SCALE = 1.25;
var targetSpeed = A2_DEFAULT_SPEED;
var A2_BOOST_SPEED = 300;

// ANIMATION 3
var A3_COLOR = "177,266,253";
var A3_STAR_COUNT = Math.round((width + height) / RES_SCALE / 8),
  A3_STAR_SIZE = 10,
  STAR_MIN_SCALE = 0.2,
  OVERFLOW_THRESHOLD = 50;
var A3_MOVEMENT_SCALE = 80;
var A3_DEFAULT_VELOCITY = { x: 0, y: 0, tx: 0, ty: 0, z: 0.001 };
var A3_VELOCITY = { x: 0, y: 0, tx: 0, ty: 0, z: 0.001 };
var A3_LINECAP = "round";

var mouseX, mouseY;
var particles = [];

// animation tracker
var STARTING_ANIMATION = 1;
var animationFrameId;
var currentAnimationType = STARTING_ANIMATION;
