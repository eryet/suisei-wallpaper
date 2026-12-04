/* eslint-disable no-undef */
// MUSIC REACTION
//
// Wallpaper Engine passes the sound playing on the PC to the function given to
// wallpaperRegisterAudioListener, about 30 times a second: 128 values, 64
// frequency bands for the left channel then 64 for the right, lowest first,
// each 0..1 (rarely more).
// https://docs.wallpaperengine.io/en/web/audio/visualizer.html
// In the browser, webMusic (below) makes the same data from a song file or the
// sound of another tab, for the settings panel's preview.
//
// What the animations and the visualizer read from `music`:
//   music.bass    0..MUSIC_STRENGTH, how hard the bass hits right now
//   music.beat    true on the frame a beat (a sudden bass hit) starts
//   music.treble  0..MUSIC_STRENGTH, how busy the highs are (hi-hats, cymbals)
//   music.bands   the spectrum, 32 bands a channel, each 0..1: left channel
//                 in bands[0..31], right in bands[32..63], lowest first
// With no sound, or the setting off, they all stay 0 / false.

var MUSIC_REACTION = true; // setting: on / off
var MUSIC_STRENGTH = 1; // setting: 0..2 (0% .. 200%)

// lowest bands of each channel that carry the kick drum and bass line
var BASS_BANDS = 6;

var music = {
  bass: 0,
  beat: false,
  treble: 0,
  bands: new Float32Array(64),

  input: new Float32Array(128), // latest audio data, each 0..1
  raw: 0, // bass of the latest audio data, 0..1
  previous: 0, // bass of the audio data before that
  fresh: false, // new audio data since the last frame
  level: 0, // bass reaction before MUSIC_STRENGTH, smoothed
  peak: 0.04, // recent loudest bass, so quiet and loud music both react fully
  average: 0, // slow average of the bass, to tell a hit from a steady sound
  sinceBeat: 1, // seconds since the last beat
  time: 0, // seconds, for the star twinkle
  spectrumPeak: 0.02, // recent loudest band
  bandPeak: new Float32Array(64), // recent loudest value of each band

  receive: function (audio) {
    for (var i = 0; i < 128; i++) {
      this.input[i] = Math.min(Math.max(audio[i] || 0, 0), 1);
    }
    var sum = 0;
    for (var b = 0; b < BASS_BANDS; b++) {
      sum += this.input[b] + this.input[64 + b];
    }
    this.raw = sum / (BASS_BANDS * 2);
    this.fresh = true;
  },

  update: function (dt) {
    this.beat = false;
    this.sinceBeat += dt;
    this.time += dt;

    if (!MUSIC_REACTION || MUSIC_STRENGTH <= 0) {
      this.bass = this.level = this.treble = 0;
      this.bands.fill(0);
      this.fresh = false;
      return;
    }

    if (this.fresh) {
      this.fresh = false;
      // a beat: the bass jumps up suddenly (a steady bass line never does,
      // a kick drum always does, even on top of a bass line)
      if (
        this.raw - this.previous > this.peak * 0.18 &&
        this.raw > this.average &&
        this.sinceBeat > 0.2
      ) {
        this.beat = true;
        this.sinceBeat = 0;
      }
      this.previous = this.raw;
      this.average += (this.raw - this.average) * 0.06;
    }

    // the peak sinks back over a few seconds, but not below 0.04,
    // so silence and faint noise don't get blown up
    this.peak = Math.max(this.raw, 0.04, this.peak * Math.exp(-dt / 4));

    // mostly how far the bass jumps above its recent average (kicks, hits),
    // a little of how loud it is (so a steady bass line still lifts things a bit)
    var loud = Math.pow(this.raw / this.peak, 2);
    var hit =
      (this.raw - this.average) /
      Math.max(this.peak - this.average, this.peak * 0.25);
    var target = 0.35 * loud + 0.65 * Math.max(0, Math.min(1, hit));

    // jump up with a hit, fall back over about a quarter second
    var rate = target > this.level ? 60 : 5;
    this.level += (target - this.level) * (1 - Math.exp(-rate * dt));

    this.bass = this.level * MUSIC_STRENGTH;

    this.updateSpectrum(dt);
  },

  // Pairs of Wallpaper Engine's 64 bands make 32 a channel. Each band is
  // measured against its own recent loudest value (but at least a sixth of the
  // loudest band's), so the quieter highs still move without noise blowing up.
  updateSpectrum: function (dt) {
    var loudest = 0;
    for (var i = 0; i < 128; i++) {
      loudest = Math.max(loudest, this.input[i]);
    }
    this.spectrumPeak = Math.max(
      loudest,
      0.02,
      this.spectrumPeak * Math.exp(-dt / 4)
    );
    var floor = this.spectrumPeak / 6;
    var sink = Math.exp(-dt / 3);
    var treble = 0;
    for (var b = 0; b < 64; b++) {
      var k = (b < 32 ? 0 : 64) + (b % 32) * 2;
      var value = Math.max(this.input[k], this.input[k + 1]);
      var peak = Math.max(value, floor, this.bandPeak[b] * sink);
      this.bandPeak[b] = peak;
      var target = value / peak;
      var rate = target > this.bands[b] ? 40 : 8;
      this.bands[b] += (target - this.bands[b]) * (1 - Math.exp(-rate * dt));
      if (b % 32 >= 16) {
        treble += this.bands[b];
      }
    }
    this.treble = (treble / 32) * MUSIC_STRENGTH;
  },

  // how bright a star is right now, 0..1: when the highs are busy the stars
  // flicker, each at its own pace (phase: a random number 0..2pi per star)
  twinkle: function (phase) {
    var amount = Math.min(this.treble, 1) * 0.75;
    if (amount < 0.01) {
      return 1;
    }
    var speed = 7 + (phase % 1) * 6;
    return 1 - amount * (0.5 + 0.5 * Math.sin(phase + this.time * speed));
  },
};

if (window.wallpaperRegisterAudioListener) {
  window.wallpaperRegisterAudioListener(function (audio) {
    music.receive(audio);
  });
}

// BROWSER VERSION
// Outside Wallpaper Engine nobody passes in the PC's sound, so the settings
// panel (module/pane.js) can preview the reaction with a song file or with the
// sound of another tab. The Web Audio API measures the spectrum of each
// channel, which goes to music.receive in the same shape as Wallpaper
// Engine's data, ~30 times a second.

// 64 bands a channel: the first 6 (the bass the reaction uses) from 30 to
// 200 Hz, the other 58 from 200 Hz to 16 kHz, evenly on a log scale
var WEB_BAND_EDGES = [];
for (var edge = 0; edge <= 64; edge++) {
  WEB_BAND_EDGES.push(
    edge <= BASS_BANDS
      ? 30 * Math.pow(200 / 30, edge / BASS_BANDS)
      : 200 * Math.pow(16000 / 200, (edge - BASS_BANDS) / (64 - BASS_BANDS))
  );
}

var webMusic = {
  status: "nothing playing", // shown in the panel

  context: null,
  splitter: null,
  analysers: [],
  spectra: [],
  source: null, // where the sound comes from
  element: null, // <audio> playing a song file
  stream: null, // shared tab sound
  timer: null,
  data: new Array(128).fill(0),

  // a song file picked on this computer (it is not uploaded anywhere)
  playFile: function (file) {
    var element = new Audio(URL.createObjectURL(file));
    element.loop = true;
    this.start(function (context) {
      return context.createMediaElementSource(element);
    }, true);
    this.element = element;
    this.status = "song: " + file.name;
    return element.play();
  },

  // the sound of another tab (or the whole screen), picked in the browser's
  // share dialog with "share audio" ticked
  useSharedSound: async function () {
    var stream = await navigator.mediaDevices.getDisplayMedia({
      video: true, // the browser requires it; it is stopped right away
      audio: true,
    });
    stream.getVideoTracks().forEach(function (track) {
      track.stop();
    });
    if (!stream.getAudioTracks().length) {
      throw new Error("no sound shared: tick 'share audio' in the dialog");
    }
    // the tab already plays its sound, so it isn't played again here
    this.start(function (context) {
      return context.createMediaStreamSource(stream);
    }, false);
    this.stream = stream;
    this.status = "sound from a tab";
    var self = this;
    stream.getAudioTracks()[0].addEventListener("ended", function () {
      self.stop();
    });
  },

  start: function (makeSource, playIt) {
    this.stop();
    if (!this.context) {
      this.context = new AudioContext();
      this.splitter = this.context.createChannelSplitter(2);
      for (var ch = 0; ch < 2; ch++) {
        var analyser = this.context.createAnalyser();
        analyser.fftSize = 2048;
        // a little smoothing, but not so much that the kicks get blurred
        analyser.smoothingTimeConstant = 0.4;
        this.splitter.connect(analyser, ch);
        this.analysers.push(analyser);
        this.spectra.push(new Float32Array(analyser.frequencyBinCount));
      }
    }
    this.context.resume();
    this.source = makeSource(this.context);
    this.source.connect(this.splitter);
    if (playIt) {
      this.source.connect(this.context.destination);
    }
    var self = this;
    this.timer = setInterval(function () {
      self.sample();
    }, 33);
  },

  stop: function () {
    clearInterval(this.timer);
    this.timer = null;
    if (this.source) {
      this.source.disconnect();
      this.source = null;
    }
    if (this.element) {
      this.element.pause();
      URL.revokeObjectURL(this.element.src);
      this.element = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach(function (track) {
        track.stop();
      });
      this.stream = null;
    }
    this.data.fill(0);
    music.receive(this.data);
    this.status = "nothing playing";
  },

  // loudness (not decibels) of each band, like Wallpaper Engine's values.
  // Above 200 Hz it is tilted up 3 dB an octave, since music has far less
  // energy in the highs; music.update evens out the overall level.
  sample: function () {
    var binHz = this.context.sampleRate / this.analysers[0].fftSize;
    for (var ch = 0; ch < 2; ch++) {
      this.analysers[ch].getFloatFrequencyData(this.spectra[ch]);
    }
    // a mono source only fills the left channel
    var right = this.isSilent(this.spectra[1]) ? this.spectra[0] : this.spectra[1];
    for (ch = 0; ch < 2; ch++) {
      var spectrum = ch ? right : this.spectra[0];
      for (var band = 0; band < 64; band++) {
        var from = Math.floor(WEB_BAND_EDGES[band] / binHz);
        var to = Math.max(from, Math.floor(WEB_BAND_EDGES[band + 1] / binHz));
        var sum = 0;
        for (var bin = from; bin <= to; bin++) {
          sum += Math.pow(10, spectrum[bin] / 20);
        }
        var tilt = Math.sqrt(Math.max(1, WEB_BAND_EDGES[band] / 200));
        this.data[ch * 64 + band] = Math.min((sum / (to - from + 1)) * 6 * tilt, 1);
      }
    }
    music.receive(this.data);
  },

  isSilent: function (spectrum) {
    for (var i = 0; i < spectrum.length; i++) {
      if (spectrum[i] > -140) {
        return false;
      }
    }
    return true;
  },
};
