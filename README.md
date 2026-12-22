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

## Run it

```bash
cargo test                                   # contract tests
rustup target add wasm32v1-none
stellar contract build                       
cd web && npm ci
stellar contract upload --wasm ../target/wasm32v1-none/release/feeback.wasm --source <key> --network testnet
WASM_HASH=<printed hash> node --experimental-strip-types scripts/demo.ts
npm run dev                                  # web demo
```

Transaction hashes from the latest testnet run are written to `PROOF.md`.

## Layout

- `contracts/feeback` the Soroban contract and its tests
- `web` the no-wallet live demo and the testnet script
