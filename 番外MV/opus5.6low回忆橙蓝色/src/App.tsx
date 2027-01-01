import { useCallback, useEffect, useRef, useState } from "react";
import songUrl from "./mv/assets/song.mp3";
import { DURATION, Engine } from "./mv/engine";
import { exportMp4 } from "./mv/export";
import { SHOTS } from "./mv/shots";

const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
type Exp = { state: "run"; p: number } | { state: "done" } | { state: "err"; msg: string } | null;

export default function App() {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), au = useRef<HTMLAudioElement>(null), eng = useRef<Engine | null>(null);
  const bar = useRef<HTMLDivElement>(null), clock = useRef<HTMLSpanElement>(null), clk = useRef({ a: 0, at: 0 }), busy = useRef(false), cancel = useRef(false), started = useRef(false);
  const [load, setLoad] = useState(0), [ready, setReady] = useState(false), [fail, setFail] = useState(""), [play, setPlay] = useState(false), [begun, setBegun] = useState(false), [ui, setUi] = useState(true), [ly, setLy] = useState(true), [exp, setExp] = useState<Exp>(null);

  useEffect(() => {
    const c = document.createElement("canvas"); c.className = "block h-full w-full"; cv.current?.replaceWith(c); cv.current = c;
    let raf = 0, dead = false, poster = false, e: Engine;
    try { e = new Engine(c, SHOTS); } catch { setFail("这台设备没有开启 WebGL，无法播放。请换用新版 Chrome、Edge 或 Safari。"); return; }
    eng.current = e; const manual = new URLSearchParams(location.search).has("manual");
    const size = () => { if (busy.current || manual) return; const r = box.current!.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2); let w = Math.min(1920, r.width * d); w = Math.max(640, w); e.setSize(w, (w * 9) / 16); poster = false; };
    const ro = new ResizeObserver(size); ro.observe(box.current!);
    const loop = () => {
      if (dead) return; raf = requestAnimationFrame(loop); if (!e.ready || busy.current || manual) return; const a = au.current!;
      // 用 performance.now 平滑 currentTime 的台阶
      const now = performance.now() / 1000, k = clk.current; let T = a.currentTime; if (!a.paused) { const est = k.a + (now - k.at); if (Math.abs(est - T) > 0.08) { k.a = T; k.at = now; } else T = est; } else { k.a = T; k.at = now; }
      if (a.paused && T === 0 && !started.current) { if (!poster) { e.lyrics = false; e.render(52.3); e.lyrics = true; poster = true; } return; } e.render(T); if (bar.current) bar.current.style.width = `${(T / DURATION) * 100}%`; if (clock.current) clock.current.textContent = `${fmt(T)} / ${fmt(DURATION)}`;
    };
    size(); e.load((p) => !dead && setLoad(p)).then(() => { if (dead) return; size(); setReady(true); (window as unknown as Record<string, unknown>).__mv = { eng: e, exp: (w: number, h: number, d: number) => exportMp4(e, songUrl, () => {}, () => false, w, h, d), render: (t: number, w = 1280, h = 720) => { e.setSize(w, h); e.render(t); } }; loop(); }).catch((x) => setFail(`加载失败：${x?.message ?? x}`));
    return () => { dead = true; cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);
  useEffect(() => { if (eng.current) eng.current.lyrics = ly; }, [ly]);

  const toggle = useCallback(() => { const a = au.current!; if (!eng.current?.ready || busy.current) return; if (a.paused) { if (a.currentTime > DURATION - 0.15) a.currentTime = 0; started.current = true; a.play().catch(() => setFail("浏览器拦截了声音播放，请再点一次。")); setBegun(true); } else a.pause(); }, []);
  const seek = useCallback((t: number) => { if (!busy.current) au.current!.currentTime = Math.max(0, Math.min(DURATION - 0.05, t)); }, []);
  const full = useCallback(() => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.target as HTMLElement).tagName === "BUTTON" && e.code === "Space") return; if (e.code === "Space") { e.preventDefault(); toggle(); } else if (e.code === "ArrowRight") seek(au.current!.currentTime + 3); else if (e.code === "ArrowLeft") seek(au.current!.currentTime - 3); else if (e.key === "f") full(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [toggle, seek, full]);
  useEffect(() => { let id = 0; const wake = () => { setUi(true); clearTimeout(id); id = window.setTimeout(() => setUi(false), 2400); }; wake(); window.addEventListener("pointermove", wake); window.addEventListener("pointerdown", wake); window.addEventListener("keydown", wake); return () => { clearTimeout(id); window.removeEventListener("pointermove", wake); window.removeEventListener("pointerdown", wake); window.removeEventListener("keydown", wake); }; }, []);

  const doExport = async () => {
    if (busy.current || !eng.current?.ready) return; au.current!.pause(); busy.current = true; cancel.current = false; setExp({ state: "run", p: 0 }); eng.current.lyrics = ly;
    try { const b = await exportMp4(eng.current, songUrl, (p) => setExp({ state: "run", p }), () => cancel.current); if (b) { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "把回忆拼好给你.mp4"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); setExp({ state: "done" }); } else setExp(null); }
    catch (x) { setExp({ state: "err", msg: x instanceof Error ? x.message : String(x) }); } finally { busy.current = false; }
  };
  const show = !play || ui; const btn = "rounded-full px-3 py-2 text-sm text-[#fff4df] transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-[#ffb14d]";
  return (
    <main className={`grid h-dvh place-items-center overflow-hidden bg-[#0b1230] ${play && !ui ? "cursor-none" : ""}`}>
      <div ref={box} className="relative aspect-video overflow-hidden" style={{ width: "min(100vw, calc(100dvh * 16 / 9))" }}>
        <canvas ref={cv} className="block h-full w-full" />
        <audio ref={au} src={songUrl} preload="auto" onPlay={() => setPlay(true)} onPause={() => setPlay(false)} onEnded={() => setPlay(false)} />
        <button aria-label={play ? "暂停" : "播放"} onClick={toggle} className="absolute inset-0 h-full w-full cursor-[inherit] outline-none" />
        {!begun && !fail && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center bg-[#0b1230]/25">
            <div className="flex h-full flex-col items-center justify-between py-[7%]">
              <h1 className="mv-font text-[clamp(28px,9vmin,96px)] leading-none text-[#fff4df] [text-shadow:0_4px_18px_rgba(11,18,48,.7)]">把回忆拼好给你</h1>
              {ready ? <span className="mv-font rounded-full bg-[#ff8a3a] px-[4vmin] py-[1.6vmin] text-[clamp(16px,3.2vmin,30px)] text-[#1b2a6b]">开始播放</span>
                : <span className="h-2 w-[38vmin] overflow-hidden rounded-full bg-white/20" role="progressbar" aria-valuenow={Math.round(load * 100)}><span className="block h-full rounded-full bg-[#ff8a3a] transition-[width]" style={{ width: `${load * 100}%` }} /></span>}
            </div>
          </div>)}
        {fail && <div className="absolute inset-0 grid place-items-center bg-[#0b1230] p-8 text-center text-[#fff4df]">{fail}</div>}
        {ready && !exp && (
          <div className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0b1230]/90 to-transparent px-[2.5%] pb-2 pt-10 transition-opacity duration-300 ${show && begun ? "opacity-100" : "pointer-events-none opacity-0"}`}>
            <div className="group relative h-5 cursor-pointer" onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); seek(((e.clientX - r.left) / r.width) * DURATION); e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={(e) => { if (e.buttons) { const r = e.currentTarget.getBoundingClientRect(); seek(((e.clientX - r.left) / r.width) * DURATION); } }}>
              <div className="absolute inset-x-0 top-2 h-1.5 overflow-hidden rounded-full bg-white/25"><div ref={bar} className="h-full bg-[#ff8a3a]" /></div>
              {SHOTS.slice(1).map((s) => <i key={s.id} className="absolute top-2 h-1.5 w-px bg-[#0b1230]/70" style={{ left: `${(s.t0 / DURATION) * 100}%` }} />)}
            </div>
            <div className="flex items-center gap-1">
              <button className={btn} onClick={toggle}>{play ? "暂停" : "播放"}</button><span ref={clock} className="px-2 text-sm tabular-nums text-[#fff4df]/80" /><span className="flex-1" />
              <button className={btn} aria-pressed={ly} onClick={() => setLy((v) => !v)}>{ly ? "隐藏歌词" : "显示歌词"}</button><button className={btn} onClick={full}>全屏</button><button className={btn} onClick={doExport}>导出 MP4</button>
            </div>
          </div>)}
        {exp && (
          <div className="absolute inset-0 grid place-items-center bg-[#0b1230]/70 p-6 text-[#fff4df]"><div className="flex w-[min(420px,80%)] flex-col items-center gap-4 text-center">
            {exp.state === "run" && <><p>正在逐帧导出 1080p，请保持页面在前台：{Math.round(exp.p * 100)}%</p><div className="h-2 w-full overflow-hidden rounded-full bg-white/20"><div className="h-full bg-[#ff8a3a]" style={{ width: `${exp.p * 100}%` }} /></div><button className={btn} onClick={() => (cancel.current = true)}>取消</button></>}
            {exp.state === "done" && <><p>导出完成，MP4 已开始下载。</p><button className={btn} onClick={() => setExp(null)}>返回</button></>}
            {exp.state === "err" && <><p>导出失败：{exp.msg}</p><button className={btn} onClick={() => setExp(null)}>返回</button></>}
          </div></div>)}
      </div>
    </main>
  );
}
