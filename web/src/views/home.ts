import { footer, topbar } from "../ui.ts";

const sample = [
  ["01 Apr", "Fee paid in, 12 months", "", "", "96,000"],
  ["01 May", "April taught", "8,000", "", "88,000"],
  ["01 Jun", "May taught", "8,000", "", "80,000"],
  ["01 Jul", "June taught", "8,000", "", "72,000"],
  ["09 Jul", "Left in July, counted", "8,000", "", "64,000"],
  ["09 Jul", "Refund, Aug to Mar", "", "64,000", "0"],
];

export function renderHome(root: HTMLElement) {
  root.innerHTML = `
  <div class="cover">
    ${topbar("home")}
    <section class="hero wrap">
      <div class="hero-text">
        <h1>Wrong coaching? Your child can still leave.</h1>
        <p class="lede">Families take loans and spend savings to pay a year of coaching upfront. Once it is paid, a student who is struggling, or in the wrong place, stays anyway, because leaving means losing the money.</p>
        <p class="lede">It happens in every kind of coaching: entrance exams, UPSC and SSC, bank exams, CA, school tuition.</p>
        <p class="lede">FeeBack holds the fee like a passbook. The institute is paid for each month it teaches, and the months not taught always come back.</p>
        <div class="actions">
          <a class="btn gold" href="#/institute">Create a course</a>
          <a class="btn line" href="#/parent">Join with a course link</a>
        </div>
        <dl class="facts">
          <div><dt>10 days</dt><dd>to refund unused months under India's 2024 coaching guidelines</dd></div>
          <div><dt>1 transaction</dt><dd>to refund them on FeeBack</dd></div>
        </dl>
      </div>
      <figure class="book sample" aria-label="Sample passbook for a student who leaves in month 4">
        <figcaption class="book-head">
          <div><small>Sample fee account</small><strong>Riya, 12-month batch</strong></div>
          <div class="r"><small>Institute</small><span>Pragati Classes</span></div>
        </figcaption>
        <table class="ledger">
          <thead><tr><th>Date</th><th>Particulars</th><th class="n">To institute</th><th class="n">Back to you</th><th class="n">Held</th></tr></thead>
          <tbody>${sample.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td><td class="n out">${r[2]}</td><td class="n back">${r[3]}</td><td class="n">${r[4]}</td></tr>`).join("")}</tbody>
        </table>
        <p class="closing"><span>Amounts in rupees, to show the idea. The live app uses test XLM.</span></p>
      </figure>
    </section>
  </div>

  <main class="page">
    <section class="wrap why">
      <h2>Why a fee should be able to leave with the student</h2>
      <div class="cols">
        <article>
          <h3>The wrong place costs a year</h3>
          <p>A student who realises the batch, the teacher or the subject is not right for them often stays to the end, because the whole fee is already gone. FeeBack makes leaving a decision about the child, not about the money.</p>
        </article>
        <article>
          <h3>Centres can shut overnight</h3>
          <p>In January 2025 several centres of a large coaching chain closed while families had paid lakhs in advance. With FeeBack an institute cannot hold fees for months it has not taught yet.</p>
        </article>
        <article>
          <h3>The rule exists. The refund often doesn't.</h3>
          <p>The 2024 guidelines already require a pro-rata refund within 10 days. Families still chase it through helplines and consumer courts. FeeBack enforces the rule in code.</p>
        </article>
      </div>
    </section>

    <section class="wrap how">
      <h2>How the fee moves</h2>
      <ol class="steps">
        <li><b>The parent pays into FeeBack.</b> The full fee waits in a contract on Stellar. Nobody can take it out by hand, not the institute and not FeeBack.</li>
        <li><b>The institute is paid monthly.</b> After each month is taught, that month's fee can be collected. Never a month in advance.</li>
        <li><b>Leaving returns the rest.</b> The current month counts as taught. Every later month goes back to the parent in the same transaction. If the institute closes the course, only finished months count.</li>
      </ol>
    </section>

    <section class="wrap try">
      <h2>Try both sides in two minutes</h2>
      <p>Create a course as an institute with 1-minute months, open its link as a parent in the same browser, pay, watch the months pass and press Leave. Every step is a real transaction on Stellar testnet.</p>
      <a class="btn green" href="#/institute">Start as an institute</a>
    </section>
    ${footer()}
  </main>`;
}
