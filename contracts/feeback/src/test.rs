extern crate std;
use super::*;
use soroban_sdk::testutils::storage::{Instance as _, Persistent as _};
use soroban_sdk::testutils::{Address as _, Ledger as _};
use soroban_sdk::token::StellarAssetClient;
use std::format;

const FEE: i128 = 100;
const MONTH: u64 = 30;
const START: i128 = 10_000;

struct T<'a> {
    env: Env,
    c: FeeBackClient<'a>,
    token: token::Client<'a>,
    institute: Address,
    parent: Address,
    course: u32,
}

fn setup<'a>() -> T<'a> {
    let env = Env::default();
    env.mock_all_auths();
    let asset = env.register_stellar_asset_contract_v2(Address::generate(&env));
    let institute = Address::generate(&env);
    let parent = Address::generate(&env);
    StellarAssetClient::new(&env, &asset.address()).mint(&parent, &START);
    let c = FeeBackClient::new(&env, &env.register(FeeBack, ()));
    let course = c.create_course(
        &institute,
        &String::from_str(&env, "JEE 2027"),
        &asset.address(),
        &FEE,
        &12,
        &0,
        &0,
        &MONTH,
    );
    let token = token::Client::new(&env, &asset.address());
    T {
        env,
        c,
        token,
        institute,
        parent,
        course,
    }
}

impl T<'_> {
    fn wait(&self, secs: u64) {
        self.env.ledger().with_mut(|l| l.timestamp += secs);
    }
    fn held(&self) -> i128 {
        self.token.balance(&self.c.address)
    }
}

#[test]
fn leaving_in_month_three_refunds_nine_months_at_once() {
    let t = setup();
    let e = t.c.enroll(&t.parent, &t.course);
    assert_eq!(t.held(), 1_100); // month 1 is paid to the institute on day 1
    assert_eq!(t.token.balance(&t.institute), 100);
    t.wait(2 * MONTH + 5); // in month 3
    assert_eq!(t.c.leave(&e), 900);
    assert_eq!(t.token.balance(&t.parent), START - 300);
    assert_eq!(t.token.balance(&t.institute), 300);
    assert_eq!(t.held(), 0);
    assert_eq!(t.c.try_leave(&e), Err(Ok(Error::AlreadyLeft)));
    assert_eq!(t.c.try_release(&e), Err(Ok(Error::NothingDue)));
}

#[test]
fn institute_is_paid_each_month_on_its_first_day() {
    let t = setup();
    let e = t.c.enroll(&t.parent, &t.course);
    assert_eq!(t.token.balance(&t.institute), 100);
    assert_eq!(t.c.try_release(&e), Err(Ok(Error::NothingDue)));
    t.wait(MONTH - 1); // still month 1
    assert_eq!(t.c.try_release(&e), Err(Ok(Error::NothingDue)));
    t.wait(1); // month 2 begins
    assert_eq!(t.c.release(&e), 100);
    t.wait(MONTH + 5); // month 3
    assert_eq!(t.c.release(&e), 100);
    assert_eq!(t.c.try_release(&e), Err(Ok(Error::NothingDue)));
    let q = t.c.quote(&e);
    assert_eq!((q.months_used, q.refund), (3, 900));
    assert_eq!(t.c.leave(&e), 900);
    assert_eq!(t.token.balance(&t.institute), 300);
}

#[test]
fn full_course_pays_institute_everything() {
    let t = setup();
    let e = t.c.enroll(&t.parent, &t.course);
    t.wait(40 * MONTH);
    assert_eq!(t.c.release(&e), 1_100);
    assert_eq!(t.c.leave(&e), 0);
    assert_eq!(t.held(), 0);
}

#[test]
fn closed_course_refunds_every_family_for_untaught_months() {
    let t = setup();
    let other = Address::generate(&t.env);
    StellarAssetClient::new(&t.env, &t.token.address).mint(&other, &START);
    let a = t.c.enroll(&t.parent, &t.course);
    t.wait(MONTH);
    let b = t.c.enroll(&other, &t.course);
    assert_eq!(
        t.c.course_enrollments(&t.course),
        Vec::from_array(&t.env, [a, b])
    );
    t.wait(3 * MONTH + 10); // course a: 4 months done, b: 3 months done
    t.c.close_course(&t.course);
    assert_eq!(
        t.c.try_enroll(&other, &t.course),
        Err(Ok(Error::CourseClosed))
    );
    t.wait(10 * MONTH); // waiting after closing changes nothing
    assert_eq!(t.c.leave(&a), 800);
    assert_eq!(t.c.leave(&b), 900);
    assert_eq!(t.token.balance(&t.institute), 700);
    assert_eq!(t.held(), 0);
}

#[test]
fn bad_courses_are_rejected() {
    let t = setup();
    let tok = t.token.address.clone();
    let n = String::from_str(&t.env, "JEE 2027");
    let empty = String::from_str(&t.env, "");
    let long = String::from_str(
        &t.env,
        "a very long course name that goes on and on past sixty characters, which is too long",
    );
    assert_eq!(
        t.c.try_create_course(&t.institute, &n, &tok, &0, &12, &0, &0, &MONTH),
        Err(Ok(Error::BadCourse))
    );
    assert_eq!(
        t.c.try_create_course(&t.institute, &n, &tok, &FEE, &0, &0, &0, &MONTH),
        Err(Ok(Error::BadCourse))
    );
    assert_eq!(
        t.c.try_create_course(&t.institute, &n, &tok, &FEE, &12, &0, &0, &0),
        Err(Ok(Error::BadCourse))
    );
    assert_eq!(
        t.c.try_create_course(&t.institute, &empty, &tok, &FEE, &12, &0, &0, &MONTH),
        Err(Ok(Error::BadCourse))
    );
    assert_eq!(
        t.c.try_create_course(&t.institute, &long, &tok, &FEE, &12, &0, &0, &MONTH),
        Err(Ok(Error::BadCourse))
    );
    assert_eq!(t.c.try_course_enrollments(&99), Err(Ok(Error::NoCourse)));
    assert_eq!(t.c.try_enroll(&t.parent, &99), Err(Ok(Error::NoCourse)));
    assert_eq!(t.c.try_leave(&99), Err(Ok(Error::NoEnrollment)));
}

#[test]
#[should_panic]
fn only_the_parent_can_leave_an_open_course() {
    let t = setup();
    let e = t.c.enroll(&t.parent, &t.course);
    t.env.set_auths(&[]);
    t.c.leave(&e);
}

#[test]
fn money_always_adds_up_whatever_month_the_student_leaves() {
    for month in 0..=13u64 {
        for collect_first in [false, true] {
            let t = setup();
            let e = t.c.enroll(&t.parent, &t.course);
            t.wait(month * MONTH + 1);
            if collect_first && month > 0 {
                t.c.release(&e);
            }
            let refund = t.c.leave(&e);
            let used = (month as i128 + 1).min(12);
            assert_eq!(t.token.balance(&t.institute), used * FEE, "month {month}");
            assert_eq!(refund, (12 - used) * FEE, "month {month}");
            assert_eq!(t.token.balance(&t.parent), START - used * FEE);
            assert_eq!(t.held(), 0);
        }
    }
}

#[test]
fn each_call_asks_for_the_right_signature() {
    let t = setup();
    let e = t.c.enroll(&t.parent, &t.course);
    assert_eq!(t.env.auths()[0].0, t.parent);
    t.wait(2 * MONTH);
    t.c.release(&e);
    assert!(t.env.auths().is_empty(), "collecting needs no signature");
    t.c.leave(&e);
    assert_eq!(t.env.auths()[0].0, t.parent);
    t.c.close_course(&t.course);
    assert_eq!(t.env.auths()[0].0, t.institute);
}

#[test]
#[should_panic]
fn a_parent_cannot_close_the_course() {
    let t = setup();
    t.c.enroll(&t.parent, &t.course);
    t.env.set_auths(&[]);
    t.c.close_course(&t.course);
}

#[test]
fn after_closing_anyone_can_refund_a_family_without_signatures() {
    let t = setup();
    let e = t.c.enroll(&t.parent, &t.course);
    t.wait(MONTH + 1);
    t.c.close_course(&t.course);
    t.env.set_auths(&[]);
    assert_eq!(t.c.leave(&e), 1_100);
    assert_eq!(t.token.balance(&t.parent), START - FEE);
}

#[test]
fn a_closed_course_stops_paying_the_institute() {
    let t = setup();
    let e = t.c.enroll(&t.parent, &t.course);
    t.wait(2 * MONTH + 1);
    t.c.close_course(&t.course);
    assert_eq!(
        t.c.try_close_course(&t.course),
        Err(Ok(Error::CourseClosed))
    );
    t.wait(20 * MONTH);
    assert_eq!(t.c.release(&e), 100); // month 2; month 3 never began
    assert_eq!(t.c.try_release(&e), Err(Ok(Error::NothingDue)));
    assert_eq!(t.c.quote(&e).refund, 1_000);
}

#[test]
fn closing_mid_month_keeps_a_month_already_paid_and_refunds_the_rest() {
    let t = setup();
    let e = t.c.enroll(&t.parent, &t.course);
    t.wait(2 * MONTH + 1);
    assert_eq!(t.c.release(&e), 200); // months 2 and 3, on their first days
    t.c.close_course(&t.course); // halfway through month 3
    assert_eq!(t.c.quote(&e).months_used, 3);
    assert_eq!(t.c.leave(&e), 900);
    assert_eq!(t.token.balance(&t.institute), 300);
    assert_eq!(t.held(), 0);
}

#[test]
fn courses_do_not_affect_each_other() {
    let t = setup();
    let other = t.c.create_course(
        &t.institute,
        &String::from_str(&t.env, "UPSC foundation"),
        &t.token.address,
        &50,
        &6,
        &0,
        &0,
        &MONTH,
    );
    let a = t.c.enroll(&t.parent, &t.course);
    let b = t.c.enroll(&t.parent, &other);
    assert_eq!(t.held(), 1_100 + 250);
    t.c.close_course(&t.course);
    assert_eq!(t.c.course(&other).closed_at, None);
    assert_eq!(t.c.leave(&a), 1_100);
    assert_eq!(t.c.quote(&b).refund, 250);
    assert_eq!(t.c.course_enrollments(&other), Vec::from_array(&t.env, [b]));
}

#[test]
fn a_parent_without_enough_money_cannot_enroll() {
    let t = setup();
    let poor = Address::generate(&t.env);
    StellarAssetClient::new(&t.env, &t.token.address).mint(&poor, &(12 * FEE - 1));
    assert!(t.c.try_enroll(&poor, &t.course).is_err());
    assert_eq!(t.held(), 0);
    assert!(t.c.course_enrollments(&t.course).is_empty());
}

#[test]
fn a_fee_that_would_overflow_is_rejected() {
    let t = setup();
    let n = String::from_str(&t.env, "Overflow");
    assert_eq!(
        t.c.try_create_course(
            &t.institute,
            &n,
            &t.token.address,
            &i128::MAX,
            &2,
            &0,
            &0,
            &MONTH
        ),
        Err(Ok(Error::BadCourse))
    );
}

#[test]
fn leaving_publishes_an_event() {
    use soroban_sdk::testutils::Events as _;
    let t = setup();
    let e = t.c.enroll(&t.parent, &t.course);
    t.wait(MONTH + 1);
    t.c.leave(&e);
    let ours = t.env.events().all().filter_by_contract(&t.c.address);
    assert_eq!(ours.events().len(), 1);
}

/// A 12-month course with a 2-month trial and 1 month of notice.
fn fair_course(t: &T) -> u32 {
    t.c.create_course(
        &t.institute,
        &String::from_str(&t.env, "Fair batch"),
        &t.token.address,
        &FEE,
        &12,
        &2,
        &1,
        &MONTH,
    )
}

#[test]
fn trial_costs_one_month_and_notice_applies_after_it() {
    for month in 0..=13u64 {
        let t = setup();
        let course = fair_course(&t);
        let e = t.c.enroll(&t.parent, &course);
        t.wait(month * MONTH + 1);
        let done = month.min(12) as i128;
        let used = if done < 2 {
            done + 1
        } else {
            (done + 2).min(12)
        };
        assert_eq!(t.c.quote(&e).months_used as i128, used, "month {month}");
        assert_eq!(t.c.leave(&e), (12 - used) * FEE, "month {month}");
        assert_eq!(t.token.balance(&t.institute), used * FEE, "month {month}");
        assert_eq!(t.held(), 0);
    }
}

#[test]
fn closing_a_course_waives_the_notice_period() {
    let t = setup();
    let course = fair_course(&t);
    let e = t.c.enroll(&t.parent, &course);
    t.wait(5 * MONTH + 1);
    t.c.close_course(&course);
    assert_eq!(t.c.leave(&e), 7 * FEE);
    assert_eq!(t.token.balance(&t.institute), 5 * FEE);
}

#[test]
fn trial_and_notice_have_limits() {
    let t = setup();
    let n = String::from_str(&t.env, "Too strict");
    let tok = t.token.address.clone();
    assert_eq!(
        t.c.try_create_course(&t.institute, &n, &tok, &FEE, &12, &4, &0, &MONTH),
        Err(Ok(Error::BadCourse))
    );
    assert_eq!(
        t.c.try_create_course(&t.institute, &n, &tok, &FEE, &12, &0, &4, &MONTH),
        Err(Ok(Error::BadCourse))
    );
    let ok =
        t.c.create_course(&t.institute, &n, &tok, &FEE, &12, &3, &3, &MONTH);
    assert_eq!(t.c.course(&ok).notice_months, 3);
}

#[test]
fn every_call_keeps_course_and_enrollment_data_alive() {
    let t = setup();
    let e = t.c.enroll(&t.parent, &t.course);
    let ttl = |key: Key| {
        t.env
            .as_contract(&t.c.address, || t.env.storage().persistent().get_ttl(&key))
    };
    assert!(ttl(Key::Enrollment(e)) >= KEEP_FOR - 1);
    assert!(ttl(Key::Course(t.course)) >= KEEP_FOR - 1);

    // 25 days later less than a week is left, so the next call extends it again.
    t.env.ledger().with_mut(|l| {
        l.sequence_number += 25 * DAY;
        l.timestamp += 2 * MONTH;
    });
    assert!(ttl(Key::Enrollment(e)) < KEEP_IF_BELOW);
    t.c.release(&e);
    assert!(ttl(Key::Enrollment(e)) >= KEEP_FOR - 1);
    assert!(ttl(Key::Course(t.course)) >= KEEP_FOR - 1);
    let instance = t
        .env
        .as_contract(&t.c.address, || t.env.storage().instance().get_ttl());
    assert!(instance >= KEEP_FOR - 1);
}

/// A small deterministic random number generator, so failures can be replayed.
struct Rng(u64);
impl Rng {
    fn next(&mut self, n: u64) -> u64 {
        self.0 = self
            .0
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        (self.0 >> 33) % n
    }
}

/// Hundreds of random courses, families and action sequences. After every step
/// the money must add up and nobody may be paid more than the rules allow.
#[test]
fn random_courses_and_actions_never_lose_or_overpay_money() {
    let mut r = Rng(20261227);
    for case in 0..250 {
        let env = Env::default();
        env.mock_all_auths();
        let asset = env.register_stellar_asset_contract_v2(Address::generate(&env));
        let tok = token::Client::new(&env, &asset.address());
        let c = FeeBackClient::new(&env, &env.register(FeeBack, ()));
        let institute = Address::generate(&env);

        let fee = 1 + r.next(1_000) as i128;
        let months = 1 + r.next(24) as u32;
        let trial = r.next(MAX_TRIAL as u64 + 1) as u32;
        let notice = r.next(MAX_NOTICE as u64 + 1) as u32;
        let period = 1 + r.next(100);
        let name = String::from_str(&env, "Random batch");
        let course = c.create_course(
            &institute,
            &name,
            &asset.address(),
            &fee,
            &months,
            &trial,
            &notice,
            &period,
        );
        let total = fee * months as i128;

        let families = 1 + r.next(4) as usize;
        let mut ids = std::vec::Vec::new();
        let mut parents = std::vec::Vec::new();
        for _ in 0..families {
            let p = Address::generate(&env);
            StellarAssetClient::new(&env, &asset.address()).mint(&p, &total);
            env.ledger().with_mut(|l| l.timestamp += r.next(2 * period));
            ids.push(c.enroll(&p, &course));
            parents.push(p);
        }

        for step in 0..20 {
            env.ledger().with_mut(|l| l.timestamp += r.next(2 * period));
            let e = ids[r.next(ids.len() as u64) as usize];
            // The rules, worked out independently of the contract, for this moment.
            let before = c.enrollment(&e);
            let co = c.course(&course);
            let at = co.closed_at.unwrap_or(env.ledger().timestamp());
            let done = (at.saturating_sub(before.start) / period).min(months as u64) as u32;
            let ctx = format!("case {case} step {step} enrollment {e}");
            match r.next(10) {
                0..=4 => {
                    let got = c.try_release(&e);
                    let begun = if co.closed_at.is_some() {
                        done.max(before.paid_months)
                    } else {
                        (done + 1).min(months)
                    };
                    let target = before.final_months.unwrap_or(begun);
                    if target > before.paid_months {
                        let want = fee * (target - before.paid_months) as i128;
                        assert_eq!(got, Ok(Ok(want)), "{ctx}: release");
                    } else {
                        assert_eq!(got, Err(Ok(Error::NothingDue)), "{ctx}: release");
                    }
                }
                5..=8 => {
                    let got = c.try_leave(&e);
                    if before.final_months.is_some() {
                        assert_eq!(got, Err(Ok(Error::AlreadyLeft)), "{ctx}: leave");
                    } else {
                        let rule = if co.closed_at.is_some() {
                            done
                        } else if done < trial {
                            (done + 1).min(months)
                        } else {
                            (done + 1 + notice).min(months)
                        };
                        let used = rule.max(before.paid_months);
                        assert_eq!(got, Ok(Ok(fee * (months - used) as i128)), "{ctx}: leave");
                        assert_eq!(c.enrollment(&e).final_months, Some(used), "{ctx}");
                    }
                }
                _ => {
                    let got = c.try_close_course(&course);
                    if co.closed_at.is_some() {
                        assert_eq!(got, Err(Ok(Error::CourseClosed)), "{ctx}: close");
                    } else {
                        assert_eq!(got, Ok(Ok(())), "{ctx}: close");
                    }
                }
            }

            let co = c.course(&course);
            let now = env.ledger().timestamp();
            let mut owed_to_institute = 0;
            let mut still_held = 0;
            for &id in &ids {
                let en = c.enrollment(&id);
                let paid = fee * en.paid_months as i128;
                owed_to_institute += paid;
                still_held += total - paid - en.refunded;
                let begun_at = co.closed_at.unwrap_or(now);
                let done = ((begun_at.saturating_sub(en.start)) / period).min(months as u64) as u32;
                let ctx = format!("case {case} step {step} enrollment {id}");
                match en.final_months {
                    Some(f) => {
                        assert_eq!(en.paid_months, f, "{ctx}");
                        assert_eq!(en.refunded, fee * (months - f) as i128, "{ctx}");
                        assert!(f <= months, "{ctx}");
                    }
                    None => {
                        // Never paid for a month that has not begun.
                        assert!(en.paid_months >= 1, "{ctx}: month 1 not paid on day 1");
                        if co.closed_at.is_none() {
                            assert!(
                                en.paid_months <= (done + 1).min(months),
                                "{ctx}: paid ahead"
                            );
                        }
                        assert_eq!(en.refunded, 0, "{ctx}");
                    }
                }
            }
            assert_eq!(
                tok.balance(&c.address),
                still_held,
                "case {case} step {step}"
            );
            assert_eq!(
                tok.balance(&institute),
                owed_to_institute,
                "case {case} step {step}"
            );
        }

        // Everyone leaves: nothing may stay stuck in the contract.
        for &id in &ids {
            let _ = c.try_leave(&id);
        }
        assert_eq!(tok.balance(&c.address), 0, "case {case}");
        let families_total: i128 = parents.iter().map(|p| tok.balance(p)).sum();
        assert_eq!(
            families_total + tok.balance(&institute),
            total * families as i128,
            "case {case}"
        );
    }
}
