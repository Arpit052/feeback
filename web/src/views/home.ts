import deployment from "../deployment.json";
import { explorerContract } from "../chain.ts";
import { footer, topbar } from "../ui.ts";
import { short } from "../util.ts";

const CONTRACT = (deployment as { contractId?: string }).contractId ?? "";

/** The 12-month strip in the hero: 4 counted, 8 returned. */
const strip = Array.from({ length: 12 }, (_, i) =>
  `<span class="seg ${i < 4 ? "used" : "back"}" title="Month ${i + 1}: ${i < 4 ? "paid to the institute" : "returned"}"></span>`).join("");

const coinFace = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M78 30A34 34 0 1 1 50 16" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/><path d="M42 8l9 8-9 8" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg><b>₹</b>`;
const coins = `<div class="coins" aria-hidden="true">
  <span class="coin c1"><span class="face">${coinFace}</span></span>
  <span class="coin c2"><span class="face">${coinFace}</span></span>
  <span class="coin c3"><span class="face">${coinFace}</span></span>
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
        <figure class="card meter-card" aria-label="Example: a student who leaves in month 4">
          <figcaption>
            <span class="who"><b>Riya</b>, 12-month batch</span>
            <span class="tag">Left in month 4</span>
          </figcaption>
          <p class="big">₹64,000</p>
          <p class="sub">came back to her parents in the same transaction</p>
          <div class="strip" role="img" aria-label="4 months paid to the institute, 8 months returned">${strip}</div>
          <div class="legend"><span><i class="seg used"></i>Paid to institute, ₹32,000</span><span><i class="seg back"></i>Returned, ₹64,000</span></div>
        </figure>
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
        <p>Three rules, written into the contract. Nobody can change them for one family.</p>
      </div>
      <ol class="steps">
        <li class="card"><b>The parent pays into FeeBack</b>The whole fee waits in a contract on Stellar. Nobody can take it out by hand, not the institute and not FeeBack.</li>
        <li class="card"><b>The institute is paid monthly</b>After each month is taught, that month's fee can be collected. Never a month in advance.</li>
        <li class="card"><b>Leaving returns the rest</b>The current month counts as taught. Every later month goes back to the parent at once. If the institute closes the course, only finished months count.</li>
      </ol>
    </section>

    <section class="wrap band why">
      <div class="band-head">
        <h2>Why the fee should be able to leave with the student</h2>
        <p>It happens in every kind of coaching: entrance exams, UPSC and SSC, bank exams, CA, school tuition.</p>
      </div>
      <div class="cols">
        <article class="card">
          <h3>The wrong place costs a year</h3>
          <p>A student who realises the batch, the teacher or the subject is not right for them often stays to the end, because the whole fee is already gone. FeeBack makes leaving a decision about the student, not about the money.</p>
        </article>
        <article class="card">
          <h3>Centres can shut overnight</h3>
          <p>In January 2025 several centres of a large coaching chain closed while families had paid lakhs in advance. With FeeBack an institute never holds fees for months it has not taught.</p>
        </article>
        <article class="card">
          <h3>The rule exists. The refund often doesn't.</h3>
          <p>The 2024 guidelines already require a pro-rata refund within 10 days. Families still chase it through helplines and consumer courts. FeeBack follows the rule without being asked.</p>
        </article>
      </div>
    </section>

    <section class="wrap band real">
      <div class="band-head">
        <h2>Parents pay in rupees. The contract does the rest.</h2>
        <p>This demo uses free test XLM. In a real launch a parent pays by UPI and never sees crypto.</p>
      </div>
      <ol class="flow" aria-label="How money would move in a real launch">
        <li class="card"><b>UPI</b><span>Parent pays ₹96,000</span></li>
        <li class="card"><b>On-ramp</b><span>Rupees become a stablecoin such as USDC</span></li>
        <li class="card accent"><b>FeeBack contract</b><span>Pays the institute monthly, refunds the rest</span></li>
        <li class="card"><b>Off-ramp</b><span>Refund goes back to the parent's bank as rupees</span></li>
      </ol>
      <p class="fine">FeeBack can cover the network fees, so families would need no XLM. A real launch still needs a licensed on-ramp partner in India and a legal review.</p>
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
