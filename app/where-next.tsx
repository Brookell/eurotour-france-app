"use client";
/* eslint-disable @next/next/no-img-element */
// "Where next": a station board that flips to a city you haven't been to, with its places
// underneath. Tap the board or the button to flip again.
import { useEffect, useRef, useState } from "react";
import { FlapBoard } from "./flap-board";
import { isMorphing } from "./photo-morph";

type Lang = "en" | "zh";
export type NextPlace = { id: string; image: string; title: string; subtitle: string };
export type NextCity = { key: string; city: string; country: string; label: string; places: NextPlace[] };

export const boardColumns = 11;

// The tile beside the home title: a question mark that riffles through letters now and then.
export function WhereNextTile({ label, onOpen }: { label: string; onOpen: () => void }) {
  const [sign, setSign] = useState("?");
  useEffect(() => {
    // "?" → a letter → "?" again; each change riffles the tile.
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") setSign((current) => (current === "?" ? "!" : "?"));
    }, 3600);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <button className="where-next-tile h-[72px] w-[58px] shrink-0 rounded-[14px] transition active:scale-90" onClick={onOpen} aria-label={label} title={label}>
      <FlapBoard lines={[sign]} columns={1} flips={9} className="pointer-events-none h-full w-full" />
    </button>
  );
}

export function WhereNextBoard({
  lang,
  cities,
  start,
  onLand,
  saved,
  onSave,
  onOpenPlace,
  onClose,
}: {
  lang: Lang;
  // Already shuffled, so flipping through never repeats a city until all have come up.
  cities: NextCity[];
  // Where in the list to start: coming back from a place shows the same city again.
  start: number;
  onLand: (index: number) => void;
  saved: string[];
  onSave: (id: string) => void;
  onOpenPlace: (id: string) => void;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(start);
  // Back from one of its places: the board is already on the city, photos and all.
  const [instant] = useState(isMorphing);
  const [landed, setLanded] = useState(instant);
  const railRef = useRef<HTMLDivElement | null>(null);
  const city = cities[index % cities.length];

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

  // Fetch the photos while the board is still flipping, so they're there when it lands.
  useEffect(() => {
    city.places.slice(0, 2).forEach((place) => {
      new Image().src = place.image;
    });
  }, [city]);

  const flip = () => {
    if (!landed) return;
    setLanded(false);
    railRef.current?.scrollTo({ left: 0 });
    setIndex(index + 1);
    onLand(index + 1);
  };

  return (
    <div className={`${instant ? "" : "where-next-in"} fixed inset-0 z-[70] overflow-hidden bg-[#0b1020] text-white`} role="dialog" aria-modal="true" aria-label={lang === "zh" ? "下一站" : "Where next"}>
      {/* The city's own light behind the board. */}
      {city.places[0] && (
        <img key={city.key} src={city.places[0].image} alt="" className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover blur-3xl transition-opacity duration-1000" style={{ opacity: landed ? 0.5 : 0 }} />
      )}
      <div className="relative mx-auto flex h-full w-full max-w-md flex-col pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))]">
        <button data-back className="ml-5 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/15 text-white transition active:scale-90" onClick={onClose} aria-label={lang === "zh" ? "关闭" : "Close"}>
          <span className="material-symbols-rounded" style={{ fontSize: 24 }}>close</span>
        </button>

        <button className="mt-5 block w-full px-4" onClick={flip} aria-label={lang === "zh" ? `${city.label}，再翻一次` : `${city.label}. Flip again`}>
          <FlapBoard
            lines={[city.city, city.country]}
            columns={boardColumns}
            className="h-[116px] w-full"
            still={instant && index === start}
            onLanded={() => {
              setLanded(true);
              // Android phones give a small tap as it lands.
              navigator.vibrate?.(14);
            }}
          />
        </button>

        <div ref={railRef} className="mt-5 flex min-h-0 flex-1 snap-x snap-mandatory gap-3 overflow-x-auto px-4 no-scrollbar">
          {city.places.map((place, position) => {
            const wanted = saved.includes(place.id);
            return (
              <article
                key={`${city.key}-${place.id}`}
                className={`where-next-card relative h-full shrink-0 snap-center overflow-hidden rounded-[1.75rem] bg-white/10 ${city.places.length === 1 ? "w-full" : "w-[86%]"}`}
                data-landed={landed}
                style={{ transitionDelay: landed ? `${position * 90}ms` : "0ms" }}
              >
                <button className="absolute inset-0 text-left" onClick={() => onOpenPlace(place.id)} aria-label={place.title} data-place-card>
                  <img src={place.image} alt="" className="h-full w-full object-cover" data-photo={place.id} />
                  <span className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-slate-950/85 to-transparent" />
                  <span className="absolute inset-x-5 bottom-5">
                    <span className="block text-[1.9rem] font-black leading-[0.95] tracking-[-0.04em]">{place.title}</span>
                    <span className="mt-1.5 block truncate text-sm font-semibold text-white/80">{place.subtitle}</span>
                  </span>
                </button>
                <button
                  className={`absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-white/90 transition active:scale-90 ${wanted ? "text-rose-500" : "text-slate-700"}`}
                  onClick={() => onSave(place.id)}
                  aria-label={lang === "zh" ? "想去" : "Want to go"}
                  aria-pressed={wanted}
                >
                  <span className="material-symbols-rounded" style={{ fontSize: 24, fontVariationSettings: `'FILL' ${wanted ? 1 : 0}` }}>favorite</span>
                </button>
              </article>
            );
          })}
        </div>

        <div className="mt-4 px-4">
          <button className="w-full rounded-full bg-[#f4f3ef] py-4 text-base font-bold text-slate-900 transition active:scale-[0.98] disabled:opacity-50" onClick={flip} disabled={!landed}>
            {lang === "zh" ? "换一个" : "Somewhere else"}
          </button>
        </div>
      </div>
    </div>
  );
}
