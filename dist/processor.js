"use strict";
(() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res, err) => function __init() {
    if (err) throw err[0];
    try {
      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
    } catch (e) {
      throw err = [e], e;
    }
  };
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };

  // src/focus.ts
  var Focus;
  var init_focus = __esm({
    "src/focus.ts"() {
      "use strict";
      Focus = class {
        lo = 0;
        hi = 0;
        mid = 0;
        side = 0;
        voice = 1;
        bed = 1;
        a = 1;
        b = 1;
        set(voice, bed) {
          this.a = voice;
          this.b = bed;
        }
        process(l, r) {
          if (this.voice === 1 && this.bed === 1 && this.a === 1 && this.b === 1)
            return;
          for (let i = 0; i < l.length; i++) {
            const m = (l[i] + r[i]) * 0.5, s = (l[i] - r[i]) * 0.5;
            this.lo += 0.01944 * (m - this.lo);
            this.hi += 0.4076 * (m - this.hi);
            const band = this.hi - this.lo;
            this.mid += 2e-3 * (band * band - this.mid);
            this.side += 2e-3 * (s * s - this.side);
            const center = band * this.mid / (this.mid + 2 * this.side + 1e-12);
            this.voice += (this.a - this.voice) * 3e-3;
            this.bed += (this.b - this.bed) * 3e-3;
            const cut = (this.voice - this.bed) * center;
            l[i] = l[i] * this.bed + cut;
            r[i] = r[i] * this.bed + cut;
          }
          if (Math.abs(this.voice - this.a) < 1e-6) this.voice = this.a;
          if (Math.abs(this.bed - this.b) < 1e-6) this.bed = this.b;
        }
      };
    }
  });

  // src/processor.ts
  var require_processor = __commonJS({
    "src/processor.ts"() {
      init_focus();
      var Line = class extends AudioWorkletProcessor {
        focus = new Focus();
        running = true;
        cap = sampleRate * 181;
        // Absolute one-second slots keep both read taps valid when resizing.
        pages = new Array(181);
        spare = [];
        used = 0;
        slot = -1;
        oldest = 0;
        history = 0;
        offset = 0;
        ring = new Float32Array(0);
        resize(count) {
          const keep = Math.max(
            6,
            count,
            1 + Math.ceil(
              Math.max(this.delay, this.target, this.fade ? this.next : 0) / sampleRate
            )
          );
          while (this.used + this.spare.length > keep) {
            if (this.spare.length) this.spare.pop();
            else this.retire();
          }
          this.history = Math.min(
            this.history,
            Math.max(0, (this.used - 1) * sampleRate + this.offset)
          );
        }
        retire() {
          const page = this.pages[this.oldest];
          this.pages[this.oldest] = void 0;
          this.oldest = (this.oldest + 1) % 181;
          this.used--;
          return page;
        }
        advance() {
          this.slot = (this.slot + 1) % 181;
          this.ring = this.spare.pop() ?? this.retire();
          this.pages[this.slot] = this.ring;
          this.used++;
          this.offset = 0;
          this.history = Math.min(this.history, (this.used - 1) * sampleRate);
        }
        read(lag, ch) {
          const pos = this.offset - lag;
          if (pos >= 0) return this.ring[pos * 2 + ch];
          const back = Math.ceil(-pos / sampleRate);
          return this.pages[(this.slot + 181 - back) % 181][(pos + back * sampleRate) * 2 + ch];
        }
        written = 0;
        delay = 0;
        target = 0;
        next = 0;
        fade = 0;
        mono = false;
        blend = 0;
        block = new Float32Array(120);
        side = new Float32Array(120);
        sideSum = 0;
        sum = 0;
        count = 0;
        energy = 0;
        peak = 0;
        constructor() {
          super();
          for (let i = 0; i < 6; i++)
            this.spare.push(new Float32Array(sampleRate * 2));
          this.advance();
          this.port.onmessage = ({ data }) => {
            if (data.stop) {
              this.running = false;
              this.pages.fill(void 0);
              this.spare.length = this.used = this.history = 0;
              this.ring = new Float32Array();
              return;
            }
            if (!this.running) return;
            if (data.flush) {
              this.history = this.target = this.next = this.delay = this.fade = 0;
              return;
            }
            if (data.page) {
              if (this.used + this.spare.length < 181 && data.page.length === sampleRate * 2)
                this.spare.push(data.page);
              return;
            }
            if (data.keep) {
              this.resize(data.keep);
              return;
            }
            this.target = Math.round(data.ms * sampleRate / 1e3);
            this.mono = data.mono;
            this.focus.set(data.voice ?? 1, data.bed ?? 1);
          };
        }
        process(inputs, outputs) {
          if (!this.running) return false;
          const [l, r = l] = inputs[0], out = outputs[0];
          for (let i = 0; i < out[0].length; i++) {
            const a = l?.[i] ?? 0, b = r?.[i] ?? 0, v = (a + b) * 0.5, pos = this.offset;
            this.ring[pos * 2] = a;
            this.ring[pos * 2 + 1] = b;
            if (!this.fade && this.target !== this.delay && this.target <= (this.used + this.spare.length - 1) * sampleRate && this.history >= this.target) {
              this.next = this.target;
              this.fade = 2400;
            }
            for (let j = 0; j < 2; j++) {
              const old = this.read(this.delay, j);
              out[j][i] = this.fade ? old + (this.read(this.next, j) - old) * (1 - this.fade / 2400) : old;
            }
            this.blend = this.mono ? Math.min(1, this.blend + 1 / 256) : Math.max(0, this.blend - 1 / 256);
            if (this.blend) {
              const mid = (out[0][i] + out[1][i]) * 0.5;
              for (let j = 0; j < 2; j++) out[j][i] += (mid - out[j][i]) * this.blend;
            }
            if (this.fade && !--this.fade) this.delay = this.next;
            this.written++;
            this.history++;
            if (++this.offset === sampleRate) this.advance();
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
                  available: Math.min(
                    this.used + this.spare.length - 1,
                    this.history / sampleRate
                  ),
                  pages: this.used + this.spare.length,
                  fading: this.fade > 0,
                  applied: this.delay * 1e3 / sampleRate
                });
                this.energy = this.peak = 0;
              }
            }
          }
          this.focus.process(out[0], out[1]);
          return true;
        }
      };
      registerProcessor("line", Line);
    }
  });
  require_processor();
})();
