"use client";
// The trip poster sheet: a full-screen preview of the "Been there." poster, a row of templates
// to choose from, and one button to save or share the image.
import { useEffect, useRef, useState } from "react";
import { drawPoster, loadPosterFonts, posterTemplates, type PosterData, type PosterTemplate } from "./poster-canvas";

type Lang = "en" | "zh";

const copy = {
  zh: { title: "我的旅途海报", save: "保存或分享", saving: "生成中…", close: "关闭", failed: "没存成功，再试一次。", template: "模板" },
  en: { title: "My trip poster", save: "Save or share", saving: "Making it…", close: "Close", failed: "That didn't save. Try again.", template: "Template" },
};

export function PosterSheet({ lang, data, onClose }: { lang: Lang; data: PosterData; onClose: () => void }) {
  const c = copy[lang];
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [template, setTemplate] = useState<PosterTemplate>("glow");
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Fonts first, so the first drawing already uses them.
  useEffect(() => {
    let cancelled = false;
    loadPosterFonts().then(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (ready && canvasRef.current) drawPoster(canvasRef.current, template, data);
  }, [ready, template, data]);

  // On phones the share sheet has "Save Image"; elsewhere the picture downloads.
  const save = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setSaving(true);
    setError("");
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("blob");
      const file = new File([blob], "been-there.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "Been there." }).catch((shareError: unknown) => {
          if ((shareError as { name?: string })?.name !== "AbortError") throw shareError;
        });
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "been-there.png";
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }
    } catch {
      setError(c.failed);
    }
    setSaving(false);
  };

  return (
    <div className="fixed inset-x-0 top-0 z-[85] flex h-[100lvh] flex-col bg-[#ecebe8]" role="dialog" aria-modal="true" aria-label={c.title}>
      <div className="mx-auto flex w-full max-w-md items-center justify-between px-5 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <button data-back className="glass-btn grid h-10 w-10 place-items-center rounded-full text-slate-900 transition active:scale-90" onClick={onClose} aria-label={c.close}>
          <span className="material-symbols-outlined" style={{ fontSize: 20 }}>arrow_back_ios_new</span>
        </button>
        <span className="text-sm font-bold text-slate-500">{c.title}</span>
        <span className="h-10 w-10" />
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center px-5 py-4">
        <canvas
          ref={canvasRef}
          className={`h-full max-h-[62vh] w-auto rounded-xl shadow-[0_24px_50px_-24px_rgba(15,26,102,.55)] transition-opacity duration-300 ${ready ? "opacity-100" : "opacity-0"}`}
          style={{ aspectRatio: "9 / 16" }}
          aria-label="Been there."
        />
      </div>

      <div className="mx-auto w-full max-w-md px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <p className="mb-2 text-xs font-bold text-slate-500">{c.template}</p>
        <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 no-scrollbar">
          {posterTemplates.map((item) => (
            <button
              key={item.id}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold transition active:scale-95 ${template === item.id ? "bg-slate-900 text-white" : "glass-btn text-slate-700"}`}
              onClick={() => setTemplate(item.id)}
              aria-pressed={template === item.id}
            >
              {item[lang]}
            </button>
          ))}
        </div>
        {error && <p className="mt-2 text-sm font-bold text-rose-500" role="alert">{error}</p>}
        <button className="mt-4 w-full rounded-full bg-sky-500 py-4 text-base font-bold text-white shadow-blue transition active:scale-[0.98] disabled:opacity-60" disabled={!ready || saving} onClick={save}>
          {saving ? c.saving : c.save}
        </button>
      </div>
    </div>
  );
}
