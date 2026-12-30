import { useCallback, useEffect, useRef, useState } from 'react';
import { Engine } from './mv/engine';
import { DUR } from './mv/shots';
import { drawLine, parseLyrics, SLOT_COUNT } from './mv/overlay';

let shared: { e: Engine; ready: Promise<void> } | null = null;
const getEngine = () => { if (!shared) { const e = new Engine(); shared = { e, ready: e.init() }; if (location.hash === '#dev') (window as unknown as { __mv: Engine }).__mv = e; } return shared; };
const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const KEY = 'sun-mv-lyrics';
/** 字幕样式实时预览：用输入框里的第一句；没填时用一句示例文字 */
function Preview({ text }: { text: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const first = parseLyrics(text)[0]?.s ?? '字幕样式预览', ln = parseLyrics(first)[0]; let raf = 0; const t0 = performance.now();
    const tick = () => { const c = ref.current; if (!c) return; const g = c.getContext('2d')!, t = ((performance.now() - t0) / 1000) % 3.2; g.clearRect(0, 0, c.width, c.height); g.save(); const n = [...ln.s].length, w = n * Math.min(66, 1480 / n) * 1.04 + 220, k = Math.min(1, c.width / w); g.translate(c.width / 2, 0); g.scale(k, k); g.translate(-960, 0); drawLine(g, ln, t, t / 0.49, 960, 100 / k); g.restore(); raf = requestAnimationFrame(tick); };
    tick(); return () => cancelAnimationFrame(raf);
  }, [text]);
  return <canvas ref={ref} width={920} height={200} className="mt-4 w-full rounded-2xl bg-[#5d6fb8]" aria-label="字幕样式预览" />;
}
const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;

export default function App() {
  const box = useRef<HTMLDivElement>(null), wrap = useRef<HTMLDivElement>(null), stop = useRef(false), hide = useRef(0), file = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<'load' | 'ready' | 'fail'>('load'), [started, setStarted] = useState(false), [playing, setPlaying] = useState(false), [t, setT] = useState(0), [ui, setUi] = useState(true), [muted, setMuted] = useState(false);
  const [panel, setPanel] = useState<'none' | 'lyrics' | 'export'>('none'), [text, setText] = useState(''), [count, setCount] = useState(0), [prog, setProg] = useState<number | null>(null), [msg, setMsg] = useState(''), [res, setRes] = useState('1080-30');
  const e = getEngine().e;

  useEffect(() => {
    const { e, ready } = getEngine(), el = box.current!; e.canvas.className = 'block h-full w-full'; el.appendChild(e.canvas); e.onTick = (q, p) => { setT(q); setPlaying(p); };
    const fit = () => { const r = el.getBoundingClientRect(); if (r.width) e.resize(r.width, r.height); }; const ro = new ResizeObserver(fit);
    ready.then(() => { let saved = ''; try { saved = localStorage.getItem(KEY) ?? ''; } catch { /* 隐私模式 */ } setText(saved); setCount(e.setLyrics(saved)); ro.observe(el); setState('ready'); }).catch((x) => { console.error(x); setState('fail'); }); return () => ro.disconnect();
  }, []);
  const toggle = useCallback(() => { if (e.busy) return; setStarted(true); setPanel('none'); if (e.playing) e.pause(); else void e.play(); }, [e]);
  const full = useCallback(() => { if (document.fullscreenElement) void document.exitFullscreen(); else void wrap.current?.requestFullscreen?.(); }, []);
  useEffect(() => {
    const k = (v: KeyboardEvent) => { if (state !== 'ready' || /TEXTAREA|SELECT|INPUT|BUTTON/.test((v.target as HTMLElement).tagName)) return; if (v.code === 'Space') { v.preventDefault(); toggle(); } if (v.code === 'ArrowRight') e.seek(e.now() + 5); if (v.code === 'ArrowLeft') e.seek(e.now() - 5); if (v.key === 'f') full(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [e, state, toggle, full]);
  const wake = () => { setUi(true); clearTimeout(hide.current); hide.current = window.setTimeout(() => setUi(false), 2200); };
  const apply = () => { setCount(e.setLyrics(text)); try { localStorage.setItem(KEY, text); } catch { /* 隐私模式 */ } setPanel('none'); };
  const doExport = async () => {
    stop.current = false; setMsg(''); setProg(0); const [h, fps] = res.split('-').map(Number);
    try { const b = await e.export({ w: (h * 16) / 9, h, fps }, setProg, () => stop.current); if (b) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = '别看我只是一只羊_MV.mp4'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); setMsg(`已导出，${(b.size / 1048576).toFixed(0)} MB`); } else setMsg('已取消'); } catch (x) { setMsg(`导出失败：${x instanceof Error ? x.message : String(x)}`); } setProg(null);
  };
  const show = ui || !playing, btn = 'grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#fff3dc] transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-[#ffc24a]', solid = 'h-11 rounded-full bg-[#ffb52e] px-6 text-[#4a1d10] transition-colors hover:bg-[#ffc95c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb52e]';

  return (
    <div ref={wrap} className="grid h-dvh w-screen place-items-center overflow-hidden bg-[#1b1420]" onPointerMove={wake} onPointerDown={wake}>
      <main className="relative aspect-video w-[min(100vw,177.78dvh)] overflow-hidden bg-[#2a1f2d]" style={{ cursor: show ? 'default' : 'none' }}>
        <div ref={box} className="absolute inset-0" onClick={() => state === 'ready' && started && toggle()} />
        {state !== 'ready' && <div className="absolute inset-0 grid place-items-center bg-[#2a1f2d] px-6 text-center text-lg text-[#ffe2a8]">{state === 'load' ? '正在缠毛线…' : '画面没能启动。请确认浏览器已开启 WebGL 2，然后刷新页面。'}</div>}
        {state === 'ready' && !started && (
          <button onClick={toggle} aria-label="播放" className="group absolute inset-0 grid place-items-center focus-visible:outline-none">
            <span className="grid h-24 w-24 place-items-center rounded-full bg-[#ffb52e] text-[#5a2413] shadow-[0_10px_40px_rgba(90,36,19,.45)] transition-transform duration-300 group-hover:scale-110 group-focus-visible:ring-4 group-focus-visible:ring-white max-sm:h-16 max-sm:w-16"><svg viewBox="0 0 24 24" className="ml-1.5 h-10 w-10 max-sm:h-7 max-sm:w-7" fill="currentColor" aria-hidden><path d="M7 4.6c0-1.2 1.3-1.9 2.3-1.2l10.2 7.2c.9.6.9 2 0 2.6L9.300 20.500C8.300 21.200 7 20.500 7 19.300z" /></svg></span>
          </button>
        )}
        {state === 'ready' && !started && count === 0 && panel === 'none' && (
          <button onClick={() => setPanel('lyrics')} className="absolute top-[59%] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-[#ffcf5a] bg-[#b92d1e] px-6 py-2.5 text-lg text-[#fff3dc] shadow-lg transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-white max-sm:top-[74%] max-sm:px-4 max-sm:py-1 max-sm:text-sm">粘贴歌词，开启字幕</button>
        )}
      </main>
      {state === 'ready' && (
        <div className={`fixed inset-x-0 bottom-0 flex items-center gap-1 bg-gradient-to-t from-[#1b1420]/85 to-transparent px-3 pb-3 pt-10 text-sm text-[#fff3dc] transition-opacity duration-300 sm:gap-2 sm:px-6 ${show && prog === null ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
          <button className={btn} onClick={toggle} aria-label={playing ? '暂停' : '播放'}><Icon d={playing ? 'M8 5v14M16 5v14' : 'M8 5l11 7-11 7z'} /></button>
          <span className="w-10 shrink-0 text-right tabular-nums">{mmss(t)}</span>
          <input type="range" min={0} max={DUR} step={0.01} value={Math.min(t, DUR)} onChange={(v) => { setStarted(true); e.seek(+v.target.value); }} aria-label="播放进度" className="h-11 min-w-0 flex-1 cursor-pointer accent-[#ffb52e]" />
          <span className="w-10 shrink-0 tabular-nums max-sm:hidden">{mmss(DUR)}</span>
          <button className={btn} onClick={() => { e.mute(!muted); setMuted(!muted); }} aria-label={muted ? '取消静音' : '静音'}><Icon d={muted ? 'M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6' : 'M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 010 6M19.500 6.500a8 8 0 010 11'} /></button>
          <button className={`${btn} w-auto! px-3`} onClick={() => { e.pause(); setPanel(panel === 'lyrics' ? 'none' : 'lyrics'); }}>字幕</button>
          <button className={`${btn} w-auto! px-3 whitespace-nowrap`} onClick={() => { e.pause(); setMsg(''); setPanel(panel === 'export' ? 'none' : 'export'); }}>导出 MP4</button>
          <button className={`${btn} max-sm:hidden`} onClick={full} aria-label="全屏"><Icon d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></button>
        </div>
      )}
      {panel !== 'none' && (
        <div className="fixed inset-0 z-10 grid place-items-center bg-[#1b1420]/60 p-4" onClick={(v) => v.target === v.currentTarget && prog === null && setPanel('none')}>
          <section role="dialog" aria-modal="true" aria-label={panel === 'lyrics' ? '字幕' : '导出 MP4'} className="max-h-full w-full max-w-lg overflow-auto rounded-3xl bg-[#fff6e4] p-6 text-[#4a2a22]">
            {panel === 'lyrics' ? (<>
              <h2 className="text-2xl">字幕</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-[#7a4a3a]">粘贴你自己的中文歌词，一行一句，会对到人声的 {SLOT_COUNT} 个乐句上逐字点亮；带时间戳的 LRC 按原时间显示。歌词只保存在这台设备上。</p>
              <textarea value={text} onChange={(v) => setText(v.target.value)} rows={7} aria-label="歌词文本" placeholder="一行一句" className="mt-4 w-full resize-none rounded-2xl border-2 border-[#e8cfa6] bg-white p-4 text-base leading-relaxed outline-none focus:border-[#ffb52e]" />
              <Preview text={text} />
              <input ref={file} type="file" accept=".lrc,.txt" className="hidden" onChange={async (v) => { const f = v.target.files?.[0]; if (f) setText(await f.text()); v.target.value = ''; }} />
              <div className="mt-4 flex flex-wrap items-center gap-3"><button className={solid} onClick={apply}>应用字幕</button><button className="h-11 rounded-full px-4 hover:bg-[#f3e0bd]" onClick={() => file.current?.click()}>选择 LRC / TXT 文件</button>{count > 0 && <span className="text-sm text-[#7a4a3a]">当前 {count} 句</span>}</div>
            </>) : (<>
              <h2 className="text-2xl">导出 MP4</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-[#7a4a3a]">逐帧渲染并混入原曲，字幕会一起写进画面。请用最新版 Chrome 或 Edge，导出时让这个标签页保持在前台。</p>
              {prog === null ? <div className="mt-5 flex flex-wrap items-center gap-3"><select value={res} onChange={(v) => setRes(v.target.value)} aria-label="画质" className="h-11 rounded-full border-2 border-[#e8cfa6] bg-white px-4"><option value="1080-30">1080p · 30 帧</option><option value="1080-60">1080p · 60 帧</option><option value="720-30">720p · 30 帧</option></select><button className={solid} onClick={doExport}>开始导出</button></div>
                : <div className="mt-5"><div className="h-3 overflow-hidden rounded-full bg-[#ecd8b2]"><div className="h-full rounded-full bg-[#ffb52e]" style={{ width: `${prog * 100}%` }} /></div><div className="mt-3 flex items-center justify-between"><span className="tabular-nums">{Math.round(prog * 100)}%</span><button className="h-11 rounded-full px-4 hover:bg-[#f3e0bd]" onClick={() => (stop.current = true)}>取消</button></div></div>}
              {msg && <p role="status" className="mt-4 text-[15px]">{msg}</p>}
            </>)}
          </section>
        </div>
      )}
    </div>
  );
}
