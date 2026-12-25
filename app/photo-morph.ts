// Opening a place: the photo you tapped grows into the place's page, and shrinks back to where
// it was when you leave. Uses the browser's View Transitions (iPhone on iOS 18+, Chrome); where
// those are missing, `morphPhoto` returns false and the page's usual animation plays instead.
import { flushSync } from "react-dom";

const name = "place-photo";
let latest: ViewTransition | null = null;
let swapping = false;
// True only while the new page is being put in place, for things that would otherwise animate
// themselves in on top of the transition.
export const isMorphing = () => swapping;

// Any other page change gets its usual entrance back.
export function pageChanging() {
  if (!swapping) delete document.documentElement.dataset.morph;
}

let tapped: Element | null = null;
export function rememberTaps() {
  const onClick = (event: MouseEvent) => {
    tapped = event.target instanceof Element ? event.target : null;
  };
  document.addEventListener("click", onClick, true);
  return () => document.removeEventListener("click", onClick, true);
}

const photosOf = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-photo="${CSS.escape(id)}"]`)];
// The photo inside the card or row that was just tapped.
export function tappedPhoto(id: string) {
  const photos = photosOf(id);
  for (let scope = tapped?.isConnected ? tapped : null; scope && scope !== document.body; scope = scope.parentElement) {
    const found = photos.find((photo) => scope.contains(photo));
    if (found) return { photo: found, position: photos.indexOf(found) };
    if (scope.matches("article, li")) break;
  }
  return null;
}

const inView = (element: HTMLElement) => {
  const box = element.getBoundingClientRect();
  return box.width > 0 && box.bottom > 40 && box.top < window.innerHeight - 40 && box.right > 20 && box.left < window.innerWidth - 20;
};
// Where the photo goes back to: the same card as before, scrolled into its row if it's off to
// the side, so you return to the exact spot you left.
export function returnPhoto(id: string, position: number) {
  const photos = photosOf(id);
  const photo = photos[position] ?? photos[0];
  if (!photo) return null;
  const box = photo.getBoundingClientRect();
  if (box.right > window.innerWidth - 20 || box.left < 20) {
    let rail = photo.parentElement;
    while (rail && !(rail.scrollWidth > rail.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(rail).overflowX))) rail = rail.parentElement;
    if (rail) rail.scrollLeft += box.left - (rail.clientWidth - box.width) / 2 - rail.getBoundingClientRect().left;
  }
  return inView(photo) ? photo : null;
}

// Rounded corners and soft edges live on a wrapper the same size as the photo; move that.
function framed(photo: HTMLElement) {
  const box = photo.getBoundingClientRect();
  let best = photo;
  for (let parent = photo.parentElement, depth = 0; parent && depth < 4; parent = parent.parentElement, depth += 1) {
    const outer = parent.getBoundingClientRect();
    if (Math.abs(outer.width - box.width) > 3 || Math.abs(outer.height - box.height) > 3) break;
    const style = getComputedStyle(parent);
    if ((style.overflow !== "visible" && parseFloat(style.borderTopLeftRadius) > 0) || (style.maskImage && style.maskImage !== "none")) best = parent;
  }
  return best;
}

export function morphPhoto(from: HTMLElement | null, change: () => void, findEnd: () => HTMLElement | null) {
  const root = document.documentElement;
  if (!from || !inView(from) || typeof document.startViewTransition !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    delete root.dataset.morph;
    return false;
  }
  const start = framed(from);
  start.style.setProperty("view-transition-name", name);
  // Stays until the next page change, so the page's own entrance doesn't run once we're done.
  root.dataset.morph = "true";
  // Only while it moves: a named bar can't blur what's behind it.
  root.dataset.morphing = "true";
  let end: HTMLElement | null = null;
  const transition = document.startViewTransition(async () => {
    swapping = true;
    flushSync(change);
    swapping = false;
    start.style.removeProperty("view-transition-name");
    const photo = findEnd();
    if (!photo) return;
    end = framed(photo);
    end.style.setProperty("view-transition-name", name);
    // Wait for the picture itself (it's normally cached already), but not for long.
    const image = photo instanceof HTMLImageElement ? photo : photo.querySelector("img");
    if (image) await Promise.race([image.decode().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 200))]);
  });
  const clear = () => {
    swapping = false;
    start.style.removeProperty("view-transition-name");
    end?.style.removeProperty("view-transition-name");
    // A newer one may have started before this one finished.
    if (latest === transition) delete root.dataset.morphing;
  };
  latest = transition;
  transition.ready.catch(() => {});
  transition.finished.then(clear, clear);
  return true;
}
