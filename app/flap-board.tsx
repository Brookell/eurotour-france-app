"use client";
// A split-flap board, like the ones in old stations: every tile flips through letters until it
// lands on its own. Drawn on one canvas, so a whole board of tiles stays smooth on a phone.
import { useEffect, useRef } from "react";

const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

type Tile = { from: string; steps: string[]; start: number; times: number[] };

// Uppercase, with accents dropped (Kraków → KRAKOW), as the real boards do.
const plain = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/ø/gi, "o").replace(/ł/gi, "l").replace(/ß/g, "ss").toUpperCase();

export function FlapBoard({
  lines,
  columns,
  className,
  gap = 3,
  flips = 7,
  still = false,
  onLanded,
}: {
  lines: string[];
  columns: number;
  className?: string;
  gap?: number;
  // How many letters the first tile runs through; the ones after it take a little longer.
  flips?: number;
  // Show the words straight away, without flipping.
  still?: boolean;
  onLanded?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shown = useRef<string[]>([]);
  const landed = useRef(onLanded);
  useEffect(() => {
    landed.current = onLanded;
  }, [onLanded]);
  const text = lines.map((line) => plain(line).padEnd(columns).slice(0, columns)).join("\n");

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const rows = text.split("\n");
    const calm = still || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ratio = Math.min(3, window.devicePixelRatio || 1);
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const tileWidth = (width - gap * (columns - 1)) / columns;
    const tileHeight = (height - gap * 2 * (rows.length - 1)) / rows.length;

    const tiles = rows.flatMap((row, y) =>
      [...row].map((target, x): Tile => {
        const from = still ? target : (shown.current[y * columns + x] ?? " ");
        // Blank tiles that stay blank don't move.
        if (from === target && (still || target === " ")) return { from, steps: [], start: 0, times: [] };
        const count = calm ? 1 : flips + Math.floor(x * 0.7) + Math.floor(Math.random() * 3);
        const steps = [...Array.from({ length: count - 1 }, () => letters[Math.floor(Math.random() * letters.length)]), target];
        // The last few flips slow down, so the word settles rather than stops.
        const times = steps.map((_, index) => 62 + Math.max(0, index - (count - 4)) * 26);
        return { from, steps, start: calm ? 0 : x * 38 + y * 130, times };
      }),
    );
    shown.current = tiles.map((tile) => tile.steps.at(-1) ?? tile.from);

    const half = (letter: string, x: number, y: number, top: boolean, squash: number, dim: number) => {
      const middle = y + tileHeight / 2;
      context.save();
      context.translate(0, middle);
      context.scale(1, squash);
      context.translate(0, -middle);
      context.beginPath();
      context.rect(x, top ? y : middle, tileWidth, tileHeight / 2);
      context.clip();
      context.beginPath();
      context.roundRect(x, y, tileWidth, tileHeight, tileWidth * 0.16);
      context.fillStyle = top ? "#232a42" : "#1a2036";
      context.fill();
      if (letter !== " ") {
        context.fillStyle = "#f4f3ef";
        context.fillText(letter, x + tileWidth / 2, middle + tileHeight * 0.02);
      }
      if (dim > 0) {
        context.fillStyle = `rgba(5, 8, 20, ${dim})`;
        context.fillRect(x, y, tileWidth, tileHeight);
      }
      context.restore();
    };

    let frame = 0;
    let done = false;
    let began = 0;
    const draw = (now: number) => {
      began ||= now;
      const time = now - began;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      context.font = `800 ${Math.min(tileHeight * 0.66, tileWidth * 1.12)}px "Inter Tight", system-ui, sans-serif`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      let moving = false;
      tiles.forEach((tile, index) => {
        const x = (index % columns) * (tileWidth + gap);
        const y = Math.floor(index / columns) * (tileHeight + gap * 2);
        let left = time - tile.start;
        let current = tile.from;
        let next = current;
        let turn = 0;
        if (left < 0) moving = true;
        else
          for (let step = 0; step < tile.steps.length; step += 1) {
            next = tile.steps[step];
            if (left < tile.times[step]) {
              turn = left / tile.times[step];
              moving = true;
              break;
            }
            left -= tile.times[step];
            current = next;
          }
        // The next letter's top waits behind; the current one's bottom stays until it's covered.
        half(turn > 0 ? next : current, x, y, true, 1, 0);
        half(current, x, y, false, 1, 0);
        if (turn > 0 && turn < 0.5) half(current, x, y, true, Math.cos(turn * Math.PI), turn * 0.7);
        else if (turn >= 0.5) half(next, x, y, false, -Math.cos(turn * Math.PI), (1 - turn) * 0.7);
        context.fillStyle = "#0b1020";
        context.fillRect(x, y + tileHeight / 2 - 0.75, tileWidth, 1.5);
      });
      if (moving) frame = requestAnimationFrame(draw);
      else if (!done) {
        done = true;
        landed.current?.();
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [text, columns, gap, flips, still]);

  return <canvas ref={canvasRef} className={className} role="img" aria-label={lines.join(", ").trim()} />;
}
