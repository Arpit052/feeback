// A stand-in for src/chain.ts that keeps the chain in memory and mirrors the contract rules.
// Used only by the browser tests in this folder, so the screens can be tested without testnet.
// window.__advance(seconds) moves the clock forward.
import { Keypair } from "@stellar/stellar-sdk";
export const XLM = 10_000_000n;
export const TOKEN_ID = "CMOCKTOKEN";
export const explorerTx = (h: string) => `https://stellar.expert/explorer/testnet/tx/${h}`;
export const explorerContract = (id: string) => `https://stellar.expert/explorer/testnet/contract/${id}`;
export const explorerAccount = (id: string) => `https://stellar.expert/explorer/testnet/account/${id}`;
export interface Course { name: string; institute: string; token: string; monthly_fee: bigint; months: number; trial_months: number; notice_months: number; period: bigint; closed_at: bigint | null }
export type Signer = Keypair;
export type ExternalSigner = { publicKey(): string; signXdr(x: string): Promise<string> };
export interface Enrollment { course: number; parent: string; start: bigint; paid_months: number; final_months: number | null; refunded: bigint }
export interface Quote { months_used: number; to_institute: bigint; refund: bigint }
export class ChainError extends Error { constructor(m: string, readonly code?: number) { super(m); } }
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const W = window as any;
const st = W.__mock ??= { courses: [] as Course[], ens: [] as Enrollment[], byCourse: {} as Record<number, number[]>, bal: {} as Record<string, bigint>, shift: 0 };
const realNow = Date.now.bind(Date);
Date.now = () => realNow() + st.shift * 1000;
const now = () => BigInt(Math.floor(Date.now() / 1000));
W.__advance = (s: number) => { st.shift += s; };
const tx = async () => { await sleep(500); return { hash: Math.random().toString(16).slice(2).padEnd(64, "a") }; };
const err = (code: number, m: string) => new ChainError(m, code);
export async function fund(pk: string) { st.bal[pk] = (st.bal[pk] ?? 0n) + 10_000n * XLM; }
export async function newFundedAccount() { const k = Keypair.random(); await fund(k.publicKey()); return k; }
export async function accountExists(pk: string) { return pk in st.bal; }
export async function balance(_s: string, a: string) { return st.bal[a] ?? 0n; }
const move = (from: string, to: string, v: bigint) => { if ((st.bal[from] ?? 0n) < v) throw new ChainError("This wallet does not have enough test XLM."); st.bal[from] -= v; st.bal[to] = (st.bal[to] ?? 0n) + v; };
const C = "CONTRACT";
const completed = (c: Course, e: Enrollment) => { const t = c.closed_at ?? now(); return Math.min(c.months, Number((t - e.start) / c.period)); };
const begun = (c: Course, e: Enrollment) => c.closed_at !== null ? Math.max(completed(c, e), e.paid_months) : Math.min(c.months, completed(c, e) + 1);
export async function createCourse(_i: string, kp: Keypair, name: string, fee: bigint, months: number, trial_months: number, notice_months: number, period: bigint) {
  const r = await tx(); st.courses.push({ name, institute: kp.publicKey(), token: TOKEN_ID, monthly_fee: fee, months, trial_months, notice_months, period, closed_at: null }); return { ...r, courseId: st.courses.length - 1 }; }
export async function enroll(_i: string, kp: Keypair, course: number) {
  const c = st.courses[course]; if (!c) throw err(2, "This course does not exist on FeeBack. Check the link you were sent."); if (c.closed_at !== null) throw err(4, "closed");
  const r = await tx(); move(kp.publicKey(), C, c.monthly_fee * BigInt(c.months));
  const e: Enrollment = { course, parent: kp.publicKey(), start: now(), paid_months: 0, final_months: null, refunded: 0n }; pay(c, e, 1);
  st.ens.push(e); (st.byCourse[course] ??= []).push(st.ens.length - 1); return { ...r, enrollmentId: st.ens.length - 1 }; }
function pay(c: Course, e: Enrollment, m: number) { if (m <= e.paid_months) return 0n; const v = c.monthly_fee * BigInt(m - e.paid_months); move(C, c.institute, v); e.paid_months = m; return v; }
export async function release(_i: string, _k: Keypair, id: number) { const e = st.ens[id], c = st.courses[e.course]; const r = await tx(); if (pay(c, e, e.final_months ?? begun(c, e)) === 0n) throw err(6, "Nothing is due yet."); return { ...r, value: undefined }; }
export async function leave(_i: string, _k: Keypair, id: number) { const e = st.ens[id], c = st.courses[e.course]; if (e.final_months !== null) throw err(5, "already left"); const r = await tx();
  const done = completed(c, e); const used = Math.max(e.paid_months, c.closed_at !== null ? done : Math.min(c.months, done + 1 + (done < c.trial_months ? 0 : c.notice_months))); pay(c, e, used); const refund = c.monthly_fee * BigInt(c.months - used); if (refund) move(C, e.parent, refund); e.final_months = used; e.refunded = refund; return { ...r, value: undefined }; }
export async function closeCourse(_i: string, _k: Keypair, id: number) { const r = await tx(); st.courses[id].closed_at = now(); return { ...r, value: undefined }; }
const clone = <T>(x: T): T => ({ ...(x as object) }) as T;
export async function readCourse(_i: string, _s: string, id: number) { const c = st.courses[id]; if (!c) throw err(2, "This course does not exist on FeeBack. Check the link you were sent."); return clone(c); }
export async function readEnrollment(_i: string, _s: string, id: number) { return clone(st.ens[id]); }
export async function readCourseEnrollments(_i: string, _s: string, id: number) { return [...(st.byCourse[id] ?? [])]; }
export async function readQuote() { return { months_used: 0, to_institute: 0n, refund: 0n }; }
export async function waitUntil() {}
