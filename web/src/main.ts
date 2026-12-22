import "./style.css";
import deployment from "./deployment.json";
import { XLM, explorerContract, explorerTx } from "./chain.ts";
import { MONTHLY_FEE, MONTHS, runScenario, type Snapshot } from "./scenario.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const run = $<HTMLButtonElement>("run");
const xlm = (v: bigint) => `${Number(v / XLM).toLocaleString("en-IN")} XLM`;

function render(s?: Snapshot) {
  const total = MONTHLY_FEE * BigInt(MONTHS);
  const panels: [string, string, string, boolean?][] = [
    ["Held by the contract", s ? xlm(s.held) : "–", "Nobody can take this early"],
    ["Paid to Kota Prep", s ? xlm(s.toInstitute) : "–", "Only for months taught"],
    ["Back with Sunita", s ? xlm(s.refunded) : "–", s?.left ? "Refunded the moment she left" : "If she leaves", s?.left],
  ];
  $("panels").innerHTML = `<p class="month">${s ? `Month ${s.month} of ${MONTHS}` : `Course fee ${xlm(total)}`}</p>` +
    panels.map(([k, v, note, hi]) =>
      `<article class="card ${hi ? "won" : ""}"><h2>${k}</h2><p class="big">${v}</p><p class="note">${note}</p></article>`,
    ).join("");
}

function step(text: string, hash?: string) {
  const li = document.createElement("li");
  li.textContent = text;
  if (hash) {
    const a = document.createElement("a");
    Object.assign(a, { href: explorerTx(hash), target: "_blank", rel: "noopener", textContent: "View transaction" });
    li.append(a);
  }
  $("log").prepend(li);
}

run.addEventListener("click", async () => {
  if (!deployment.wasmHash) return step("The contract is not on testnet yet.");
  run.disabled = true;
  run.textContent = "Running…";
  $("log").innerHTML = "";
  render();
  try {
    await runScenario(deployment.wasmHash, {
      step: (s) => step(s.text, s.hash),
      update: (s) => {
        render(s);
        $("contract").innerHTML = `Contract: <a href="${explorerContract(s.contractId)}" target="_blank" rel="noopener">${s.contractId}</a>`;
      },
    });
    step("Done. Every line with a link is a real transaction on Stellar testnet.");
  } catch (e) {
    step(`Stopped: ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    run.disabled = false;
    run.textContent = "Run it again";
  }
});

render();
