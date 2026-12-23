// Test wallets kept in this browser, one per role, so a judge can play both sides.
import { Keypair } from "@stellar/stellar-sdk";
import * as chain from "./chain.ts";
import type { Signer } from "./chain.ts";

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

export type Kind = "test" | "freighter";
const KIND = (role: Role) => `feeback.kind.${role}`;

/** Which wallet this browser uses for the role: the built-in test wallet unless Freighter was chosen. */
export function kind(role: Role): Kind {
  try {
    return localStorage.getItem(KIND(role)) === "freighter" ? "freighter" : "test";
  } catch {
    return "test";
  }
}

export function setKind(role: Role, k: Kind) {
  try {
    localStorage.setItem(KIND(role), k);
  } catch {
    // Private browsing: the choice lasts until the tab closes.
  }
}

/** Returns the wallet for the role: Freighter if chosen, otherwise this browser's test wallet. */
export async function wallet(role: Role): Promise<Signer> {
  if (kind(role) === "freighter") {
    const { connectFreighter } = await import("./freighter.ts");
    return connectFreighter();
  }
  return testWallet(role);
}

async function testWallet(role: Role): Promise<Keypair> {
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
