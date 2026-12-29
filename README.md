# FeeBack

![FeeBack: coaching fees that come back](docs/cover.jpg)

**Coaching fees that come back when a student leaves.** A Soroban contract on Stellar holds the year's fee and pays the institute on the first day of each month. When a student leaves, the months that have not begun go back to the family in the same transaction, after a notice period the institute set upfront.

[![tests and testnet](https://github.com/Arpit052/feeback/actions/workflows/testnet.yml/badge.svg)](https://github.com/Arpit052/feeback/actions/workflows/testnet.yml)
[![daily testnet check](https://github.com/Arpit052/feeback/actions/workflows/keep-alive.yml/badge.svg)](https://github.com/Arpit052/feeback/actions/workflows/keep-alive.yml)

- **Live app:** https://feeback-4cyu.onrender.com
- **Demo video (2:42):** https://youtu.be/v7UuRRUnask
- **Contract on testnet:** [`CBY6BCJA6GJVW2L7KVZDJN53X3EIMAE35OHDIQZBVZ2INGRHNBUBBEOI`](https://stellar.expert/explorer/testnet/contract/CBY6BCJA6GJVW2L7KVZDJN53X3EIMAE35OHDIQZBVZ2INGRHNBUBBEOI)
- **Transaction proof:** [PROOF.md](PROOF.md), rewritten by CI on every push

## The problem

In India, families pay for a year or more of coaching upfront, for entrance exams, UPSC and SSC, bank exams, CA or school tuition. Many take loans or spend savings to do it. Once the fee is paid, a student in the wrong batch, stream or teacher usually stays anyway, because leaving means losing the money.

The rule to protect them already exists. The Ministry of Education's [2024 guidelines for coaching centres](https://education.gov.in/sites/upload_files/mhrd/files/document-reports/Guideliens_Coaching_Centres_en.pdf) say a student who leaves midway must get a pro-rata refund within 10 days. In practice families still have to fight for it:

- Coaching complaints to the National Consumer Helpline went from 5,351 in 2022–23 to 16,276 in 2023–24 ([Careers360, citing the Department of Consumer Affairs](https://news.careers360.com/over-656-upsc-ias-iit-jee-neet-ca-mba-cat-entrance-exams-aspirants-refunded-rs-1-crore-coaching-institutes-consumers-affairs)). By February 2025, government intervention had recovered ₹1.56 crore for more than 600 students ([PIB, Oct 2025](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/oct/doc20251016668201.pdf)).
- In January 2025 several FIITJEE centres shut while families had paid ₹1 to 5 lakh in advance ([Careers360](https://news.careers360.com/fiitjee-closed-paid-iit-jee-main-advanced-coaching-fees-life-insurance-loan-savings-parents-action-entrance-exam-course-teachers)). Refunds were promised for June 2026 ([ThePrint](https://theprint.in/india/fiitjee-refund-fee-closure/2862329/)).
- The Delhi State Consumer Commission has held that advance fees may only be used for the period being taught ([india.com](https://www.india.com/education-3/many-fiitjee-coaching-centres-shut-across-delhi-up-bihar-mp-as-teachers-students-and-parents-7564516/)).

The money sits with the institute, so the refund depends on the institute. FeeBack changes who holds it.

## What FeeBack does

1. **The institute lists a course:** a monthly fee, a number of months, a trial (up to 3 months) and a notice period (up to 3 months). Parents see all of it before paying.
2. **The parent pays the whole fee into the contract,** not to the institute. Nobody can move it by hand, not the institute and not FeeBack.
3. **The institute is paid each month's fee on that month's first day.** Month 1 is paid the moment the parent enrolls. Later months can be collected from their first day, never earlier. Anyone can trigger the payout, so it never depends on one party being online.
4. **If the student leaves during the trial,** only the current month counts. **After the trial,** the institute also keeps the notice months. Every later month goes back to the parent in the same transaction, and nobody's permission is needed.
5. **If the institute closes the course,** no new month begins. It keeps the months already paid, and any family can be refunded without the institute's signature.

Example: ₹8,000 a month for 12 months, a 2-month trial and 1 month of notice. The student leaves in July. The institute keeps ₹40,000 (April to July, plus August as notice) and ₹56,000 goes back to the family at once.

### Why a trial and a notice period

A refund-anytime rule protects parents but leaves the institute exposed: it hires teachers for the year, and a new centre opening mid-year could empty its batch overnight. A no-refund rule is what families suffer from today. FeeBack sits between them:

| When the student leaves | Institute keeps | Family gets back |
|---|---|---|
| During the trial | the current month | every later month |
| After the trial | the current month + notice (≤ 3 months) | every later month |
| The institute closes the course | months finished, plus a month in progress it was already paid | every month that had not begun |

The trial gives the family time to judge the coaching without risk. The notice gives the institute time to plan, and it makes families think before leaving on a whim. With 3 months of notice, a student who leaves in month 9 or later still pays for the full year. Paying each month on its first day keeps the institute's cash coming in the way it is used to, and a month that has begun is always the institute's, even if the student leaves halfway through it. Both are capped in the contract and both are time-based, so nothing needs an arbiter. With no notice period, FeeBack matches the 2024 guidelines' pro-rata rule exactly.

## Screens

| Institute: list a course | Parent: the fee passbook |
|---|---|
| ![Institute form with fee, months, trial and notice](docs/institute.jpg) | ![Parent passbook in month 4, showing what leaving would return](docs/parent.jpg) |

## Try it in two minutes

1. Open the [live app](https://feeback-4cyu.onrender.com) and go to **For institutes**. List a course with 1-minute months.
2. Press **Open as a parent** and pay the course fee.
3. Watch the months pass, press **Collect fees due** as the institute, then **Leave the course** as the parent.

Each browser gets two test wallets, one per role, funded with free testnet XLM, so one person can play both sides. To use your own account instead, press **Use Freighter** in the top bar (Freighter set to Testnet). Every step links to Stellar Explorer.

## Who uses it and why

| | Why they would use it |
|---|---|
| **Parents** | Paying upfront stops being a gamble. Leaving is a decision about the student, and the refund needs nobody's approval. |
| **Institutes** | Parents say yes to a full-year fee more easily. Each month's fee arrives on its first day, and the money for the rest of the year is already locked in. A notice period of their choice protects them from sudden mid-year exits. |

**Business model (proposal):** a small fee per enrolment, paid by the institute.

**Path to real money:** the parent pays by UPI, a licensed on-ramp turns rupees into a stablecoin such as USDC on Stellar, the contract runs exactly as on testnet, and refunds go back to the parent's bank through an off-ramp. The contract already takes any Stellar token, so moving from test XLM to USDC is a configuration change, not a rewrite. A launch still needs licensed on- and off-ramp partners in India (Stellar anchors already handle this in other countries) and a legal review under Indian payment and crypto rules. Until then, the realistic first market is institutes and families that already hold stablecoins, or a regulated escrow partner running the same rules.

**Why Stellar:** network fees are low enough for a small payout every month, ledgers close in about 5 seconds so a refund lands while the parent is still on the page, and USDC and local on- and off-ramps already exist on the network.

**Beyond coaching:** the same contract works for any service paid in advance and delivered month by month, such as hostels, gyms or school fees. We start with coaching because the problem, the rule and the evidence are clearest there.

## How it works

```mermaid
sequenceDiagram
    participant P as Parent
    participant C as FeeBack contract
    participant I as Institute
    I->>C: create_course(fee, months, trial, notice)
    P->>C: enroll(course), pays fee × months
    C->>I: month 1, at once
    Note over C: holds the rest
    loop on the first day of each month
        I->>C: release(enrollment)
        C->>I: that month's fee
    end
    P->>C: leave(enrollment)
    C->>I: the current month and notice, if not yet paid
    C->>P: every later month
```

### Contract interface

| Function | Who signs | What it does |
|---|---|---|
| `create_course(institute, name, token, monthly_fee, months, trial_months, notice_months, period)` | institute | Lists a course. Name 1–60 characters, 1–60 months, trial ≤ 3, notice ≤ 3, rejects fees that would overflow. |
| `enroll(parent, course)` | parent | Moves `monthly_fee × months` into the contract and pays month 1 to the institute. |
| `release(enrollment)` | anyone | Pays the institute for every month that has begun and is not yet paid. |
| `leave(enrollment)` | parent, or anyone once the course is closed | Pays the current month (plus notice after the trial), refunds the rest, ends the enrollment. A month already paid is never refunded. |
| `close_course(course)` | institute | Stops new enrollments and freezes the months owed. |
| `quote`, `course`, `enrollment`, `course_enrollments` | nobody | Reads. |

Events: `Enrolled`, `Released`, `Refunded`, `Closed`. Errors are typed (`BadCourse`, `NoCourse`, `NoEnrollment`, `CourseClosed`, `AlreadyLeft`, `NothingDue`) and the app shows each one as a plain sentence.

## Tests and checks

- **21 contract tests** ([test.rs](contracts/feeback/src/test.rs)), including:
  - a **randomised test** that builds 250 random courses (fee, length, trial, notice, month length) with up to four families each, runs 20 random collect, leave and close actions on each, and checks every result against the rules worked out independently. After every step the contract's balance must equal what it still holds for families, and the institute's must equal what it was paid. At the end everyone leaves and the contract must be empty. Breaking any rule in the contract makes it fail.
  - leaving in every month 0–13, with and without a trial and notice; month 1 paid at enrolment and each later month on its first day; closing mid-month; signatures for each call; a parent trying to close a course; refunds after closing without signatures; two courses staying separate; a parent without enough money; overflow; events; and storage being kept alive.
- **11 app tests** ([util.test.ts](web/test/util.test.ts)). They run the same month-by-month cases as the contract tests against the numbers shown on screen, and check that terms, errors and amounts read correctly.
- **12 browser tests** ([app.spec.ts](web/e2e/app.spec.ts)) in Chrome with an in-memory chain: listing, paying, leaving in the trial and after it, changing your mind, collecting, closing and refunding, a closed course refusing students, an unknown token refusing payment, a wrong link, Freighter missing, and phone layout.
- **On every push** ([testnet.yml](.github/workflows/testnet.yml)): `cargo fmt`, `clippy -D warnings`, contract tests, app tests and browser tests run. The contract is redeployed only if its code changed. Then the full story runs on testnet with fresh accounts, [PROOF.md](PROOF.md) is updated, and the site build is checked.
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
npm test                                     # app tests
npx playwright test                          # browser tests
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

- **It guarantees** that a family never pays for more than the current month and the notice they agreed to before paying, and can leave at any time without anyone's permission.
- **It does not judge teaching quality.** A month counts once it begins. If the teaching is bad, the remedy is to leave, which costs at most the current month and the notice. Judging quality would need an arbiter, and that arbiter could be pressured or bribed; leaving needs nobody.
- **It does not need to detect a shutdown.** If a centre shuts without calling `close_course`, each parent presses Leave and gets every untaught month back. What a family can lose is the current month, the notice, and any months that start before they notice. A later version could let a parent pause payouts while they decide, or let a group of families mark a course as stopped.

## Limits

- Testnet only, with test XLM. Not audited and not legal advice.
- Stellar keeps contract data for a limited time. Every call that touches a course or enrollment keeps it for at least 30 more days, and if a course goes untouched long enough to be archived, the app restores it before the next call.

## License

MIT
