// The demo story, run for real on testnet. Used by the web page and the CI script.
import type { Keypair } from "@stellar/stellar-sdk";
import * as chain from "./chain.ts";

export const MONTHLY_FEE = 100n * chain.XLM;
export const MONTHS = 12;
export const MONTH_SECONDS = 30; // one "month" lasts 30 seconds in the demo

export interface Step { text: string; hash?: string }
export interface Snapshot {
  contractId: string;
  month: number;
  held: bigint;
  toInstitute: bigint;
  refunded: bigint;
  left: boolean;
}
export interface Hooks { step: (s: Step) => void; update: (s: Snapshot) => void }

export async function runScenario(wasmHash: string, hooks: Hooks) {
  const say = (text: string, hash?: string) => hooks.step({ text, hash });

  say("Creating test wallets for the institute and for Sunita, a parent…");
  const institute: Keypair = await chain.newFundedAccount();
  const parent: Keypair = await chain.newFundedAccount();

  const { contractId, hash } = await chain.deploy(institute, wasmHash);
  say("FeeBack contract is live on Stellar testnet", hash);

  const course = await chain.createCourse(contractId, institute, MONTHLY_FEE, MONTHS, BigInt(MONTH_SECONDS));
  say("Kota Prep lists a 12-month course at 100 XLM a month", course.hash);

  const enrolled = await chain.enroll(contractId, parent, course.courseId);
  say("Sunita pays the full 1,200 XLM, into the contract, not to Kota Prep", enrolled.hash);
  const e = enrolled.enrollmentId;
  const { start } = await chain.readEnrollment(contractId, parent.publicKey(), e);

  const refresh = async (month: number) => {
    const en = await chain.readEnrollment(contractId, parent.publicKey(), e);
    hooks.update({
      contractId,
      month,
      held: await chain.balance(parent.publicKey(), contractId),
      toInstitute: MONTHLY_FEE * BigInt(en.paid_months),
      refunded: en.refunded,
      left: en.final_months !== null,
    });
  };
  await refresh(1);

  say("Classes run for two months…");
  await chain.waitUntil(start, 2 * MONTH_SECONDS);
  await refresh(3);
  say("Kota Prep collects 200 XLM for the two months it taught", (await chain.release(contractId, institute, e)).hash);
  await refresh(3);

  say("In month 3 her son is unwell and has to stop. Sunita presses Leave.");
  say("Kota Prep keeps 3 months. 900 XLM goes back to Sunita, in the same transaction.",
    (await chain.leave(contractId, parent, e)).hash);
  await refresh(3);
  return contractId;
}
