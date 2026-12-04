/* eslint-disable no-undef */
// MUSIC REACTION (Wallpaper Engine only)
//
// Wallpaper Engine passes the sound playing on the PC to the function given to
// wallpaperRegisterAudioListener, about 30 times a second: 128 values, 64
// frequency bands for the left channel then 64 for the right, lowest first,
// each 0..1 (rarely more).
// https://docs.wallpaperengine.io/en/web/audio/visualizer.html
//
// The animations read two things from `music`:
//   music.bass  0..MUSIC_STRENGTH, how hard the bass hits right now (smoothed)
//   music.beat  true on the frame a beat (a sudden bass hit) starts
// In the browser version, and with the setting off, they stay 0 / false.

var MUSIC_REACTION = true; // setting: on / off
var MUSIC_STRENGTH = 1; // setting: 0..2 (0% .. 200%)

// lowest bands of each channel that carry the kick drum and bass line
var BASS_BANDS = 6;

var music = {
  bass: 0,
  beat: false,

  raw: 0, // bass of the latest audio data, 0..1
  fresh: false, // new audio data since the last frame
  level: 0, // raw / peak, smoothed
  peak: 0.15, // recent loudest bass, so quiet and loud music both react fully
  average: 0, // slow average of the bass, to tell a hit from a steady sound
  sinceBeat: 1, // seconds since the last beat

  receive: function (audio) {
    var sum = 0;
    for (var i = 0; i < BASS_BANDS; i++) {
      sum += Math.min(audio[i], 1) + Math.min(audio[64 + i], 1);
    }
    this.raw = sum / (BASS_BANDS * 2);
    this.fresh = true;
  },

  update: function (dt) {
    this.beat = false;
    this.sinceBeat += dt;

    if (!MUSIC_REACTION || MUSIC_STRENGTH <= 0) {
      this.bass = this.level = 0;
      this.fresh = false;
      return;
    }

    if (this.fresh) {
      this.fresh = false;
      // a beat: the bass jumps well above its recent average
      if (
        this.raw > this.average * 1.35 + 0.02 &&
        this.raw > this.peak * 0.3 &&
        this.sinceBeat > 0.2
      ) {
        this.beat = true;
        this.sinceBeat = 0;
      }
      this.average += (this.raw - this.average) * 0.06;
    }

    // the peak sinks back over a few seconds, but not below 0.15,
    // so silence and noise don't get blown up
    this.peak = Math.max(this.raw, 0.15, this.peak * Math.exp(-dt / 4));

    // mostly how far the bass jumps above its recent average (kicks, hits),
    // a little of how loud it is (so a steady bass line still lifts things a bit)
    var loud = Math.pow(this.raw / this.peak, 2);
    var hit = (this.raw - this.average) / Math.max(this.peak - this.average, 0.05);
    var target = 0.35 * loud + 0.65 * Math.max(0, Math.min(1, hit));

    // jump up with a hit, fall back over about a quarter second
    var rate = target > this.level ? 60 : 5;
    this.level += (target - this.level) * (1 - Math.exp(-rate * dt));

    this.bass = this.level * MUSIC_STRENGTH;
  },
};

if (window.wallpaperRegisterAudioListener) {
  window.wallpaperRegisterAudioListener(function (audio) {
    music.receive(audio);
  });
}
