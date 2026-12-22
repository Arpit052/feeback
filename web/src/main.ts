import "@fontsource/young-serif/400.css";
import "@fontsource/courier-prime/400.css";
import "@fontsource/courier-prime/700.css";
import "@fontsource-variable/public-sans/wght.css";
import "./style.css";
import { renderHome } from "./views/home.ts";
import { renderInstitute } from "./views/institute.ts";
import { renderParent } from "./views/parent.ts";

const app = document.getElementById("app")!;
let stop: (() => void) | undefined;

/** Each screen draws into `root` and may return a cleanup for its timers. */
export type Screen = (root: HTMLElement, params: string[]) => (() => void) | void;

const routes: [RegExp, Screen, string][] = [
  [/^#?\/?$/, renderHome, "FeeBack"],
  [/^#\/institute$/, (r) => renderInstitute(r, null), "Your courses · FeeBack"],
  [/^#\/institute\/(\d+)$/, (r, p) => renderInstitute(r, Number(p[0])), "Course · FeeBack"],
  [/^#\/parent$/, (r) => renderParent(r, null), "Join a course · FeeBack"],
  [/^#\/c\/(\d+)$/, (r, p) => renderParent(r, Number(p[0])), "Your fee passbook · FeeBack"],
];

function route() {
  stop?.();
  stop = undefined;
  const hash = location.hash || "#/";
  for (const [re, screen, title] of routes) {
    const m = hash.match(re);
    if (m) {
      document.title = title.replace(" · ", " | ");
      app.innerHTML = "";
      stop = screen(app, m.slice(1)) ?? undefined;
      window.scrollTo(0, 0);
      return;
    }
  }
  location.hash = "#/";
}

window.addEventListener("hashchange", route);
route();
