// Turns a trip replay into an MP4 on the phone itself: each frame is drawn and encoded in turn
// (WebCodecs), so the video is smooth however slow the phone is, and nothing is uploaded.
import { drawReplay, type ReplayFilm } from "./replay-film";

const fps = 30;
// Sharp on a phone, and small enough to send: about 1 MB a second.
const bitrate = 8_000_000;

export async function exportReplay(film: ReplayFilm, onProgress: (done: number) => void, signal: AbortSignal): Promise<Blob | null> {
  if (typeof VideoEncoder === "undefined") return null;
  const { BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeVideo } = await import("mediabunny");
  // Full HD where the phone can encode it, a step down where it can't.
  let size: { width: number; height: number } | null = null;
  for (const option of [{ width: 1080, height: 1920 }, { width: 720, height: 1280 }]) {
    if (await canEncodeVideo("avc", { ...option, bitrate })) {
      size = option;
      break;
    }
  }
  if (!size) return null;
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) return null;

  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
  const source = new CanvasSource(canvas, { codec: "avc", bitrate });
  output.addVideoTrack(source, { frameRate: fps });
  await output.start();
  const frames = Math.ceil(film.duration * fps);
  for (let frame = 0; frame < frames; frame += 1) {
    if (signal.aborted) {
      await output.cancel();
      return null;
    }
    drawReplay(context, film, frame / fps);
    await source.add(frame / fps, 1 / fps);
    if (frame % 6 === 0) {
      onProgress(frame / frames);
      // Let the page breathe, so the progress shows and buttons still work.
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  await output.finalize();
  const { buffer } = output.target;
  return buffer ? new Blob([buffer], { type: "video/mp4" }) : null;
}
