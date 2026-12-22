// Everything that talks to Stellar testnet. Shared by the web demo and scripts/demo.ts.
import {
  Address, Asset, BASE_FEE, Contract, Keypair, Networks, Operation, TransactionBuilder,
  nativeToScVal, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";

const RPC_URL = "https://soroban-testnet.stellar.org";
const server = new rpc.Server(RPC_URL);
const passphrase = Networks.TESTNET;

export const XLM = 10_000_000n;
export const TOKEN_ID = Asset.native().contractId(passphrase);
export const explorerTx = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
export const explorerContract = (id: string) => `https://stellar.expert/explorer/testnet/contract/${id}`;

export interface Enrollment {
  course: number; parent: string; start: bigint; paid_months: number;
  final_months: number | null; refunded: bigint;
}
export interface Quote { months_used: number; to_institute: bigint; refund: bigint }

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function newFundedAccount(): Promise<Keypair> {
  const kp = Keypair.random();
  const res = await fetch(`https://friendbot.stellar.org?addr=${kp.publicKey()}`);
  if (!res.ok) throw new Error(`Friendbot could not fund a test account (${res.status})`);
  return kp;
}

async function build(source: string, op: xdr.Operation) {
  const account = await server.getAccount(source);
  return new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: passphrase })
    .addOperation(op)
    .setTimeout(60)
    .build();
}

async function send(kp: Keypair, op: xdr.Operation) {
  const raw = await build(kp.publicKey(), op);
  const sim = await server.simulateTransaction(raw);
  if (rpc.Api.isSimulationError(sim)) throw new Error(`Simulation failed: ${sim.error}`);
  if (rpc.Api.isSimulationSuccess(sim) && BigInt(sim.minResourceFee) > 100n * XLM) {
    throw new Error(`Network asked for an unusually high fee (${sim.minResourceFee} stroops)`);
  }
  const tx = rpc.assembleTransaction(raw, sim).build();
  tx.sign(kp);
  const sent = await server.sendTransaction(tx);
  if (sent.status !== "PENDING") throw new Error(`Transaction rejected: ${sent.status}`);
  const done = await server.pollTransaction(sent.hash, { attempts: 30 });
  if (done.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    throw new Error(`Transaction ${sent.hash} ended as ${done.status}`);
  }
  return { hash: sent.hash, value: done.returnValue };
}

export async function deploy(kp: Keypair, wasmHash: string) {
  const hashBytes = Uint8Array.from(wasmHash.match(/../g)!, (h) => parseInt(h, 16));
  const { hash, value } = await send(
    kp,
    Operation.createCustomContract({ address: new Address(kp.publicKey()), wasmHash: hashBytes as never }),
  );
  return { hash, contractId: Address.fromScVal(value!).toString() };
}

const call = (id: string, fn: string, ...args: xdr.ScVal[]) => new Contract(id).call(fn, ...args);
const addr = (kp: Keypair) => new Address(kp.publicKey()).toScVal();
const u32 = (n: number) => nativeToScVal(n, { type: "u32" });

export async function createCourse(id: string, institute: Keypair, monthlyFee: bigint, months: number, period: bigint) {
  const r = await send(institute, call(id, "create_course", addr(institute), new Address(TOKEN_ID).toScVal(),
    nativeToScVal(monthlyFee, { type: "i128" }), u32(months), nativeToScVal(period, { type: "u64" })));
  return { hash: r.hash, courseId: scValToNative(r.value!) as number };
}

export async function enroll(id: string, parent: Keypair, course: number) {
  const r = await send(parent, call(id, "enroll", addr(parent), u32(course)));
  return { hash: r.hash, enrollmentId: scValToNative(r.value!) as number };
}

export const release = (id: string, kp: Keypair, enrollment: number) => send(kp, call(id, "release", u32(enrollment)));
export const leave = (id: string, parent: Keypair, enrollment: number) => send(parent, call(id, "leave", u32(enrollment)));

async function read<T>(id: string, source: string, fn: string, ...args: xdr.ScVal[]): Promise<T> {
  const sim = await server.simulateTransaction(await build(source, call(id, fn, ...args)));
  if (!rpc.Api.isSimulationSuccess(sim)) throw new Error(`Could not read ${fn}`);
  return scValToNative(sim.result!.retval) as T;
}
export const readEnrollment = (id: string, src: string, e: number) => read<Enrollment>(id, src, "enrollment", u32(e));
export const readQuote = (id: string, src: string, e: number) => read<Quote>(id, src, "quote", u32(e));

/** XLM balance of any address; `source` must be a funded account used only for the read. */
export async function balance(source: string, account: string): Promise<bigint> {
  const sim = await server.simulateTransaction(
    await build(source, call(TOKEN_ID, "balance", new Address(account).toScVal())),
  );
  if (!rpc.Api.isSimulationSuccess(sim)) throw new Error("Could not read balance");
  return scValToNative(sim.result!.retval) as bigint;
}

/** Waits until `seconds` after `start` on ledger time, with a margin. */
export async function waitUntil(start: bigint, seconds: number) {
  await sleep(Math.max(0, (Number(start) + seconds) * 1000 - Date.now()) + 7000);
}
