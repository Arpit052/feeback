import deployment from "../deployment.json";
import { explorerContract } from "../chain.ts";
import { logo } from "../logo.ts";
import { footer, topbar } from "../ui.ts";
import { short } from "../util.ts";

const CONTRACT = (deployment as { contractId?: string }).contractId ?? "";

const MONTHS = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];
const FULL = ["April", "May", "June", "July", "August", "September", "October", "November", "December", "January", "February", "March"];
const FEE = 8000;
const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

const LEFT_IN = 3; // July

/** The hero example: a student who leaves in July, shown on the April to March academic year. */
function timeline(): string {
  const taught = LEFT_IN + 1;
  const dots = MONTHS.map((m, i) => {
    const state = i < LEFT_IN ? "paid" : i === LEFT_IN ? "left" : "back";
    return `<li class="tl-m ${state}"><span class="tl-dot"></span><b>${m}</b></li>`;
  }).join("");
  const at = (LEFT_IN / (MONTHS.length - 1)) * 100;
  return `<figcaption>
      <span class="who"><b>Riya</b>, ${rupees(FEE)} a month</span>
      <span class="tag">Left in ${FULL[LEFT_IN]}</span>
    </figcaption>
    <div class="tl-sum">
      <div><small>Paid to institute</small><b>${rupees(taught * FEE)}</b></div>
      <div class="r"><small>Back to parents</small><b class="green">${rupees((12 - taught) * FEE)}</b></div>
    </div>
    <div class="tl" style="--at:${at}%">
      <span class="tl-flag">Riya leaves in ${FULL[LEFT_IN]}</span>
      <ol aria-label="Academic year, April 2026 to March 2027">${dots}</ol>
    </div>
    <div class="tl-boxes">
      <div class="tl-box"><b>Apr – ${MONTHS[LEFT_IN]}</b><span>${taught} months taught. ${FULL[LEFT_IN]} counts as taught.</span></div>
      <div class="tl-box back"><b>${MONTHS[LEFT_IN + 1]} – Mar</b><span>${12 - taught} months never taught. ${rupees(FEE)} each comes back the moment she leaves.</span></div>
    </div>
    <p class="tl-year">Academic year April 2026 to March 2027</p>`;
}

const coins = `<div class="coins" aria-hidden="true">
  <span class="coin c1"><span class="face">${logo()}</span></span>
  <span class="coin c2"><span class="face">${logo()}</span></span>
  <span class="coin c3"><span class="face">${logo()}</span></span>
</div>`;

export function renderHome(root: HTMLElement) {
  root.innerHTML = `
  <div class="cover home">
    ${topbar("home")}
    ${coins}
    <section class="hero wrap">
      <div class="hero-text">
        <p class="kicker">Coaching fees on Stellar</p>
        <h1>Wrong coaching? Your child can still leave.</h1>
        <p class="lede">Families take loans and spend savings to pay a year of coaching upfront. Once it is paid, a student who is struggling, or in the wrong place, stays anyway, because leaving means losing the money.</p>
        <p class="lede">FeeBack holds the fee in a contract. The institute is paid for each month it teaches, and the months not taught always come back.</p>
        <div class="actions">
          <a class="btn green" href="#/institute">Create a course</a>
          <a class="btn line-dark" href="#/parent">Join with a course link</a>
        </div>
      </div>

      <div class="hero-cards">
        <figure class="card cal-card" aria-label="Example: a student who leaves in July">${timeline()}</figure>
        <dl class="card facts-card">
          <div><dt>Refund under the 2024 coaching guidelines</dt><dd>within 10 days</dd></div>
          <div><dt>Refund on FeeBack</dt><dd>1 transaction</dd></div>
          <div><dt>Contract on testnet</dt><dd>${CONTRACT ? `<a href="${explorerContract(CONTRACT)}" target="_blank" rel="noopener">${short(CONTRACT)}</a>` : "Not deployed"}</dd></div>
        </dl>
      </div>
    </section>
  </div>

  <main class="page">
    <section class="wrap band how">
      <div class="band-head">
        <h2>How the fee moves</h2>
        <p>These rules are in the contract code. The institute cannot change them after a parent pays.</p>
      </div>
      <ol class="steps">
        <li class="card"><b>The parent pays into FeeBack</b>The whole fee waits in a contract on Stellar. Nobody can take it out by hand, not the institute and not FeeBack.</li>
        <li class="card"><b>The institute is paid monthly</b>After each month is taught, that month's fee can be collected. Never a month in advance.</li>
        <li class="card"><b>Leaving returns the rest</b>The current month counts as taught. Every later month goes back to the parent at once. A parent never needs the institute's permission to leave, so no family is stuck waiting on a centre that has shut.</li>
      </ol>
      <p class="fine">What FeeBack guarantees: you never pay for a month that has not started. It does not judge how well a month was taught. If the teaching is not working, leaving is the remedy, and it costs only the current month.</p>
    </section>

    <section class="wrap band why">
      <div class="band-head">
        <h2>Why we built it</h2>
        <p>It happens in every kind of coaching: entrance exams, UPSC and SSC, bank exams, CA, school tuition.</p>
      </div>
      <div class="cols">
        <article class="card">
          <h3>The wrong place costs a year</h3>
          <p>A student who realises the batch, the teacher or the subject is not right for them often stays to the end, because the whole fee is already gone.</p>
        </article>
        <article class="card">
          <h3>Centres can shut overnight</h3>
          <p>In January 2025 several centres of a large coaching chain shut while families had paid ₹1 to 5 lakh in advance. Refunds were promised for June 2026, almost a year and a half later. With FeeBack an institute never holds fees for months it has not taught.</p>
        </article>
        <article class="card">
          <h3>A refund rule already exists</h3>
          <p>The 2024 guidelines already require a pro-rata refund within 10 days. Coaching complaints to the National Consumer Helpline still tripled, from 5,351 in 2022–23 to 16,276 in 2023–24. On FeeBack the refund is part of the same transaction as leaving.</p>
        </article>
      </div>
    </section>

    <section class="wrap band inst">
      <div class="band-head">
        <h2>What the institute gets</h2>
        <p>FeeBack only works if institutes list their courses on it. This is why they would.</p>
      </div>
      <div class="cols">
        <article class="card">
          <h3>An easier yes from parents</h3>
          <p>Asking for a full year upfront is the hardest part of admission. When the parent knows the untaught months can come back, paying upfront stops being a gamble.</p>
        </article>
        <article class="card">
          <h3>Paid on time, every month</h3>
          <p>The whole fee is already in the contract on day one. Each month's share can be collected as soon as the month ends, with no instalments to chase.</p>
        </article>
        <article class="card">
          <h3>The refund rule, handled</h3>
          <p>The 2024 guidelines ask for pro-rata refunds within 10 days, and the Delhi State Consumer Commission has said advance fees can only be used for the period being taught. FeeBack does both by design.</p>
        </article>
      </div>
    </section>

    <section class="wrap band real">
      <div class="band-head">
        <h2>How it would work with real money</h2>
        <p>This demo uses free test XLM. In a real launch a parent pays by UPI and never sees crypto.</p>
      </div>
      <ol class="flow" aria-label="How money would move in a real launch">
        <li class="card"><b>UPI</b><span>Parent pays ₹96,000</span></li>
        <li class="card"><b>On-ramp</b><span>Rupees become a stablecoin such as USDC</span></li>
        <li class="card accent"><b>FeeBack contract</b><span>Pays the institute monthly, refunds the rest</span></li>
        <li class="card"><b>Off-ramp</b><span>Refund goes back to the parent's bank as rupees</span></li>
      </ol>
      <p class="fine">Network fees could be paid by FeeBack so families hold no XLM (not built in this demo). A real launch also needs a licensed rupee on-ramp and off-ramp partner and a legal review under Indian payment and crypto rules.</p>
    </section>

    <section class="wrap band">
      <div class="try card cta">
        <div>
          <h2>Try both sides in two minutes</h2>
          <p>List a course with 1-minute months, open its link as a parent in the same browser, pay, watch the months pass and press Leave. Every step is a real transaction on Stellar testnet.</p>
        </div>
        <a class="btn green" href="#/institute">Start as an institute</a>
      </div>
    </section>
    ${footer()}
  </main>`;

}
