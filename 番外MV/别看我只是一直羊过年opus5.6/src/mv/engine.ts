import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import songUrl from '../assets/song.mp3';
import { World } from './world';
import { drive, DUR } from './shots';
import { Overlay, parseLyrics } from './overlay';
import { PROP_TEXT } from './festive';

export class Engine {
  canvas = document.createElement('canvas'); world = new World(); ov = new Overlay(); ac: AudioContext | null = null; buf!: AudioBuffer; private src: AudioBufferSourceNode | null = null; private gain: GainNode | null = null; private t0 = 0; pos = 0; fresh = true; playing = false; busy = false; muted = false; private raf = 0; onTick: (t: number, playing: boolean) => void = () => {};
  private slow = 0; private last = 0; private scale = 1; private vw = 1280; private vh = 720;
  async init() {
    await document.fonts.load('90px "ZCOOL KuaiLe"', '别看我只是一只羊' + PROP_TEXT).catch(() => {});
    await this.world.init(this.canvas, this.vw, this.vh); const raw = await (await fetch(songUrl)).arrayBuffer(); this.buf = await new OfflineAudioContext(2, 48000, 48000).decodeAudioData(raw); this.still(); this.loop();
  }
  setLyrics(s: string) { this.ov.lines = parseLyrics(s); void document.fonts.load('76px "ZCOOL KuaiLe"', s || '字').catch(() => {}).then(() => { if (!this.playing && !this.busy) this.still(); }); return this.ov.lines.length; }
  resize(cssW: number, cssH: number) { if (this.busy) return; const d = Math.min(2, window.devicePixelRatio || 1); let w = Math.min(1920, Math.round(cssW * d * this.scale)); w = Math.max(640, w - (w % 16)); const h = Math.round((w * 9) / 16); void cssH; if (w === this.vw && h === this.vh) return; this.vw = w; this.vh = h; this.world.resize(w, h); if (!this.playing) this.still(); }
  draw(t: number) { const q = Math.max(0, Math.min(DUR - 0.001, t)); const s = drive(this.world, q); this.world.render(q, this.ov.draw(q)); return s.name; }
  /** 静止画面：首次播放前显示片名镜头作封面 */
  still() { this.draw(this.fresh ? 3.5 : this.pos); }
  now() { return this.playing && this.ac ? Math.max(0, this.ac.currentTime - this.t0 - (this.ac.outputLatency || 0)) : this.pos; }
  private loop = () => {
    this.raf = requestAnimationFrame(this.loop); if (this.busy) return; if (this.playing) {
      const t = this.now(), n = performance.now(), dt = n - this.last; this.last = n; this.draw(t); this.pos = t; this.onTick(t, true);
      // 掉帧时自动降一档分辨率，优先保证卡点
      if (dt > 30 && dt < 400) this.slow++; else this.slow = Math.max(0, this.slow - 0.5); if (this.slow > 45 && this.scale > 0.5) { this.scale *= 0.8; this.slow = 0; const r = this.canvas.getBoundingClientRect(); this.resize(r.width, r.height); }
      if (t >= DUR - 0.02) { this.pause(); this.pos = 0; this.onTick(DUR, false); }
    }
  };
  async play() { if (this.busy || this.playing) return; this.fresh = false; this.ac ??= new AudioContext(); await this.ac.resume(); if (this.pos >= DUR - 0.1) this.pos = 0; this.gain = this.ac.createGain(); this.gain.gain.value = this.muted ? 0 : 1; this.gain.connect(this.ac.destination); this.src = this.ac.createBufferSource(); this.src.buffer = this.buf; this.src.connect(this.gain); this.src.start(0, this.pos); this.t0 = this.ac.currentTime - this.pos; this.last = performance.now(); this.playing = true; this.onTick(this.pos, true); }
  pause() { if (!this.playing) return; this.pos = this.now(); this.playing = false; try { this.src?.stop(); } catch { /* 已停止 */ } this.onTick(this.pos, false); }
  seek(t: number) { this.fresh = false; const p = this.playing; this.pause(); this.pos = Math.max(0, Math.min(DUR - 0.05, t)); if (p) void this.play(); else { this.draw(this.pos); this.onTick(this.pos, false); } }
  mute(m: boolean) { this.muted = m; if (this.gain) this.gain.gain.value = m ? 0 : 1; }

  /** 逐帧渲染 → H.264 → 混入原曲 → MP4。与播放速度无关，不会掉帧。 */
  async export(o: { w: number; h: number; fps: number }, onP: (p: number) => void, stop: () => boolean): Promise<Blob | null> {
    if (!('VideoEncoder' in window)) throw new Error('当前浏览器不支持 WebCodecs，请用最新版 Chrome 或 Edge 导出'); this.pause(); const keep = this.pos, { w, h, fps } = o;
    const pick = async () => { for (const codec of ['avc1.640033', 'avc1.64002a', 'avc1.4d002a', 'avc1.42002a']) { const c: VideoEncoderConfig = { codec, width: w, height: h, bitrate: h >= 1080 ? 18e6 : 10e6, framerate: fps, avc: { format: 'avc' } }; if ((await VideoEncoder.isConfigSupported(c)).supported) return { c, k: 'avc' as const }; } const c: VideoEncoderConfig = { codec: 'vp09.00.41.08', width: w, height: h, bitrate: 14e6, framerate: fps }; if ((await VideoEncoder.isConfigSupported(c)).supported) return { c, k: 'vp9' as const }; throw new Error('这台设备没有可用的视频编码器'); }; const vc = await pick();
    const pa = async () => { if (!('AudioEncoder' in window)) return null; for (const [codec, k] of [['mp4a.40.2', 'aac'], ['opus', 'opus']] as const) { const c: AudioEncoderConfig = { codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 }; if ((await AudioEncoder.isConfigSupported(c)).supported) return { c, k }; } return null; }; const au = await pa(); if (!au) throw new Error('这台设备没有可用的音频编码器');
    this.busy = true; let err: unknown = null; const mux = new Muxer({ target: new ArrayBufferTarget(), fastStart: 'in-memory', video: { codec: vc.k, width: w, height: h, frameRate: fps }, audio: { codec: au.k, sampleRate: 48000, numberOfChannels: 2 } }); const ve = new VideoEncoder({ output: (c, m) => mux.addVideoChunk(c, m), error: (e) => (err = e) }), ae = new AudioEncoder({ output: (c, m) => mux.addAudioChunk(c, m), error: (e) => (err = e) });
    try {
      ve.configure(vc.c); ae.configure(au.c); this.world.resize(w, h); const n = Math.floor(DUR * fps), b = this.buf, L = b.getChannelData(0), Rr = b.getChannelData(Math.min(1, b.numberOfChannels - 1)), end = Math.min(b.length, Math.round(DUR * 48000));
      for (let i = 0; i < end; i += 4800) { const m = Math.min(4800, end - i), d = new Float32Array(m * 2); d.set(L.subarray(i, i + m), 0); d.set(Rr.subarray(i, i + m), m); const a = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: m, numberOfChannels: 2, timestamp: Math.round((i / 48000) * 1e6), data: d }); ae.encode(a); a.close(); }
      for (let i = 0; i < n; i++) { if (stop()) return null; if (err) throw err; this.draw(i / fps); const f = new VideoFrame(this.canvas, { timestamp: Math.round((i / fps) * 1e6), duration: Math.round(1e6 / fps) }); ve.encode(f, { keyFrame: i % (fps * 2) === 0 }); f.close(); while (ve.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 4)); if (i % 3 === 0) { onP(i / n); await new Promise((r) => setTimeout(r, 0)); } }
      await ve.flush(); await ae.flush(); if (err) throw err; mux.finalize(); return new Blob([mux.target.buffer], { type: 'video/mp4' });
    } finally { if (ve.state !== 'closed') ve.close(); if (ae.state !== 'closed') ae.close(); this.busy = false; this.world.resize(this.vw, this.vh); this.pos = keep; this.still(); }
  }
  dispose() { cancelAnimationFrame(this.raf); }
}
