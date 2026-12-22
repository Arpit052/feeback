// Uploads the contract to testnet, runs the demo story and records the proof.
// Usage: node --experimental-strip-types scripts/demo.ts <path-to-wasm>
import { readFileSync, writeFileSync } from "node:fs";
import * as chain from "../src/chain.ts";
import { runScenario, type Step } from "../src/scenario.ts";

const wasm = readFileSync(process.argv[2]);
const deployer = await chain.newFundedAccount();
const wasmHash = await chain.uploadWasm(deployer, wasm);
console.log("wasm hash", wasmHash);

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
