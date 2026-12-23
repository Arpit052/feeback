// Shared pieces of the passbook look: the top bar, status lines and busy buttons.
import { explorerTx, explorerAccount } from "./chain.ts";
import { logo } from "./logo.ts";
import { esc, short } from "./util.ts";

export function topbar(active: "home" | "institute" | "parent", wallet?: { label: string; address?: string; balance?: string; switchTo?: string }) {
  const link = (href: string, text: string, on: boolean) =>
    `<a href="${href}" ${on ? 'aria-current="page"' : ""}>${text}</a>`;
  const chip = wallet
    ? `<span class="chip">
        <span>${esc(wallet.label)}</span>
        ${wallet.address ? `<a href="${explorerAccount(wallet.address)}" target="_blank" rel="noopener">${short(wallet.address)}</a>` : ""}
        ${wallet.balance ? `<b>${esc(wallet.balance)}</b>` : ""}
        ${wallet.switchTo ? `<button type="button" class="chip-switch" data-switch>${esc(wallet.switchTo)}</button>` : ""}
      </span>`
    : "";
  return `<header class="bar">
    <a class="mark" href="#/">${logo()}FeeBack</a>
    <nav>${link("#/institute", "For institutes", active === "institute")}${link("#/parent", "For parents", active === "parent")}</nav>
    ${chip}
  </header>`;
}

export const txLink = (hash: string) =>
  `<a href="${explorerTx(hash)}" target="_blank" rel="noopener">View on Stellar Explorer</a>`;

/** A line under an action that says what is happening and how it ended. */
export function status(el: HTMLElement | null, kind: "busy" | "ok" | "error", html: string) {
  if (!el) return;
  el.className = `status ${kind}`;
  el.innerHTML = kind === "busy" ? `<span class="spin" aria-hidden="true"></span>${html}` : html;
}

/** Runs a chain action with the button disabled and the outcome written to `out`. */
export async function act<T>(
  button: HTMLButtonElement, out: HTMLElement | null, busyText: string,
  run: () => Promise<T>, done: (r: T) => string,
): Promise<T | undefined> {
  const label = button.textContent;
  button.disabled = true;
  button.textContent = busyText;
  status(out, "busy", "Waiting for Stellar testnet, about 5 seconds…");
  try {
    const r = await run();
    status(out, "ok", done(r));
    return r;
  } catch (e) {
    status(out, "error", esc(e instanceof Error ? e.message : String(e)));
    return undefined;
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
}

export const footer = () => `<footer class="foot">
  <p>FeeBack runs on Stellar testnet with test money. Wallets are test wallets kept in this browser, or your own Freighter account on testnet. Nothing on this site is real money or legal advice.</p>
  <p><a href="https://github.com/Arpit052/feeback" target="_blank" rel="noopener">Source code and tests</a></p>
</footer>`;
