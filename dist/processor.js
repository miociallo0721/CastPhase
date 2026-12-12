"use strict";
(() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };

  // src/processor.ts
  var require_processor = __commonJS({
    "src/processor.ts"() {
      var Line = class extends AudioWorkletProcessor {
        running = true;
        cap = sampleRate * 181;
        ring = new Float32Array(this.cap * 2);
        written = 0;
        delay = 0;
        target = 0;
        next = 0;
        fade = 0;
        mono = false;
        block = new Float32Array(120);
        side = new Float32Array(120);
        sideSum = 0;
        sum = 0;
        count = 0;
        energy = 0;
        peak = 0;
        constructor() {
          super();
          this.port.onmessage = ({ data }) => {
            if (data.stop) {
              this.running = false;
              this.ring = new Float32Array();
              return;
            }
            this.target = Math.round(data.ms * sampleRate / 1e3);
            this.mono = data.mono;
          };
        }
        process(inputs, outputs) {
          if (!this.running) return false;
          const [l, r = l] = inputs[0], out = outputs[0];
          for (let i = 0; i < out[0].length; i++) {
            const a = l?.[i] ?? 0, b = r?.[i] ?? 0, v = (a + b) * 0.5, pos = this.written % this.cap;
            this.ring[pos * 2] = this.mono ? v : a;
            this.ring[pos * 2 + 1] = this.mono ? v : b;
            if (!this.fade && this.target !== this.delay && this.written >= this.target) {
              this.next = this.target;
              this.fade = 2400;
            }
            for (let j = 0; j < 2; j++) {
              const old = this.ring[(pos - this.delay + this.cap) % this.cap * 2 + j];
              out[j][i] = this.fade ? old + (this.ring[(pos - this.next + this.cap) % this.cap * 2 + j] - old) * (1 - this.fade / 2400) : old;
            }
            if (this.fade && !--this.fade) this.delay = this.next;
            this.written++;
            this.sum += v;
            this.sideSum += (a - b) * 0.5;
            this.count++;
            this.energy += v * v;
            this.peak = Math.max(this.peak, Math.abs(a), Math.abs(b));
            const frame = currentFrame + i;
            if (frame % 8 === 7) {
              const index = Math.floor(frame / 8) % 120;
              this.block[index] = this.sum / this.count;
              this.side[index] = this.sideSum / this.count;
              this.sideSum = 0;
              this.sum = this.count = 0;
              if (index === 119) {
                this.port.postMessage({
                  p: this.block,
                  side: this.side,
                  t: Math.floor(frame / 960),
                  rms: Math.sqrt(this.energy / 960),
                  peak: this.peak,
                  available: Math.min(180, this.written / sampleRate),
                  applied: this.delay / 48
                });
                this.energy = this.peak = 0;
              }
            }
          }
          return true;
        }
      };
      registerProcessor("line", Line);
    }
  });
  require_processor();
})();
