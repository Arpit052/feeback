import * as chain from "../chain.ts";
import type { Signer } from "../chain.ts";
import deployment from "../deployment.json";
import { act, footer, status, topbar, txLink } from "../ui.ts";
import { esc, monthLength, short, standing, terms, when, xlm } from "../util.ts";
import { myCourses, rememberCourse, kind, setKind, wallet } from "../wallet.ts";

const CONTRACT = (deployment as { contractId?: string }).contractId ?? "";

const PERIODS: [string, number][] = [
  ["1 minute, to try it", 60],
  ["5 minutes, to try it", 300],
  ["30 days, a real month", 30 * 86_400],
];

export function renderInstitute(root: HTMLElement, courseId: number | null) {
  root.innerHTML = `<div class="cover slim">${topbar("institute", chipFor("institute"))}</div>
    <main class="page"><div class="wrap" id="body"><p class="status busy"><span class="spin" aria-hidden="true"></span>${kind("institute") === "freighter" ? "Connecting Freighter…" : "Setting up your test wallet on Stellar testnet…"}</p></div>${footer()}</main>`;
  root.querySelector(".cover")!.addEventListener("click", (ev) => {
    if (!(ev.target as HTMLElement).closest("[data-switch]")) return;
    setKind("institute", kind("institute") === "test" ? "freighter" : "test");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
  const body = root.querySelector<HTMLElement>("#body")!;
  if (!CONTRACT) {
    body.innerHTML = `<p class="status error">This site has not been connected to a FeeBack contract yet.</p>`;
    return;
  }
  let timer: number | undefined;
  let alive = true;

  (async () => {
    let me: Signer;
    try {
      me = await wallet("institute");
    } catch (e) {
      body.innerHTML = `<p class="status error">${esc((e as Error).message)}</p>`;
      return;
    }
    const refreshChip = async () => {
      const bal = await chain.balance(me.publicKey(), me.publicKey()).catch(() => undefined);
      root.querySelector(".cover")!.innerHTML = topbar("institute", {
        ...chipFor("institute"), address: me.publicKey(), balance: bal === undefined ? undefined : xlm(bal),
      });
    };
    await refreshChip();
    if (!alive) return;
    if (courseId === null) {
      listView(body, me);
    } else {
      const tick = await courseView(body, me, courseId, refreshChip);
      if (tick) timer = window.setInterval(tick, 6000);
    }
  })();

  return () => {
    alive = false;
    if (timer) clearInterval(timer);
  };
}

function listView(body: HTMLElement, me: Signer) {
  const mine = myCourses(CONTRACT);
  body.innerHTML = `
    <h1 class="title">Your courses</h1>
    <div class="split">
      <section class="book form-book">
        <h2>List a course</h2>
        <p class="hint">Parents pay the whole course into FeeBack. You can collect each month's fee once that month is taught.</p>
        <form id="new" novalidate>
          <label>Course name<input name="course" maxlength="60" required value="Morning batch 2027"></label>
          <div class="row2">
            <label>Fee per month, XLM<input name="fee" type="number" min="1" step="1" required value="100"></label>
            <label>Number of months<input name="months" type="number" min="1" max="60" step="1" required value="12"></label>
          </div>
          <div class="row2">
            <label>Trial
              <select name="trial">${[0, 1, 2, 3].map((n) => `<option value="${n}" ${n === 2 ? "selected" : ""}>${n ? `First ${n} month${n > 1 ? "s" : ""}` : "No trial"}</option>`).join("")}</select>
            </label>
            <label>Notice after the trial
              <select name="notice">${[0, 1, 2].map((n) => `<option value="${n}" ${n === 1 ? "selected" : ""}>${n ? `${n} month${n > 1 ? "s" : ""}` : "None"}</option>`).join("")}</select>
            </label>
          </div>
          <p class="hint small" id="terms-hint"></p>
          <label>Length of one month
            <select name="period">${PERIODS.map(([t, s], i) => `<option value="${s}" ${i === 0 ? "selected" : ""}>${t}</option>`).join("")}</select>
          </label>
          <p class="total" id="total"></p>
          <button class="btn green" type="submit">List the course</button>
          <p class="status" id="out" aria-live="polite"></p>
        </form>
      </section>
      <section>
        <h2>Listed from this browser</h2>
        <div id="mine">${mine.length ? `<p class="status busy"><span class="spin" aria-hidden="true"></span>Reading your courses…</p>` : `<p class="empty">No courses yet. List one, then send its link to parents.</p>`}</div>
      </section>
    </div>`;

  const form = body.querySelector<HTMLFormElement>("#new")!;
  const total = body.querySelector<HTMLElement>("#total")!;
  const showTotal = () => {
    const f = Number(form.fee.value), m = Number(form.months.value);
    total.textContent = f > 0 && m > 0 ? `Parents pay ${xlm(BigInt(Math.round(f)) * BigInt(Math.round(m)) * chain.XLM)} upfront, into FeeBack.` : "";
  };
  const hint = body.querySelector<HTMLElement>("#terms-hint")!;
  const showTerms = () => {
    const t = Number(form.trial.value), n = Number(form.notice.value);
    const during = t ? `Leaving in the first ${t} month${t > 1 ? "s" : ""} costs only the current month. ` : "";
    const after = n ? `After that, you also keep ${n} month${n > 1 ? "s" : ""} of notice.` : t ? "After that, leaving still costs only the current month." : "Leaving always costs only the current month.";
    hint.textContent = during + after + (n ? "" : " This matches the 2024 coaching guidelines exactly.");
  };
  form.addEventListener("input", () => { showTotal(); showTerms(); });
  form.addEventListener("change", showTerms);
  showTotal();
  showTerms();

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const out = body.querySelector<HTMLElement>("#out");
    const name = String(form.course.value).trim();
    const fee = Number(form.fee.value), months = Number(form.months.value);
    if (!name) return status(out, "error", "Give the course a name parents will recognise.");
    if (!Number.isInteger(fee) || fee < 1) return status(out, "error", "The monthly fee must be a whole number of XLM, 1 or more.");
    if (!Number.isInteger(months) || months < 1 || months > 60) return status(out, "error", "A course can run from 1 to 60 months.");
    const btn = form.querySelector<HTMLButtonElement>("button")!;
    const r = await act(btn, out, "Listing…",
      () => chain.createCourse(CONTRACT, me, name, BigInt(fee) * chain.XLM, months,
        Number(form.trial.value), Number(form.notice.value), BigInt(form.period.value)),
      (r) => `Course listed. ${txLink(r.hash)}`);
    if (r) {
      rememberCourse(CONTRACT, r.courseId);
      location.hash = `#/institute/${r.courseId}`;
    }
  });

  if (mine.length) {
    Promise.all(mine.map(async (id) => {
      const [c, list] = await Promise.all([
        chain.readCourse(CONTRACT, me.publicKey(), id),
        chain.readCourseEnrollments(CONTRACT, me.publicKey(), id),
      ]);
      return `<a class="course-row" href="#/institute/${id}">
        <span><strong>${esc(c.name)}</strong><small>${xlm(c.monthly_fee)} a month, ${c.months} months, ${terms(c).toLowerCase()}${c.closed_at !== null ? ", closed" : ""}</small></span>
        <span class="count">${list.length} student${list.length === 1 ? "" : "s"}</span>
      </a>`;
    })).then((rows) => {
      body.querySelector("#mine")!.innerHTML = rows.join("");
    }).catch((e) => status(body.querySelector("#mine"), "error", esc(e.message)));
  }
}

async function courseView(body: HTMLElement, me: Signer, id: number, refreshChip: () => Promise<void>) {
  let course: chain.Course;
  try {
    course = await chain.readCourse(CONTRACT, me.publicKey(), id);
  } catch (e) {
    body.innerHTML = `<p class="status error">${esc((e as Error).message)}</p><p><a href="#/institute">Back to your courses</a></p>`;
    return;
  }
  const mine = course.institute === me.publicKey();
  const link = `${location.origin}${location.pathname}#/c/${id}`;
  body.innerHTML = `
    <p class="crumb"><a href="#/institute">Your courses</a></p>
    <div class="course-head">
      <div>
        <h1 class="title">${esc(course.name)}</h1>
        <p class="meta">${xlm(course.monthly_fee)} a month for ${course.months} months, ${terms(course).toLowerCase()}. One month here lasts ${monthLength(course.period)}.</p>
      </div>
      <span class="badge" id="state"></span>
    </div>
    ${mine ? "" : `<p class="status">You are viewing another institute's course. Anyone can trigger payouts that are due, but only the institute can close it.</p>`}
    <section class="share">
      <div>
        <h2>Send this link to parents</h2>
        <p class="hint">They open it, pay the course fee into FeeBack and can leave at any time.</p>
      </div>
      <div class="share-row">
        <input id="link" readonly value="${esc(link)}" aria-label="Course link for parents">
        <button class="btn line-dark" id="copy" type="button">Copy link</button>
        <a class="btn green" href="#/c/${id}" target="_blank" rel="noopener">Open as a parent</a>
      </div>
    </section>
    <section class="book">
      <div class="book-head">
        <div><small>Students</small><strong id="count">Reading…</strong></div>
        <div class="r"><small>Collected so far</small><span id="collected">…</span></div>
      </div>
      <div class="scroll"><table class="ledger wide">
        <thead><tr><th>Parent</th><th>Joined</th><th>Progress</th><th class="n">Paid to you</th><th class="n">Due now</th><th class="n">Refunded</th><th class="n">Held</th></tr></thead>
        <tbody id="rows"></tbody>
      </table></div>
      <div class="book-foot">
        <button class="btn green" id="collect" type="button" disabled>Collect fees due</button>
        <p class="status" id="out" aria-live="polite"></p>
      </div>
    </section>
    ${mine ? `<section class="danger" id="danger">
      <h2>Close this course</h2>
      <p>Closing stops new enrollments. You keep the fees for months you finished teaching, and every family can take back the rest. This cannot be undone.</p>
      <button class="btn line-dark" id="close" type="button">Close the course…</button>
      <div class="confirm" id="confirm" hidden>
        <p><b>Close ${esc(course.name)} now?</b></p>
        <button class="btn red" id="close-yes" type="button">Close the course</button>
        <button class="btn line-dark" id="close-no" type="button">Keep it open</button>
      </div>
      <p class="status" id="close-out" aria-live="polite"></p>
    </section>` : ""}`;

  body.querySelector("#copy")!.addEventListener("click", async (ev) => {
    const b = ev.currentTarget as HTMLButtonElement;
    try {
      await navigator.clipboard.writeText(link);
      b.textContent = "Copied";
    } catch {
      body.querySelector<HTMLInputElement>("#link")!.select();
      b.textContent = "Press Ctrl+C";
    }
    setTimeout(() => (b.textContent = "Copy link"), 2000);
  });

  let due: number[] = [];
  const tick = async () => {
    try {
      course = await chain.readCourse(CONTRACT, me.publicKey(), id);
      const ids = await chain.readCourseEnrollments(CONTRACT, me.publicKey(), id);
      const list = await Promise.all(ids.map((e) => chain.readEnrollment(CONTRACT, me.publicKey(), e)));
      let collected = 0n, dueSum = 0n;
      due = [];
      const rows = list.map((e, i) => {
        const s = standing(course, e);
        const owed = s.left ? 0n : course.monthly_fee * BigInt(Math.max(0, s.completed - e.paid_months));
        if (owed > 0n) due.push(ids[i]);
        collected += course.monthly_fee * BigInt(e.paid_months);
        dueSum += owed;
        const progress = s.left ? `Left, ${e.final_months} of ${course.months} counted`
          : s.closed ? `Course closed, ${s.completed} taught`
          : s.current ? `Month ${s.current} of ${course.months}` : `All ${course.months} taught`;
        return `<tr><td>${short(e.parent)}</td><td>${when(Number(e.start))}</td><td>${progress}</td>
          <td class="n out">${xlm(course.monthly_fee * BigInt(e.paid_months))}</td><td class="n">${owed ? xlm(owed) : "–"}</td>
          <td class="n back">${e.refunded ? xlm(e.refunded) : "–"}</td><td class="n">${xlm(s.held)}</td></tr>`;
      });
      body.querySelector("#rows")!.innerHTML = rows.join("") ||
        `<tr><td colspan="7" class="empty">No students yet. Send the link above, or open it yourself as a parent to try it.</td></tr>`;
      body.querySelector("#count")!.textContent = `${list.length} enrolled`;
      body.querySelector("#collected")!.textContent = xlm(collected);
      const btn = body.querySelector<HTMLButtonElement>("#collect")!;
      if (btn.textContent !== "Collecting…") {
        btn.disabled = dueSum === 0n;
        btn.textContent = dueSum ? `Collect ${xlm(dueSum)} due` : "Nothing due yet";
      }
      const closed = course.closed_at !== null;
      const state = body.querySelector<HTMLElement>("#state")!;
      state.textContent = closed ? `Closed ${when(Number(course.closed_at))}` : "Open for enrollment";
      state.className = `badge ${closed ? "closed" : "open"}`;
      const danger = body.querySelector<HTMLElement>("#danger");
      if (closed && danger && !danger.dataset.done) {
        danger.dataset.done = "1";
        danger.querySelector("#close")?.remove();
        danger.querySelector("#confirm")?.remove();
        danger.querySelector("h2")!.textContent = "This course is closed";
        danger.querySelector("p")!.textContent = "No new students can join. Every family can take back the months you had not finished teaching.";
      }
    } catch (e) {
      status(body.querySelector("#out"), "error", `Could not read the course: ${esc((e as Error).message)}`);
    }
  };
  await tick();

  body.querySelector("#collect")!.addEventListener("click", async (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement;
    const out = body.querySelector<HTMLElement>("#out");
    const hashes: string[] = [];
    await act(btn, out, "Collecting…", async () => {
      for (const e of due) {
        try {
          hashes.push((await chain.release(CONTRACT, me, e)).hash);
        } catch (err) {
          if ((err as chain.ChainError).code !== 6) throw err;
        }
      }
      return hashes;
    }, (h) => h.length ? `Collected for ${h.length} student${h.length === 1 ? "" : "s"}. ${txLink(h[h.length - 1])}` : "Nothing was due by the time the network checked.");
    await tick();
    await refreshChip();
  });

  if (mine) {
    const confirm = body.querySelector<HTMLElement>("#confirm")!;
    body.querySelector("#close")!.addEventListener("click", () => { confirm.hidden = false; });
    body.querySelector("#close-no")!.addEventListener("click", () => { confirm.hidden = true; });
    body.querySelector("#close-yes")!.addEventListener("click", async (ev) => {
      await act(ev.currentTarget as HTMLButtonElement, body.querySelector("#close-out"), "Closing…",
        () => chain.closeCourse(CONTRACT, me, id), (r) => `Course closed. Families can now take back every month not taught. ${txLink(r.hash)}`);
      await tick();
    });
  }
  return tick;
}

/** The wallet chip in the top bar, with a button to switch between the test wallet and Freighter. */
function chipFor(role: "institute" | "parent") {
  const label = role === "institute" ? "Institute" : "Parent";
  return kind(role) === "freighter"
    ? { label: "Freighter", switchTo: "Use test wallet" }
    : { label: `${label} test wallet`, switchTo: "Use Freighter" };
}
