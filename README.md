# FeeBack

**If your child leaves coaching, the fees come back.**

In India, parents often pay a full year of coaching fees, commonly ₹1–2 lakh, upfront. When a student has to stop midway, many institutes refuse to refund anything. The Ministry of Education's 2024 guidelines for coaching centres say the unused months must be refunded pro-rata within 10 days, but families still end up chasing refunds through consumer helplines and courts.

FeeBack is a Soroban contract on Stellar that makes the refund automatic.

## How it works

1. The institute lists a course: monthly fee and number of months.
2. The parent pays the full fee into the contract, not to the institute.
3. The institute is paid one month at a time, only for months already taught. Anyone can trigger this payout.
4. If the student leaves, the institute keeps the months used, including the current month, and the rest goes back to the parent in the same transaction.
5. If the institute closes the course, it keeps only the months it finished, and any family can be refunded the rest without the institute's signature.

## What it does not do

- Parents in India pay in rupees, not crypto. A real version needs an on-ramp so a parent can pay by UPI with a stablecoin underneath. This demo uses test XLM.
- It does not judge teaching quality. A family that is unhappy with the classes still has to leave to get the unused months back.
- Storage lives for the network's default time. A real deployment would extend it, for example with `stellar contract extend`, for courses longer than that.
- Testnet only. It is not legal advice and has not been audited.

## Try it

Live app: https://feeback-4cyu.onrender.com

1. Open **For institutes** and list a course with 1-minute months.
2. Press **Open as a parent**, then pay the course fee into FeeBack.
3. Watch the passbook fill month by month, collect the fees due as the institute, and press **Leave the course** as the parent.

Each browser gets two test wallets, one per role, funded with free testnet XLM. Every step is a real transaction on Stellar testnet with a link to Stellar Explorer.

## Run it yourself

```bash
cargo test                                   # contract tests
stellar contract build                       # needs stellar-cli v30+
stellar keys generate me --network testnet --fund
stellar contract upload --wasm target/wasm32v1-none/release/feeback.wasm --source me --network testnet
stellar contract deploy --wasm-hash <hash> --source me --network testnet
# put the hash and contract ID in web/src/deployment.json, then:
cd web && npm ci && npm run dev
```

Every push to `main` runs the tests, deploys the contract when its code changed, runs a scripted demo on testnet and writes the transaction hashes to `PROOF.md`.

## Layout

- `contracts/feeback` the Soroban contract and its tests
- `web` the app: institute and parent screens, and the testnet demo script
