import * as chain from "../chain.ts";
import type { Signer } from "../chain.ts";
import deployment from "../deployment.json";
import { act, footer, status, topbar, txLink } from "../ui.ts";
import { countdown, esc, leaveCost, monthLength, short, standing, terms, when, xlm } from "../util.ts";
import { kind, setKind, wallet } from "../wallet.ts";

const CONTRACT = (deployment as { contractId?: string }).contractId ?? "";
const leftAtKey = (e: number) => `feeback.leftAt.${CONTRACT}.${e}`;
const leftTxKey = (e: number) => `feeback.leftTx.${CONTRACT}.${e}`;
const saved = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private browsing */ } };

export function renderParent(root: HTMLElement, courseId: number | null) {
  root.innerHTML = `<div class="cover slim">${topbar("parent", chipFor("parent"))}</div>
    <main class="page"><div class="wrap" id="body"></div>${footer()}</main>`;
  root.querySelector(".cover")!.addEventListener("click", (ev) => {
    if (!(ev.target as HTMLElement).closest("[data-switch]")) return;
    setKind("parent", kind("parent") === "test" ? "freighter" : "test");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
  const body = root.querySelector<HTMLElement>("#body")!;
  if (courseId === null) return joinView(body);
  if (!CONTRACT) {
    body.innerHTML = `<p class="status error">This site has not been connected to a FeeBack contract yet.</p>`;
    return;
  }
  body.innerHTML = `<p class="status busy"><span class="spin" aria-hidden="true"></span>${kind("parent") === "freighter" ? "Connecting Freighter…" : "Setting up your test wallet on Stellar testnet…"}</p>`;

  let alive = true;
  const timers: number[] = [];
  (async () => {
    let me: Signer;
    try {
      me = await wallet("parent");
    } catch (e) {
      body.innerHTML = `<p class="status error">${esc((e as Error).message)}</p>`;
      return;
    }
    const chip = async () => {
      const bal = await chain.balance(me.publicKey(), me.publicKey()).catch(() => undefined);
      root.querySelector(".cover")!.innerHTML = topbar("parent", {
        ...chipFor("parent"), address: me.publicKey(), balance: bal === undefined ? undefined : xlm(bal),
      });
    };
    await chip();
    if (!alive) return;
    const view = new CourseView(body, me, courseId, chip);
    await view.load();
    timers.push(window.setInterval(() => view.load(), 6000), window.setInterval(() => view.tickClock(), 1000));
  })();
  return () => {
    alive = false;
    timers.forEach(clearInterval);
  };
}

function joinView(body: HTMLElement) {
  body.innerHTML = `
    <h1 class="title">Join a course</h1>
    <section class="book form-book narrow">
      <p class="hint">Your institute sends you a FeeBack link for the course. Paste it here, or type the course number.</p>
      <form id="join" novalidate>
        <label>Course link or number<input name="q" required placeholder="https://…/#/c/3 or 3"></label>
        <button class="btn green" type="submit">Open the course</button>
        <p class="status" id="out" aria-live="polite"></p>
      </form>
    </section>
    <p class="aside">No link yet? <a href="#/institute">List a course as an institute</a> and open its link here.</p>`;
  const form = body.querySelector<HTMLFormElement>("#join")!;
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const m = String(form.q.value).trim().match(/(?:#\/c\/)?(\d+)\s*$/);
    if (!m) return status(body.querySelector("#out"), "error", "That does not look like a FeeBack course link. It ends with #/c/ and a number.");
    location.hash = `#/c/${m[1]}`;
  });
}

class CourseView {
  private course?: chain.Course;
  private mine?: { id: number; e: chain.Enrollment };
  private drawn = "";
  private busy = false;
  /** The leave confirmation stays open across redraws, so a new month never swallows a click. */
  private confirming = false;

  constructor(private body: HTMLElement, private me: Signer, private id: number, private chip: () => Promise<void>) {}

  async load() {
    if (this.busy) return;
    try {
      const src = this.me.publicKey();
      this.course = await chain.readCourse(CONTRACT, src, this.id);
      const ids = await chain.readCourseEnrollments(CONTRACT, src, this.id);
      this.mine = undefined;
      for (const eid of [...ids].reverse()) {
        const e = await chain.readEnrollment(CONTRACT, src, eid);
        if (e.parent === src) { this.mine = { id: eid, e }; break; }
      }
      this.tickClock();
    } catch (e) {
      if (!this.course) {
        this.body.innerHTML = `<p class="status error">${esc((e as Error).message)}</p><p><a href="#/parent">Try another link</a></p>`;
      }
    }
  }

  /** Redraws only when what is shown changes, so buttons and focus survive the polling. */
  private draw() {
    if (!this.course) return;
    const c = this.course;
    const key = JSON.stringify([c.closed_at, this.mine?.id, this.mine?.e.paid_months, this.mine?.e.final_months,
      this.mine && standing(c, this.mine.e).completed], (_, v) => (typeof v === "bigint" ? v.toString() : v));
    if (key === this.drawn) return;
    this.drawn = key;
    this.body.innerHTML = this.mine ? this.passbook(c, this.mine.id, this.mine.e) : this.offer(c);
    this.wire();
  }

  private offer(c: chain.Course) {
    const total = c.monthly_fee * BigInt(c.months);
    const closed = c.closed_at !== null;
    return `
      <div class="course-head"><div>
        <h1 class="title">${esc(c.name)}</h1>
        <p class="meta">Listed by institute ${short(c.institute)}. ${xlm(c.monthly_fee)} a month for ${c.months} months, ${terms(c).toLowerCase()}. One month here lasts ${monthLength(c.period)}.</p>
      </div></div>
      <div class="split">
        <section class="book">
          <div class="book-head"><div><small>Course fee</small><strong>${xlm(total)}</strong></div><div class="r"><small>Paid to the institute</small><span>${xlm(c.monthly_fee)} after each month</span></div></div>
          <ul class="promises">
            <li>Your money goes into FeeBack, not to the institute.</li>
            <li>The institute gets each month's fee on that month's first day, never earlier.</li>
            <li>${leavePromise(c)}</li>
            <li>If the institute closes the course, you get back every month that had not begun, with no notice.</li>
          </ul>
          <div class="book-foot">
            ${closed ? `<p class="status error">The institute closed this course, so it no longer takes new students.</p>`
              : c.token !== chain.TOKEN_ID ? `<p class="status error">This course is priced in a token FeeBack does not recognise, so paying is turned off. FeeBack courses use testnet XLM.</p>`
              : `<button class="btn green" id="pay" type="button">Pay ${xlm(total)} into FeeBack</button>`}
            <p class="status" id="out" aria-live="polite"></p>
          </div>
        </section>
        <aside class="note"><h2>This is a test</h2><p>Paying uses free testnet XLM, not real money, and every step links to Stellar Explorer.</p></aside>
      </div>`;
  }

  private passbook(c: chain.Course, eid: number, e: chain.Enrollment) {
    const leftAt = saved(leftAtKey(eid));
    const s = standing(c, e);
    // After leaving, months are labelled as they stood at the moment of leaving.
    const taughtByLeave = s.left && leftAt ? standing(c, e, Number(leftAt)).completed : s.completed;
    const fee = c.monthly_fee, start = Number(e.start), period = Number(c.period);
    let held = s.total;
    const rows: string[] = [`<tr><td>${when(start)}</td><td>Fee paid in, ${c.months} months</td><td class="n out"></td><td class="n back"></td><td class="n">${xlm(held)}</td></tr>`];
    for (let m = 1; m <= e.paid_months; m++) {
      held -= fee;
      const at = Math.min(start + (m - 1) * period, Date.now() / 1000);
      const label = s.left
        ? (m <= taughtByLeave ? "taught" : m === taughtByLeave + 1 ? "in progress when leaving" : "notice")
        : (m <= s.completed ? "taught" : "paid on its first day");
      rows.push(`<tr><td>${when(at)}</td><td>Month ${m} ${label}</td><td class="n out">${xlm(fee)}</td><td class="n back"></td><td class="n">${xlm(held)}</td></tr>`);
    }
    if (!s.left) {
      for (let m = e.paid_months + 1; m <= s.begun; m++) {
        rows.push(`<tr class="pending"><td>${when(start + (m - 1) * period)}</td><td>Month ${m} began, fee not yet collected</td><td class="n"></td><td class="n"></td><td class="n">${xlm(held)}</td></tr>`);
      }
      if (s.current) rows.push(`<tr class="now"><td>Now</td><td>Month ${s.current} of ${c.months} in progress</td><td class="n"></td><td class="n"></td><td class="n">${xlm(held)}</td></tr>`);
    } else {
      rows.push(`<tr class="refund"><td>${leftAt ? when(Number(leftAt)) : "–"}</td><td>Refund, months ${e.final_months! + 1} to ${c.months}</td><td class="n out"></td><td class="n back">${xlm(e.refunded)}</td><td class="n">${xlm(s.held)}</td></tr>`);
    }

    const side = s.left
      ? `<p class="meter-label">You left the course</p><p class="meter back">${xlm(e.refunded)}</p>
         <p class="meter-sub">came back to your wallet. The institute kept ${xlm(fee * BigInt(e.final_months!))} for ${e.final_months} month${e.final_months === 1 ? "" : "s"}.</p>
         ${saved(leftTxKey(eid)) ? `<p class="status ok">${txLink(saved(leftTxKey(eid))!)}</p>` : ""}`
      : s.closed
      ? `<p class="meter-label">The institute closed this course</p><p class="meter">${xlm(s.refundIfLeave)}</p>
         <p class="meter-sub">is yours to take back, for every month not taught.</p>
         <button class="btn gold" id="leave-yes" type="button">Take back ${xlm(s.refundIfLeave)}</button>`
      : s.refundIfLeave === 0n
      ? `<p class="meter-label">The course is fully taught</p><p class="meter">0 XLM</p><p class="meter-sub">Every month was taught, so nothing is left to return.</p>`
      : `<p class="meter-label">If your child leaves now</p><p class="meter" id="meter">${xlm(s.refundIfLeave)}</p>
         <p class="meter-sub">comes back to you at once. ${leaveCost(s)}${s.inTrial ? " You are in the trial." : ""} <span id="clock"></span></p>
         <button class="btn gold" id="leave" type="button">Leave the course…</button>
         <div class="confirm" id="confirm" ${this.confirming ? "" : "hidden"}>
           <p><b>Leave ${esc(c.name)}?</b> ${leaveCost(s)} ${xlm(s.refundIfLeave)} goes back to your wallet now. This enrollment then ends.</p>
           <button class="btn gold" id="leave-yes" type="button">Leave and take back ${xlm(s.refundIfLeave)}</button>
           <button class="btn line" id="leave-no" type="button">Stay in the course</button>
         </div>`;

    return `
      <div class="course-head"><div>
        <h1 class="title">${esc(c.name)}</h1>
        <p class="meta">Your fee passbook. Institute ${short(c.institute)}, ${xlm(fee)} a month, one month lasts ${monthLength(c.period)}.</p>
      </div><span class="badge ${s.left ? "closed" : s.closed ? "closed" : "open"}">${s.left ? "You left" : s.closed ? "Course closed" : "Enrolled"}</span></div>
      <div class="split wide-left">
        <section class="book">
          <div class="book-head"><div><small>Fee account</small><strong>Passbook no. ${eid + 1}</strong></div><div class="r"><small>Held for you now</small><span>${xlm(s.held)}</span></div></div>
          <div class="scroll"><table class="ledger">
            <thead><tr><th>Date</th><th>Particulars</th><th class="n">To institute</th><th class="n">Back to you</th><th class="n">Held</th></tr></thead>
            <tbody>${rows.join("")}</tbody>
          </table></div>
        </section>
        <aside class="leave-panel">${side}<p class="status" id="out" aria-live="polite"></p></aside>
      </div>`;
  }

  /** Runs every second: redraws the moment a month changes, then updates the countdown. */
  tickClock() {
    if (this.busy) return;
    this.draw();
    const clock = this.body.querySelector<HTMLElement>("#clock");
    if (!clock || !this.mine || !this.course) return;
    const s = standing(this.course, this.mine.e);
    const after = standing(this.course, this.mine.e, s.nextAt + 1).refundIfLeave;
    clock.textContent = s.current < this.course.months
      ? `Month ${s.current + 1} starts in ${countdown(s.nextAt)}, then this becomes ${xlm(after)}.`
      : "This is the last month.";
  }

  private wire() {
    const out = () => this.body.querySelector<HTMLElement>("#out");
    this.body.querySelector("#pay")?.addEventListener("click", async (ev) => {
      this.busy = true;
      await act(ev.currentTarget as HTMLButtonElement, out(), "Paying…",
        () => chain.enroll(CONTRACT, this.me, this.id), (r) => `Paid into FeeBack. ${txLink(r.hash)}`);
      this.busy = false;
      await this.chip();
      await this.load();
    });
    const confirm = this.body.querySelector<HTMLElement>("#confirm");
    this.body.querySelector("#leave")?.addEventListener("click", () => {
      this.confirming = true;
      if (confirm) confirm.hidden = false;
      this.body.querySelector<HTMLButtonElement>("#leave-yes")?.focus();
    });
    this.body.querySelector("#leave-no")?.addEventListener("click", () => {
      this.confirming = false;
      if (confirm) confirm.hidden = true;
    });
    this.body.querySelector("#leave-yes")?.addEventListener("click", async (ev) => {
      if (!this.mine) return;
      const eid = this.mine.id;
      this.busy = true;
      const r = await act(ev.currentTarget as HTMLButtonElement, out(), "Refunding…",
        () => chain.leave(CONTRACT, this.me, eid), (r) => `Done. The unused months are back in your wallet. ${txLink(r.hash)}`);
      if (r) {
        save(leftAtKey(eid), String(Math.floor(Date.now() / 1000)));
        save(leftTxKey(eid), r.hash);
        this.confirming = false;
      }
      this.busy = false;
      const msg = out()?.innerHTML;
      await this.chip();
      await this.load();
      if (msg && !r) status(out(), "error", msg);
    });
  }
}

/** The wallet chip in the top bar, with a button to switch between the test wallet and Freighter. */
function chipFor(role: "institute" | "parent") {
  const label = role === "institute" ? "Institute" : "Parent";
  return kind(role) === "freighter"
    ? { label: "Freighter", switchTo: "Use test wallet" }
    : { label: `${label} test wallet`, switchTo: "Use Freighter" };
}

/** The leaving promise shown before a parent pays, in the course's own terms. */
function leavePromise(c: chain.Course): string {
  const base = "If your child leaves, the current month counts as taught";
  if (!c.notice_months) return `${base} and every later month comes back to you at once.`;
  const n = `${c.notice_months} month${c.notice_months > 1 ? "s" : ""}`;
  const trial = c.trial_months ? `After the first ${c.trial_months} month${c.trial_months > 1 ? "s" : ""}, the institute` : "The institute";
  return `${base}. ${trial} also keeps ${n} of notice. Every month after that comes back to you at once.`;
}
