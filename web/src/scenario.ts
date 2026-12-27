// The demo story, run for real on testnet by CI to record PROOF.md.
import type { Keypair } from "@stellar/stellar-sdk";
import * as chain from "./chain.ts";

export const MONTHLY_FEE = 100n * chain.XLM;
export const MONTHS = 12;
export const MONTH_SECONDS = 30;

export interface Step { text: string; hash?: string }

export async function runScenario(contractId: string, step: (s: Step) => void) {
  const say = (text: string, hash?: string) => step({ text, hash });

  const institute: Keypair = await chain.newFundedAccount();
  const parent: Keypair = await chain.newFundedAccount();
  const other: Keypair = await chain.newFundedAccount();

  const course = await chain.createCourse(
    contractId, institute, "Morning batch (demo)", MONTHLY_FEE, MONTHS, 2, 1, BigInt(MONTH_SECONDS),
  );
  say("An institute lists a 12-month course at 100 XLM a month, with a 2-month trial and 1 month of notice", course.hash);

  const a = await chain.enroll(contractId, parent, course.courseId);
  say("A parent pays the full 1,200 XLM into the contract, and month 1's 100 XLM goes to the institute at once", a.hash);
  const b = await chain.enroll(contractId, other, course.courseId);
  say("A second parent pays the full 1,200 XLM", b.hash);
  const { start } = await chain.readEnrollment(contractId, parent.publicKey(), a.enrollmentId);

  await chain.waitUntil(start, 2 * MONTH_SECONDS);
  say("On the first day of month 3, the institute collects 200 XLM for months 2 and 3",
    (await chain.release(contractId, institute, a.enrollmentId)).hash);
  say("In month 3, after the trial, the first student leaves: the institute keeps month 3 and 1 month of notice, and 800 XLM goes back to the parent",
    (await chain.leave(contractId, parent, a.enrollmentId)).hash);
  say("The institute shuts the course", (await chain.closeCourse(contractId, institute, course.courseId)).hash);
  say("Anyone refunds the second family for every month not taught, with no notice because the institute closed the course",
    (await chain.leave(contractId, institute, b.enrollmentId)).hash);
}
