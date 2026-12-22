// Runs the demo story on testnet against an uploaded contract and records the proof.
// Usage: WASM_HASH=<hash from `stellar contract upload`> node --experimental-strip-types scripts/demo.ts
import { writeFileSync } from "node:fs";
import * as chain from "../src/chain.ts";
import { runScenario, type Step } from "../src/scenario.ts";

const wasmHash = process.env.WASM_HASH?.trim() ?? "";
if (!/^[0-9a-f]{64}$/.test(wasmHash)) throw new Error("Set WASM_HASH to the uploaded contract's hash");

const steps: Step[] = [];
const contractId = await runScenario(wasmHash, {
  step: (s) => { steps.push(s); console.log(s.text, s.hash ?? ""); },
  update: (s) => console.log(`  held ${s.held} institute ${s.toInstitute} refunded ${s.refunded}`),
});

writeFileSync("src/deployment.json", JSON.stringify({ wasmHash }, null, 2) + "\n");
const rows = steps.filter((s) => s.hash).map((s) => `| ${s.text} | [${s.hash!.slice(0, 8)}…](${chain.explorerTx(s.hash!)}) |`);
writeFileSync("../PROOF.md", [
  "# Testnet proof", "",
  `Contract: [${contractId}](${chain.explorerContract(contractId)})`, "",
  `Wasm hash: \`${wasmHash}\``, "",
  "| Step | Transaction |", "|---|---|", ...rows, "",
].join("\n"));
