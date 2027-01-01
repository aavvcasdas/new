// 离线逐帧导出：WebCodecs 编码画面 + 原曲音轨，直接在浏览器里封装成 MP4。
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { DURATION, type Engine } from './engine';

export async function exportMp4(eng: Engine, song: string, onP: (p: number) => void, stop: () => boolean, W = 1920, H = 1080, D = DURATION): Promise<Blob | null> {
  if (typeof VideoEncoder === 'undefined' || typeof AudioEncoder === 'undefined') throw new Error('当前浏览器不支持 WebCodecs，请用新版 Chrome 或 Edge 导出');
  const fps = 30, N = Math.round(D * fps);
  const vc: VideoEncoderConfig = { codec: 'avc1.640028', width: W, height: H, bitrate: 14_000_000, framerate: fps };
  if (!(await VideoEncoder.isConfigSupported(vc)).supported) throw new Error('当前浏览器不支持 H.264 编码，请用新版 Chrome 或 Edge 导出');
  const buf = await (await fetch(song)).arrayBuffer(); const ac = new OfflineAudioContext(2, 48000, 48000); const au = await ac.decodeAudioData(buf);
  const acfg: AudioEncoderConfig = { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 256_000 }; const aac = (await AudioEncoder.isConfigSupported(acfg)).supported; if (!aac) acfg.codec = 'opus';
  const target = new ArrayBufferTarget(); const mux = new Muxer({ target, fastStart: 'in-memory', video: { codec: 'avc', width: W, height: H, frameRate: fps }, audio: { codec: aac ? 'aac' : 'opus', sampleRate: 48000, numberOfChannels: 2 } });
  let err: unknown = null; const ve = new VideoEncoder({ output: (c, m) => mux.addVideoChunk(c, m), error: (e) => (err = e) }); ve.configure(vc);
  const ae = new AudioEncoder({ output: (c, m) => mux.addAudioChunk(c, m), error: (e) => (err = e) }); ae.configure(acfg);
  const L = au.getChannelData(0), R = au.getChannelData(au.numberOfChannels > 1 ? 1 : 0), tot = Math.min(L.length, Math.floor(D * 48000));
  for (let i = 0; i < tot; i += 4800) { const n = Math.min(4800, tot - i), d = new Float32Array(n * 2); d.set(L.subarray(i, i + n)); d.set(R.subarray(i, i + n), n); const a = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i / 48000) * 1e6), data: d }); ae.encode(a); a.close(); }
  await ae.flush(); const ow = eng.w, oh = eng.h; eng.setSize(W, H);
  try {
    for (let i = 0; i < N; i++) {
      if (stop()) { ve.close(); ae.close(); return null; } if (err) throw err;
      eng.render(i / fps); const f = new VideoFrame(eng.canvas, { timestamp: Math.round((i / fps) * 1e6), duration: Math.round(1e6 / fps) }); ve.encode(f, { keyFrame: i % 60 === 0 }); f.close();
      while (ve.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 4)); if (i % 3 === 0) { onP(i / N); await new Promise((r) => setTimeout(r, 0)); }
    }
    await ve.flush(); if (err) throw err; ve.close(); ae.close(); mux.finalize(); onP(1); return new Blob([target.buffer], { type: 'video/mp4' });
  } finally { eng.setSize(ow, oh); }
}
