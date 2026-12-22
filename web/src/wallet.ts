// Test wallets kept in this browser, one per role, so a judge can play both sides.
import { Keypair } from "@stellar/stellar-sdk";
import * as chain from "./chain.ts";

export type Role = "institute" | "parent";
const KEY = (role: Role) => `feeback.wallet.${role}`;

function load(role: Role): Keypair | null {
  try {
    const secret = localStorage.getItem(KEY(role));
    return secret ? Keypair.fromSecret(secret) : null;
  } catch {
    return null;
  }
}

const cache: Partial<Record<Role, Keypair>> = {};

export function existing(role: Role): Keypair | null {
  return cache[role] ?? (cache[role] = load(role) ?? undefined) ?? null;
}

/** Returns this browser's wallet for the role, creating and funding it on first use. */
export async function wallet(role: Role): Promise<Keypair> {
  const kp = existing(role);
  if (kp && (await chain.accountExists(kp.publicKey()))) return kp;
  const fresh = kp ?? Keypair.random();
  await chain.fund(fresh.publicKey());
  try {
    localStorage.setItem(KEY(role), fresh.secret());
  } catch {
    // Private browsing: the wallet still works until the tab closes.
  }
  cache[role] = fresh;
  return fresh;
}

/** Courses this browser's institute wallet created on this contract, newest first. */
export function myCourses(contractId: string): number[] {
  try {
    return JSON.parse(localStorage.getItem(`feeback.courses.${contractId}`) ?? "[]");
  } catch {
    return [];
  }
}

export function rememberCourse(contractId: string, id: number) {
  const list = [id, ...myCourses(contractId).filter((c) => c !== id)];
  try {
    localStorage.setItem(`feeback.courses.${contractId}`, JSON.stringify(list));
  } catch {
    // Private browsing: the list lasts until the tab closes.
  }
}
