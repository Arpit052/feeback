# FeeBack

**Coaching fees that come back when a student leaves.** A Soroban contract on Stellar holds the fee, pays the institute one month at a time, and returns every month not taught in the same transaction the student leaves.

[![tests and testnet](https://github.com/Arpit052/feeback/actions/workflows/testnet.yml/badge.svg)](https://github.com/Arpit052/feeback/actions/workflows/testnet.yml)
[![daily testnet check](https://github.com/Arpit052/feeback/actions/workflows/keep-alive.yml/badge.svg)](https://github.com/Arpit052/feeback/actions/workflows/keep-alive.yml)

- **Live app:** https://feeback-4cyu.onrender.com
- **Contract on testnet:** [`CARRRFMSYSTJZYAFFFPYTVAKI4OJBQWJJ2PVG6SQDJGGMEZJU34ZBRTR`](https://stellar.expert/explorer/testnet/contract/CARRRFMSYSTJZYAFFFPYTVAKI4OJBQWJJ2PVG6SQDJGGMEZJU34ZBRTR)
- **Transaction proof:** [PROOF.md](PROOF.md), rewritten by CI on every push

## The problem

In India, families pay for a year or more of coaching upfront, for entrance exams, UPSC and SSC, bank exams, CA or school tuition. Many take loans or spend savings to do it. Once the fee is paid, a student in the wrong batch, stream or teacher usually stays anyway, because leaving means losing the money.

The rule to protect them already exists. The Ministry of Education's [2024 guidelines for coaching centres](https://education.gov.in/sites/upload_files/mhrd/files/document-reports/Guideliens_Coaching_Centres_en.pdf) say a student who leaves midway must get a pro-rata refund within 10 days. In practice families still have to fight for it:

- Coaching complaints to the National Consumer Helpline went from 5,351 in 2022–23 to 16,276 in 2023–24 ([Careers360, citing the Department of Consumer Affairs](https://news.careers360.com/over-656-upsc-ias-iit-jee-neet-ca-mba-cat-entrance-exams-aspirants-refunded-rs-1-crore-coaching-institutes-consumers-affairs)). By February 2025, government intervention had recovered ₹1.56 crore for more than 600 students ([PIB, Oct 2025](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/oct/doc20251016668201.pdf)).
- In January 2025 several FIITJEE centres shut while families had paid ₹1 to 5 lakh in advance ([Careers360](https://news.careers360.com/fiitjee-closed-paid-iit-jee-main-advanced-coaching-fees-life-insurance-loan-savings-parents-action-entrance-exam-course-teachers)). Refunds were promised for June 2026 ([ThePrint](https://theprint.in/india/fiitjee-refund-fee-closure/2862329/)).
- The Delhi State Consumer Commission has held that advance fees may only be used for the period being taught ([india.com](https://www.india.com/education-3/many-fiitjee-coaching-centres-shut-across-delhi-up-bihar-mp-as-teachers-students-and-parents-7564516/)).

The money sits with the institute, so the refund depends on the institute. FeeBack changes who holds it.

## What FeeBack does

1. **The institute lists a course:** a monthly fee and a number of months.
2. **The parent pays the whole fee into the contract,** not to the institute. Nobody can move it by hand, not the institute and not FeeBack.
3. **The institute collects each month's fee once that month is taught.** Never in advance. Anyone can trigger the payout, so it never depends on one party being online.
4. **If the student leaves,** the current month counts as taught and every later month goes back to the parent in the same transaction.
5. **If the institute closes the course,** it keeps only the months it finished, and any family can be refunded without the institute's signature.

Example: ₹8,000 a month for 12 months, student leaves in July. The institute has ₹32,000 for April to July, and ₹64,000 goes back to the family at once.

## Try it in two minutes

1. Open the [live app](https://feeback-4cyu.onrender.com) and go to **For institutes**. List a course with 1-minute months.
2. Press **Open as a parent** and pay the course fee.
3. Watch the months pass, press **Collect fees due** as the institute, then **Leave the course** as the parent.

Each browser gets two test wallets, one per role, funded with free testnet XLM, so one person can play both sides. To use your own account instead, press **Use Freighter** in the top bar (Freighter set to Testnet). Every step links to Stellar Explorer.

## Who uses it and why

| | Why they would use it |
|---|---|
| **Parents** | Paying upfront stops being a gamble. Leaving is a decision about the student, and the refund needs nobody's approval. |
| **Institutes** | Parents say yes to a full-year fee more easily. Each month's fee is collectable the moment the month ends. The refund rule is followed without paperwork. |

**Business model (proposal):** a small fee per enrolment, paid by the institute.

**Path to real money:** the parent pays by UPI, a licensed on-ramp turns rupees into a stablecoin such as USDC on Stellar, the contract runs exactly as on testnet, and refunds go back to the parent's bank through an off-ramp. The contract already takes any Stellar token, so moving from test XLM to USDC is a configuration change, not a rewrite. A launch still needs licensed on- and off-ramp partners in India (Stellar anchors already handle this in other countries) and a legal review under Indian payment and crypto rules. Until then, the realistic first market is institutes and families that already hold stablecoins, or a regulated escrow partner running the same rules.

**Why Stellar:** fees are a fraction of a cent, so monthly payouts of small amounts make sense; ledgers close in about 5 seconds, so a refund lands while the parent is still on the page; and USDC and local on- and off-ramps already exist on the network.

**Beyond coaching:** the same contract works for any service paid in advance and delivered month by month, such as hostels, gyms or school fees. We start with coaching because the problem, the rule and the evidence are clearest there.

## How it works

```mermaid
sequenceDiagram
    participant P as Parent
    participant C as FeeBack contract
    participant I as Institute
    I->>C: create_course(fee, months, month length)
    P->>C: enroll(course), pays fee × months
    Note over C: holds the whole fee
    loop after each month
        I->>C: release(enrollment)
        C->>I: fees for months taught
    end
    P->>C: leave(enrollment)
    C->>I: the current month
    C->>P: every month not taught
```

### Contract interface

| Function | Who signs | What it does |
|---|---|---|
| `create_course(institute, name, token, monthly_fee, months, period)` | institute | Lists a course. Name 1–60 characters, 1–60 months, rejects fees that would overflow. |
| `enroll(parent, course)` | parent | Moves `monthly_fee × months` into the contract. |
| `release(enrollment)` | anyone | Pays the institute for months finished and not yet paid. |
| `leave(enrollment)` | parent, or anyone once the course is closed | Pays the current month, refunds the rest, ends the enrollment. |
| `close_course(course)` | institute | Stops new enrollments and freezes the months owed. |
| `quote`, `course`, `enrollment`, `course_enrollments` | nobody | Reads. |

Events: `Enrolled`, `Released`, `Refunded`, `Closed`. Errors are typed (`BadCourse`, `NoCourse`, `NoEnrollment`, `CourseClosed`, `AlreadyLeft`, `NothingDue`) and the app shows each one as a plain sentence.

## Tests and checks

- **15 contract tests** ([test.rs](contracts/feeback/src/test.rs)). They cover leaving in every month 0–13, with and without collecting first, and check that institute + refund always equals what the parent paid. They also cover signatures for each call, a parent trying to close a course, refunds after closing without signatures, payouts stopping at the close date, two courses staying separate, a parent without enough money, overflow, and events.
- **7 web tests** ([util.test.ts](web/test/util.test.ts)). They check that the numbers shown on screen follow the same rules as the contract, and that errors and amounts are formatted correctly.
- **On every push** ([testnet.yml](.github/workflows/testnet.yml)): `cargo fmt`, `clippy -D warnings`, contract tests and web tests run. The contract is redeployed only if its code changed. Then the full story runs on testnet with fresh accounts, [PROOF.md](PROOF.md) is updated, and the site build is checked.
- **Every day** ([keep-alive.yml](.github/workflows/keep-alive.yml)): the contract's storage lifetime on testnet is extended, and the full story runs again, so the live app keeps working after submission.

## Run it yourself

```bash
cargo test                                   # contract tests
stellar contract build                       # needs a recent stellar-cli
stellar keys generate me --network testnet --fund
stellar contract upload --wasm target/wasm32v1-none/release/feeback.wasm --source me --network testnet
stellar contract deploy --wasm-hash <hash> --source me --network testnet
# put the hash and contract ID in web/src/deployment.json, then:
cd web && npm ci
npm test                                     # web tests
npm run dev                                  # the app
npm run demo                                 # the full story on testnet, writes PROOF.md
```

## Layout

- `contracts/feeback/src/lib.rs`: the contract
- `contracts/feeback/src/test.rs`: contract tests
- `web/src/chain.ts`: every call to Stellar, shared by the app and the demo script
- `web/src/views/`: home, institute and parent screens
- `web/src/freighter.ts`, `web/src/wallet.ts`: Freighter and the browser test wallets
- `web/scripts/demo.ts`: the scripted testnet story behind PROOF.md

## What FeeBack guarantees, and what it does not

- **It guarantees** that a family never pays for a month that has not started, and can leave at any time without anyone's permission.
- **It does not judge teaching quality.** A month counts once it begins. If the teaching is bad, the remedy is to leave, which costs only the current month. Judging quality would need an arbiter, and that arbiter could be pressured or bribed; leaving needs nobody.
- **It does not need to detect a shutdown.** If a centre shuts without calling `close_course`, each parent presses Leave and gets every untaught month back. What a family can lose is the current month plus any months that start before they notice. A later version could let a parent pause payouts while they decide, or let a group of families mark a course as stopped.

## Limits

- Testnet only, with test XLM. Not audited and not legal advice.
- Course data uses the network's default storage lifetime. The daily job extends the contract itself; a real deployment would also extend long courses.

## License

MIT
