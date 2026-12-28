"use client";
// Plays the trip replay full screen, like a story: tap the right side for the next stop, the
// left for the one before, hold to pause, pull down to close. One button makes it a video.
import { useEffect, useRef, useState } from "react";
import { exportReplay } from "./replay-export";
import { drawReplay, loadReplay, replayHeight, replayWidth, type ReplayData, type ReplayFilm } from "./replay-film";

type Lang = "en" | "zh";

const copy = {
  zh: { title: "旅程回放", close: "关闭", make: "生成视频", save: "保存视频", again: "重播", unsupported: "这部手机生成不了视频，可以录屏保存", failed: "没有成功，再试一次" },
  en: { title: "Trip replay", close: "Close", make: "Make a video", save: "Save video", again: "Play again", unsupported: "This phone can't make videos. A screen recording works too", failed: "That didn't work. Try again" },
};

export function ReplayPlayer({ lang, data, onClose }: { lang: Lang; data: ReplayData; onClose: () => void }) {
  const c = copy[lang];
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const barsRef = useRef<HTMLDivElement | null>(null);
  const [film, setFilm] = useState<ReplayFilm | null>(null);
  const [ended, setEnded] = useState(false);
  const [pull, setPull] = useState(0);
  const [exporting, setExporting] = useState<number | null>(null);
  const [video, setVideo] = useState<Blob | null>(null);
  const [error, setError] = useState("");
  const clock = useRef(0);
  const paused = useRef(false);
  const abort = useRef<AbortController | null>(null);
  // The data is taken once, when the player opens, so the film doesn't reload under you.
  const [firstData] = useState(data);

  useEffect(() => {
    let cancelled = false;
    loadReplay(firstData).then((loaded) => {
      if (!cancelled) setFilm(loaded);
    });
    return () => {
      cancelled = true;
      abort.current?.abort();
    };
  }, [firstData]);

  // Keep the screen from scrolling behind.
  useEffect(() => {
    const before = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = before;
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d", { alpha: false });
    if (!film || !canvas || !context) return;
    const scale = Math.min(2, (canvas.clientWidth * window.devicePixelRatio) / replayWidth);
    canvas.width = Math.round(replayWidth * scale);
    canvas.height = Math.round(replayHeight * scale);
    // Someone who prefers less motion starts on the last shot and can still step through.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) clock.current = film.duration;
    let frame = 0;
    let before = performance.now();
    let drawn = -1;
    const tick = (now: number) => {
      const step = Math.min(0.1, (now - before) / 1000);
      before = now;
      if (!paused.current) clock.current = Math.min(film.duration, clock.current + step);
      const t = clock.current;
      if (t !== drawn) {
        drawReplay(context, film, t);
        drawn = t;
        const bars = barsRef.current?.children;
        if (bars)
          film.marks.forEach((mark, index) => {
            const next = film.marks[index + 1] ?? film.duration;
            (bars[index]?.firstElementChild as HTMLElement | null)?.style.setProperty("transform", `scaleX(${Math.min(1, Math.max(0, (t - mark) / (next - mark)))})`);
          });
        setEnded(t >= film.duration);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [film]);

  const step = (direction: 1 | -1) => {
    if (!film) return;
    const t = clock.current;
    const at = film.marks.findLastIndex((mark) => t >= mark);
    // Back restarts this stop first, then goes to the one before, as stories do.
    const target = direction === 1 ? at + 1 : t - film.marks[at] > 1 ? at : at - 1;
    clock.current = target >= film.marks.length ? film.duration : film.marks[Math.max(0, target)];
  };

  const press = useRef<{ x: number; y: number; time: number; pulling: boolean } | null>(null);
  const release = (event: React.PointerEvent, cancelled = false) => {
    const start = press.current;
    press.current = null;
    // Still waiting if a video is being made.
    paused.current = exporting !== null;
    if (!start) return;
    if (start.pulling) {
      if (!cancelled && event.clientY - start.y > 110) onClose();
      else setPull(0);
      return;
    }
    if (cancelled || Date.now() - start.time > 260) return;
    const box = event.currentTarget.getBoundingClientRect();
    step(event.clientX - box.left < box.width / 3 ? -1 : 1);
  };

  const save = async () => {
    if (!film) return;
    setError("");
    if (video) {
      // On phones the share sheet has "Save Video"; elsewhere it downloads.
      const file = new File([video], "been-there.mp4", { type: "video/mp4" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] }).catch((shareError: unknown) => {
          if ((shareError as { name?: string })?.name !== "AbortError") setError(c.failed);
        });
        return;
      }
      const url = URL.createObjectURL(video);
      const link = document.createElement("a");
      link.href = url;
      link.download = "been-there.mp4";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      return;
    }
    const controller = new AbortController();
    abort.current = controller;
    // The film waits while the video is made: one job at a time keeps both smooth.
    paused.current = true;
    setExporting(0);
    try {
      const blob = await exportReplay(film, setExporting, controller.signal);
      if (controller.signal.aborted) return;
      if (blob) setVideo(blob);
      else setError(c.unsupported);
    } catch {
      setError(c.failed);
    }
    paused.current = false;
    setExporting(null);
  };

  const busy = exporting !== null;
  return (
    <div
      className="replay-in fixed inset-x-0 top-0 z-[85] flex h-[100dvh] flex-col bg-[#ecebe8]"
      style={pull ? { background: `rgba(236, 235, 232, ${1 - Math.min(0.6, pull / 600)})` } : undefined}
      role="dialog"
      aria-modal="true"
      aria-label={c.title}
    >
      <div
        className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col items-center px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))]"
        style={{ transform: pull ? `translateY(${pull * 0.7}px) scale(${1 - Math.min(0.12, pull / 2400)})` : undefined, transition: pull ? undefined : "transform 320ms cubic-bezier(0.22, 1, 0.36, 1)" }}
      >
        <div className="relative flex min-h-0 w-full flex-1 items-center justify-center">
          <div
            className="relative max-h-full max-w-full touch-none select-none overflow-hidden rounded-[1.75rem] bg-[#ecebe8] shadow-[0_30px_60px_-30px_rgba(15,26,102,.6)]"
            style={{ aspectRatio: "9 / 16", height: "100%", WebkitTouchCallout: "none" }}
            onPointerDown={(event) => {
              if (busy) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              press.current = { x: event.clientX, y: event.clientY, time: Date.now(), pulling: false };
              paused.current = true;
            }}
            onPointerMove={(event) => {
              const start = press.current;
              if (!start) return;
              const dy = event.clientY - start.y;
              if (!start.pulling && dy > 14 && dy > Math.abs(event.clientX - start.x)) start.pulling = true;
              if (start.pulling) setPull(Math.max(0.01, dy));
            }}
            onPointerUp={release}
            onPointerCancel={(event) => release(event, true)}
          >
            <canvas ref={canvasRef} className={`h-full w-full transition-opacity duration-300 ${film ? "opacity-100" : "opacity-0"}`} aria-label={c.title} />
            {!film && <span className="replay-loading absolute left-1/2 top-1/2 h-16 w-16 rounded-full bg-sky-500" aria-hidden="true" />}
            {/* "Difference" keeps the bars readable on both pale sky and dark photos. */}
            <div ref={barsRef} className="pointer-events-none absolute inset-x-5 top-4 flex gap-1 mix-blend-difference" aria-hidden="true">
              {(film?.marks ?? [0]).map((mark) => (
                <span key={mark} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/25">
                  <span className="block h-full w-full origin-left rounded-full bg-white/80" style={{ transform: "scaleX(0)" }} />
                </span>
              ))}
            </div>
          </div>
        </div>

        {error && <p className="mt-2 text-sm font-bold text-rose-500" role="alert">{error}</p>}
        <div className="mt-3 flex w-full max-w-sm items-center gap-2">
          <button data-back className="glass-btn grid h-[52px] w-[52px] shrink-0 place-items-center rounded-full text-slate-900 transition active:scale-90" onClick={onClose} aria-label={c.close}>
            <span className="material-symbols-rounded" style={{ fontSize: 24 }}>close</span>
          </button>
          <button
            className="relative h-[52px] flex-1 overflow-hidden rounded-full bg-sky-500 text-base font-bold text-white shadow-blue transition active:scale-[0.98] disabled:active:scale-100"
            onClick={save}
            disabled={!film || busy}
          >
            {/* The button fills up as the video is made. */}
            <span className="absolute inset-0 origin-left bg-sky-700 transition-transform duration-200" style={{ transform: `scaleX(${exporting ?? 0})` }} aria-hidden="true" />
            <span className="relative tabular-nums">{busy ? `${Math.round(exporting * 100)}%` : video ? c.save : c.make}</span>
          </button>
          <button
            className={`glass-btn grid h-[52px] w-[52px] shrink-0 place-items-center rounded-full text-slate-900 transition active:scale-90 ${ended ? "" : "opacity-40"}`}
            onClick={() => {
              clock.current = 0;
            }}
            disabled={busy}
            aria-label={c.again}
          >
            <span className="material-symbols-rounded" style={{ fontSize: 24 }}>replay</span>
          </button>
        </div>
      </div>
    </div>
  );
}
