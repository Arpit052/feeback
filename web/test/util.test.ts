// Checks that the screens show the same numbers the contract would produce.
// The cases match contracts/feeback/src/test.rs: 12 months of 100 XLM, 30 second months.
import { test } from "node:test";
import assert from "node:assert/strict";
import { XLM, explain, type Course, type Enrollment } from "../src/chain.ts";
import { esc, leaveCost, standing, terms, xlm } from "../src/util.ts";

const FEE = 100n * XLM;
const MONTH = 30;
const course = (closed_at: bigint | null = null, trial_months = 0, notice_months = 0): Course => ({
  name: "JEE 2027", institute: "G", token: "C", monthly_fee: FEE, months: 12, trial_months, notice_months,
  period: BigInt(MONTH), closed_at,
});
const enrollment = (over: Partial<Enrollment> = {}): Enrollment => ({
  course: 0, parent: "G", start: 0n, paid_months: 0, final_months: null, refunded: 0n, ...over,
});

test("leaving in any month: the current month counts, the rest comes back", () => {
  for (let month = 0; month <= 13; month++) {
    const s = standing(course(), enrollment(), month * MONTH + 1);
    const used = Math.min(12, month + 1);
    assert.equal(s.usedIfLeave, used, `month ${month}`);
    assert.equal(s.refundIfLeave, FEE * BigInt(12 - used), `month ${month}`);
    assert.equal(s.held, 12n * FEE);
  }
});

test("collected months are no longer held, and a begun month is due on its first day", () => {
  const s = standing(course(), enrollment({ paid_months: 2 }), 2 * MONTH + 5);
  assert.equal(s.completed, 2);
  assert.equal(s.current, 3);
  assert.equal(s.begun, 3);
  assert.equal(s.due, 1);
  assert.equal(s.held, 10n * FEE);
  assert.equal(s.refundIfLeave, 9n * FEE);
  assert.equal(s.nextAt, 3 * MONTH);
});

test("a month already paid is never refunded, even when the course closes mid-month", () => {
  const s = standing(course(BigInt(2 * MONTH + 10)), enrollment({ paid_months: 3 }), 9 * MONTH);
  assert.equal(s.usedIfLeave, 3);
  assert.equal(s.refundIfLeave, 9n * FEE);
  assert.equal(s.due, 0);
});

test("a closed course counts only finished months, however long you wait", () => {
  const closedAt = BigInt(4 * MONTH + 10);
  for (const now of [4 * MONTH + 10, 40 * MONTH]) {
    const s = standing(course(closedAt), enrollment(), now);
    assert.equal(s.completed, 4);
    assert.equal(s.current, 0);
    assert.equal(s.usedIfLeave, 4);
    assert.equal(s.refundIfLeave, 8n * FEE);
  }
});

test("after leaving nothing more is refundable", () => {
  const s = standing(course(), enrollment({ paid_months: 3, final_months: 3, refunded: 9n * FEE }), 3 * MONTH);
  assert.equal(s.left, true);
  assert.equal(s.refundIfLeave, 0n);
  assert.equal(s.held, 0n);
  assert.equal(s.current, 0);
});

test("a fully taught course has no current month", () => {
  const s = standing(course(), enrollment(), 12 * MONTH + 1);
  assert.equal(s.current, 0);
  assert.equal(s.refundIfLeave, 0n);
});

test("contract errors become plain sentences", () => {
  assert.match(explain("HostError: Error(Contract, #6)").message, /Nothing is due yet/);
  assert.equal(explain("HostError: Error(Contract, #4)").code, 4);
  assert.match(explain("op_underfunded").message, /enough test XLM/);
  assert.equal(explain("something else").message, "something else");
});

test("amounts and text are formatted safely", () => {
  assert.equal(xlm(1_200n * XLM), "1,200 XLM");
  assert.equal(xlm(15_000_000n), "1.5 XLM");
  assert.equal(xlm(-2n * XLM), "-2 XLM");
  assert.equal(esc(`<b onclick="x">'&'</b>`), "&lt;b onclick=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/b&gt;");
});

test("trial costs one month, notice applies after it (same cases as the contract test)", () => {
  for (let month = 0; month <= 13; month++) {
    const s = standing(course(null, 2, 1), enrollment(), month * MONTH + 1);
    const done = Math.min(12, month);
    const used = done < 2 ? done + 1 : Math.min(12, done + 2);
    assert.equal(s.usedIfLeave, used, `month ${month}`);
    assert.equal(s.refundIfLeave, FEE * BigInt(12 - used), `month ${month}`);
    assert.equal(s.inTrial, done < 2, `month ${month}`);
  }
});

test("closing a course waives the notice", () => {
  const s = standing(course(BigInt(5 * MONTH + 1), 2, 1), enrollment(), 9 * MONTH);
  assert.equal(s.usedIfLeave, 5);
  assert.equal(s.noticeIfLeave, 0);
});

test("terms and leaving cost read as plain sentences", () => {
  assert.equal(terms(course(null, 2, 1)), "2-month trial, then 1 month notice");
  assert.equal(terms(course(null, 0, 2)), "2 months notice when leaving");
  assert.equal(terms(course(null, 2, 3)), "2-month trial, then 3 months notice");
  assert.equal(terms(course()), "No notice period");
  assert.equal(leaveCost(standing(course(null, 2, 1), enrollment(), 3 * MONTH + 1)), "Month 4 counts as taught, plus 1 month notice.");
  assert.equal(leaveCost(standing(course(null, 2, 1), enrollment(), 1)), "Month 1 counts as taught.");
});
