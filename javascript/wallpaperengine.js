/* eslint-disable no-restricted-globals */
/* eslint-disable no-undef */
// wallpaper properties
// https://docs.wallpaperengine.io/en/web/customization/properties.html

var planetElement = document.getElementById("planet");

var ANIMATIONS = {
  1: starsAnimation,
  2: spaceAnimation,
  3: motionAnimation,
};
var currentAnimation = null;

function startAnimation(animationType) {
  if (currentAnimation) {
    currentAnimation.stop();
  }

  currentAnimation = ANIMATIONS[animationType] || null;
  if (currentAnimation) {
    currentAnimation.start();
  }

  currentAnimationType = animationType;
}

function togglerRGBImage(rgbimage) {
  const imageContainer = document.getElementById("rgbContainer");
  const existingImage = document.getElementById("chromaImage");
  // her glow (the music effects) changes color with her lines
  document.getElementById("glow-figure").classList.toggle("rgb", !!rgbimage);

  if (rgbimage) {
    // Check if the image is not already present in the container
    if (!existingImage) {
      const newImage = document.createElement("img");
      newImage.classList.add("suisei", "zi300");
      newImage.setAttribute("id", "chromaImage");
      newImage.setAttribute("src", "images/suisei_line_red.png");
      // sharp 4K version on big screens, like the layers in index.html
      newImage.setAttribute(
        "srcset",
        "images/suisei_line_red.png 1920w, images/4k/suisei_line_red.png 3840w"
      );
      newImage.setAttribute("sizes", "(max-aspect-ratio: 16/9) 177.78vh, 100vw");
      imageContainer.appendChild(newImage);
    }
  } else {
    // If the image exists, remove it
    if (existingImage) {
      imageContainer.removeChild(existingImage);
    }
  }
}

function starUpdate() {
  entities = [];
  entitiesUpdate();
}

// keep the canvas matched to the screen (resolution / scaling changes, browser resize)
window.addEventListener("resize", function () {
  resizeCanvas();

  // animation 2 has no resize(): it re-spawns its particles inside the new size on its own
  if (currentAnimation && currentAnimation.resize) {
    currentAnimation.resize();
  }
});

// FRAME LOOP
// One loop moves and draws the stars and moves the planet (parallax), at most
// FPS_LIMIT times a second. Wallpaper Engine passes the user's FPS setting to
// applyGeneralProperties and its docs ask web wallpapers to keep to it
// themselves; before this the wallpaper drew at the screen's refresh rate.
// https://docs.wallpaperengine.io/en/web/performance/fps.html
var FPS_LIMIT = 0; // 0 = every screen refresh (browser version)
var nextFrameTime = 0;
var lastFrameTime = 0;

function frame(now) {
  requestAnimationFrame(frame);

  if (FPS_LIMIT > 0) {
    // 2 ms of slack for timing jitter, so 30 fps on a 60 Hz screen
    // draws every 2nd refresh and not every 3rd
    if (now < nextFrameTime - 2) {
      return;
    }
    var interval = 1000 / FPS_LIMIT;
    // keep an even pace, but don't rush to catch up after a pause
    nextFrameTime =
      now - nextFrameTime > interval ? now + interval : nextFrameTime + interval;
  }

  // seconds since the last frame; capped so a pause doesn't make things jump
  var dt = lastFrameTime ? Math.min((now - lastFrameTime) / 1000, 0.1) : 1 / 60;
  lastFrameTime = now;

  music.update(dt);

  // before the visualizer, which draws the comet's tail where the planet layer is
  if (window.parallaxInstance1) {
    parallaxInstance1.update(dt);
  }

  // the music's light goes behind the stars, the comet and meteors over them
  shapes.clear();
  visualizer.update(dt);
  visualizer.drawBack(shapes);
  if (currentAnimation) {
    currentAnimation.update(dt);
    currentAnimation.draw(shapes);
  }
  visualizer.drawFront(shapes);
  renderer.draw(shapes);
}

requestAnimationFrame(frame);

window.wallpaperPropertyListener = {
  applyGeneralProperties: function (properties) {
    if (typeof properties.fps === "number") {
      FPS_LIMIT = properties.fps;
    }
  },

  applyUserProperties: function (properties) {
    for (const [key, prop] of Object.entries(properties)) {
      switch (key) {
        case "animationtype":
          startAnimation(prop.value);
          break;

        case "shootingstarnumber":
          A1_SHOOTING_NUM = prop.value;
          starUpdate();
          break;

        case "starsize":
          A1_STARSIZE = prop.value;
          starUpdate();
          break;

        case "shootingstarsize":
          A1_SHOOTINGSTARSIZE = prop.value;
          starUpdate();
          break;

        case "shootingstarlength":
          A1_SHOOTINGSTARLENGTH = prop.value;
          starUpdate();
          break;

        case "starnumber":
          A1_STAR_NUM = prop.value;
          starUpdate();
          break;

        case "waifurgbmode":
          togglerRGBImage(prop.value);
          break;

        case "starrgbmode":
          // read every frame, no restart needed
          A1_STARRPGMODE = prop.value;
          break;

        case "musicreaction":
          MUSIC_REACTION = prop.value;
          break;

        case "musicstrength":
          MUSIC_STRENGTH = prop.value / 100;
          break;

        case "musiceffects":
          MUSIC_EFFECTS = prop.value;
          break;

        case "planetvisibility":
          if (prop.value) {
            planetElement.classList.remove("hidden");
          } else {
            planetElement.classList.add("hidden");
          }
          break;

        case "a2_space_particle_num":
          A2_PARTICLE_NUM = prop.value;
          // used when animation 2 starts; restart it only if it is showing
          if (currentAnimation === spaceAnimation) {
            startAnimation(2);
          }
          break;

        case "a2_space_rgb":
          A2_SPACERPGMODE = prop.value;
          break;

        case "a2_space_base_radius":
          A2_PARTICLE_BASE_RADIUS = prop.value;
          break;

        case "a2_space_fl":
          A2_FL = prop.value;
          break;

        case "a2_speed":
          A2_DEFAULT_SPEED = prop.value;
          break;

        case "a2_xy_scale":
          A2_XY_SCALE = prop.value;
          break;

        case "a3_linecap":
          A3_LINECAP = prop.value;
          break;

        case "a3_star_count":
          A3_STAR_COUNT = prop.value;
          generate();
          break;

        case "a3_star_size":
          A3_STAR_SIZE = prop.value;
          break;

        case "a3_velocity":
          A3_VELOCITY.z = prop.value;
          break;

        case "a3_movement_scale":
          A3_MOVEMENT_SCALE = prop.value;
          break;

        default:
          break;
      }
    }
  },
};
