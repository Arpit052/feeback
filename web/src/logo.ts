// The FeeBack mark: a boomerang (blue going out, green coming back) with a coin in its crook.
let n = 0;

/** Inline SVG of the mark. Gradient ids are unique so several marks can share a page. */
export function logo(): string {
  const id = `fb${++n}`;
  return `<svg class="logo" viewBox="14 2 90 116" aria-hidden="true"><defs>
    <linearGradient id="${id}u" gradientUnits="userSpaceOnUse" x1="76" y1="14" x2="24" y2="66"><stop stop-color="#4F6BFF"/><stop offset="1" stop-color="#1E2FA8"/></linearGradient>
    <linearGradient id="${id}l" gradientUnits="userSpaceOnUse" x1="38" y1="68" x2="76" y2="106"><stop stop-color="#087A5E"/><stop offset="1" stop-color="#19C48C"/></linearGradient>
    <linearGradient id="${id}c" x1="0.2" y1="0" x2="0.8" y2="1"><stop stop-color="#3CE0A8"/><stop offset="1" stop-color="#0FA873"/></linearGradient></defs>
    <g fill="none" stroke-width="24" stroke-linecap="round"><path d="M30 60L72 102" stroke="url(#${id}l)"/><path d="M72 18L30 60" stroke="url(#${id}u)"/></g>
    <circle cx="82" cy="60" r="17" fill="url(#${id}c)"/></svg>`;
}
