// Runs the demo story on testnet against the shared contract and records the proof.
// Usage: node --experimental-strip-types scripts/demo.ts   (reads src/deployment.json)
import { readFileSync, writeFileSync } from "node:fs";
import * as chain from "../src/chain.ts";
import { runScenario, type Step } from "../src/scenario.ts";

const { contractId, wasmHash } = JSON.parse(readFileSync("src/deployment.json", "utf8"));
if (!contractId) throw new Error("src/deployment.json has no contractId");

const steps: Step[] = [];
await runScenario(contractId, (s) => { steps.push(s); console.log(s.text, s.hash ?? ""); });

const rows = steps.map((s) => `| ${s.text} | [${s.hash!.slice(0, 8)}…](${chain.explorerTx(s.hash!)}) |`);
writeFileSync("../PROOF.md", [
  "# Testnet proof", "",
  `Contract: [${contractId}](${chain.explorerContract(contractId)})`, "",
  `Wasm hash: \`${wasmHash}\``, "",
  "| Step | Transaction |", "|---|---|", ...rows, "",
].join("\n"));
