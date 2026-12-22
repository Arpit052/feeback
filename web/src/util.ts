// Small helpers shared by the screens: formatting, escaping and the fee arithmetic.
import { XLM, type Course, type Enrollment } from "./chain.ts";

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Stroops to "1,200 XLM", with up to two decimals. */
export function xlm(stroops: bigint): string {
  const neg = stroops < 0n;
  const v = neg ? -stroops : stroops;
  const whole = v / XLM;
  const cents = (v % XLM) / 100_000n;
  const w = Number(whole).toLocaleString("en-IN");
  const d = cents === 0n ? "" : `.${cents.toString().padStart(2, "0").replace(/0$/, "")}`;
  return `${neg ? "-" : ""}${w}${d} XLM`;
}

export const short = (addr: string) => `${addr.slice(0, 4)}…${addr.slice(-4)}`;

export function when(unixSeconds: number): string {
  const d = new Date(unixSeconds * 1000);
  const day = d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
  const time = d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
  return `${day} ${time}`;
}

export function monthLength(period: bigint): string {
  const s = Number(period);
  if (s >= 86_400 * 28) return `${Math.round(s / 86_400)} days`;
  if (s >= 3_600) return `${Math.round(s / 3_600)} hours`;
  if (s >= 60) return `${Math.round(s / 60)} minute${s >= 120 ? "s" : ""}`;
  return `${s} seconds`;
}

export interface Standing {
  /** Months fully taught so far, up to the close date if the course is closed. */
  completed: number;
  /** The month in progress, 1-based, or 0 once the student has left or the course has ended. */
  current: number;
  /** What leaving now would cost and return. */
  usedIfLeave: number;
  refundIfLeave: bigint;
  left: boolean;
  closed: boolean;
  /** Money for this student still inside the contract. */
  held: bigint;
  total: bigint;
  /** Unix time the next month starts, for the countdown. */
  nextAt: number;
}

/** Mirrors the contract's rules so the screen can show them between reads. */
export function standing(c: Course, e: Enrollment, nowSeconds = Date.now() / 1000): Standing {
  const start = Number(e.start);
  const period = Number(c.period);
  const closed = c.closed_at !== null && c.closed_at !== undefined;
  const until = closed ? Number(c.closed_at) : nowSeconds;
  const completed = Math.max(0, Math.min(c.months, Math.floor((until - start) / period)));
  const left = e.final_months !== null && e.final_months !== undefined;
  const usedIfLeave = closed ? completed : Math.min(c.months, completed + 1);
  const total = c.monthly_fee * BigInt(c.months);
  const held = total - c.monthly_fee * BigInt(e.paid_months) - e.refunded;
  const finished = completed >= c.months;
  return {
    completed,
    current: left || closed || finished ? 0 : completed + 1,
    usedIfLeave,
    refundIfLeave: left ? 0n : c.monthly_fee * BigInt(c.months - usedIfLeave),
    left,
    closed,
    held,
    total,
    nextAt: start + (completed + 1) * period,
  };
}

export function countdown(toSeconds: number): string {
  const s = Math.max(0, Math.round(toSeconds - Date.now() / 1000));
  if (s >= 86_400) return `${Math.floor(s / 86_400)} days`;
  if (s >= 3_600) return `${Math.floor(s / 3_600)} h ${Math.floor((s % 3_600) / 60)} min`;
  if (s >= 60) return `${Math.floor(s / 60)} min ${s % 60} s`;
  return `${s} s`;
}
