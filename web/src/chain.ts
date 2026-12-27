// Everything that talks to Stellar testnet. Shared by the web app and scripts/demo.ts.
import {
  Address, Asset, BASE_FEE, Contract, Keypair, Networks, Operation, SorobanDataBuilder, Transaction,
  TransactionBuilder,
  nativeToScVal, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";

/**
 * Anything that can sign for an account: a test wallet kept in the browser (a Keypair),
 * or an external wallet such as Freighter that signs the transaction XDR itself.
 */
export type Signer = Keypair | ExternalSigner;
export interface ExternalSigner {
  publicKey(): string;
  signXdr(xdr: string): Promise<string>;
}

const RPC_URL = "https://soroban-testnet.stellar.org";
const server = new rpc.Server(RPC_URL);
const passphrase = Networks.TESTNET;

export const XLM = 10_000_000n;
export const TOKEN_ID = Asset.native().contractId(passphrase);
export const explorerTx = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
export const explorerContract = (id: string) => `https://stellar.expert/explorer/testnet/contract/${id}`;
export const explorerAccount = (id: string) => `https://stellar.expert/explorer/testnet/account/${id}`;

export interface Course {
  name: string; institute: string; token: string; monthly_fee: bigint; months: number;
  trial_months: number; notice_months: number; period: bigint; closed_at: bigint | null;
}
export interface Enrollment {
  course: number; parent: string; start: bigint; paid_months: number;
  final_months: number | null; refunded: bigint;
}
export interface Quote { months_used: number; to_institute: bigint; refund: bigint }

/** The contract's errors, in the words a parent or institute would use. */
const CONTRACT_ERRORS: Record<number, string> = {
  1: "Check the course details: a name up to 60 characters, a fee above zero, 1 to 60 months, a trial of up to 3 months and a notice of up to 2 months.",
  2: "This course does not exist on FeeBack. Check the link you were sent.",
  3: "This enrollment does not exist.",
  4: "This course has been closed by the institute, so it no longer takes new students.",
  5: "This student has already left the course and been refunded.",
  6: "Nothing is due yet. The institute is paid only after a month has been taught.",
};

export class ChainError extends Error {
  readonly code?: number;
  constructor(message: string, code?: number) {
    super(message);
    this.code = code;
  }
}

export function explain(raw: string): ChainError {
  const m = raw.match(/Error\(Contract, #(\d+)\)/);
  if (m) return new ChainError(CONTRACT_ERRORS[Number(m[1])] ?? raw, Number(m[1]));
  if (/underfunded|balance/i.test(raw)) return new ChainError("This wallet does not have enough test XLM.");
  return new ChainError(raw);
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fund(publicKey: string) {
  const res = await fetch(`https://friendbot.stellar.org?addr=${publicKey}`);
  if (!res.ok) throw new ChainError("The testnet faucet did not answer. Try again in a minute.");
}

export async function newFundedAccount(): Promise<Keypair> {
  const kp = Keypair.random();
  await fund(kp.publicKey());
  return kp;
}

async function build(source: string, op: xdr.Operation) {
  const account = await server.getAccount(source);
  return new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: passphrase })
    .addOperation(op)
    .setTimeout(60)
    .build();
}

/** Why the network turned a transaction down before it reached a ledger, e.g. "txBadSeq". */
function rejection(sent: rpc.Api.SendTransactionResponse): string {
  try {
    return sent.errorResult?.result.type ?? sent.status;
  } catch {
    return sent.status;
  }
}

/**
 * Simulates, signs and sends one contract call, then waits for it to land.
 * A testnet node can lag a ledger behind: it may hand out an old sequence number, or simulate
 * on old state so the transaction fails on chain. Neither changes anything but the fee, so
 * the call is rebuilt, simulated again and resent, up to four times.
 */
async function send(kp: Signer, op: xdr.Operation) {
  for (let attempt = 1; ; attempt++) {
    const raw = await build(kp.publicKey(), op);
    const sim = await server.simulateTransaction(raw);
    if (rpc.Api.isSimulationError(sim)) throw explain(sim.error);
    if (rpc.Api.isSimulationSuccess(sim) && BigInt(sim.minResourceFee) > 100n * XLM) {
      throw new ChainError(`The network asked for an unusually high fee (${sim.minResourceFee} stroops).`);
    }
    if (rpc.Api.isSimulationRestore(sim) && attempt < 4) {
      // Part of the course or enrollment has expired from live storage. Bring it back first,
      // then simulate the call again.
      await restore(kp, sim.restorePreamble);
      continue;
    }
    const tx = await sign(kp, rpc.assembleTransaction(raw, sim).build());
    const sent = await server.sendTransaction(tx);
    if (sent.status !== "PENDING") {
      const reason = rejection(sent);
      const retry = sent.status === "TRY_AGAIN_LATER" || /badseq/i.test(reason);
      if (retry && attempt < 4) {
        await sleep(3000 * attempt);
        continue;
      }
      throw new ChainError(`The network did not accept the transaction (${reason}). Try again in a moment.`);
    }
    const done = await server.pollTransaction(sent.hash, { attempts: 30 });
    if (done.status === rpc.Api.GetTransactionStatus.FAILED && attempt < 4) {
      // A failed transaction changes nothing but the fee. It usually means the simulation ran
      // on a node a ledger behind. Simulating again on fresh state either succeeds or reports
      // the real contract error.
      await sleep(3000 * attempt);
      continue;
    }
    if (done.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
      throw new ChainError(`The transaction did not go through (${done.status}).`);
    }
    return { hash: sent.hash, value: done.returnValue };
  }
}

async function sign(kp: Signer, tx: Transaction): Promise<Transaction> {
  if (kp instanceof Keypair) {
    tx.sign(kp);
    return tx;
  }
  return TransactionBuilder.fromXDR(await kp.signXdr(tx.toXDR()), passphrase) as Transaction;
}

/** Restores archived contract data, using the footprint and fee the simulation asked for. */
async function restore(kp: Signer, preamble: { minResourceFee: string; transactionData: SorobanDataBuilder }) {
  const account = await server.getAccount(kp.publicKey());
  const fee = (BigInt(BASE_FEE) + BigInt(preamble.minResourceFee)).toString();
  const tx = new TransactionBuilder(account, { fee, networkPassphrase: passphrase })
    .setSorobanData(preamble.transactionData.build())
    .addOperation(Operation.restoreFootprint({}))
    .setTimeout(60)
    .build();
  const sent = await server.sendTransaction(await sign(kp, tx));
  if (sent.status !== "PENDING") throw new ChainError(`Could not restore expired course data (${rejection(sent)}).`);
  const done = await server.pollTransaction(sent.hash, { attempts: 30 });
  if (done.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    throw new ChainError(`Could not restore expired course data (${done.status}).`);
  }
}

const call = (id: string, fn: string, ...args: xdr.ScVal[]) => new Contract(id).call(fn, ...args);
const addr = (kp: Signer) => new Address(kp.publicKey()).toScVal();
const u32 = (n: number) => nativeToScVal(n, { type: "u32" });

export async function createCourse(
  id: string, institute: Signer, name: string, monthlyFee: bigint, months: number,
  trialMonths: number, noticeMonths: number, period: bigint,
) {
  const r = await send(institute, call(id, "create_course", addr(institute), nativeToScVal(name, { type: "string" }),
    new Address(TOKEN_ID).toScVal(), nativeToScVal(monthlyFee, { type: "i128" }), u32(months),
    u32(trialMonths), u32(noticeMonths), nativeToScVal(period, { type: "u64" })));
  return { hash: r.hash, courseId: scValToNative(r.value!) as number };
}

export async function enroll(id: string, parent: Signer, course: number) {
  const r = await send(parent, call(id, "enroll", addr(parent), u32(course)));
  return { hash: r.hash, enrollmentId: scValToNative(r.value!) as number };
}

export const release = (id: string, kp: Signer, enrollment: number) => send(kp, call(id, "release", u32(enrollment)));
export const leave = (id: string, kp: Signer, enrollment: number) => send(kp, call(id, "leave", u32(enrollment)));
export const closeCourse = (id: string, institute: Signer, course: number) =>
  send(institute, call(id, "close_course", u32(course)));

/** Reads go through simulation, which needs any funded account as the source. */
async function read<T>(id: string, source: string, fn: string, ...args: xdr.ScVal[]): Promise<T> {
  const sim = await server.simulateTransaction(await build(source, call(id, fn, ...args)));
  if (rpc.Api.isSimulationError(sim)) throw explain(sim.error);
  if (!rpc.Api.isSimulationSuccess(sim)) throw new ChainError(`Could not read ${fn} from the contract.`);
  return scValToNative(sim.result!.retval) as T;
}
export const readCourse = (id: string, src: string, c: number) => read<Course>(id, src, "course", u32(c));
export const readEnrollment = (id: string, src: string, e: number) => read<Enrollment>(id, src, "enrollment", u32(e));
export const readQuote = (id: string, src: string, e: number) => read<Quote>(id, src, "quote", u32(e));
export const readCourseEnrollments = (id: string, src: string, c: number) =>
  read<number[]>(id, src, "course_enrollments", u32(c));

/** XLM balance of any address; `source` must be a funded account used only for the read. */
export async function balance(source: string, account: string): Promise<bigint> {
  return read<bigint>(TOKEN_ID, source, "balance", new Address(account).toScVal());
}

export async function accountExists(publicKey: string): Promise<boolean> {
  try {
    await server.getAccount(publicKey);
    return true;
  } catch {
    return false;
  }
}

/** Waits until `seconds` after `start` on ledger time, with a margin. */
export async function waitUntil(start: bigint, seconds: number) {
  await sleep(Math.max(0, (Number(start) + seconds) * 1000 - Date.now()) + 7000);
}
