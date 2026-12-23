use super::*;
use soroban_sdk::testutils::{Address as _, Ledger as _};
use soroban_sdk::token::StellarAssetClient;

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
    assert_eq!(t.held(), 1_200);
    t.wait(2 * MONTH + 5); // in month 3
    assert_eq!(t.c.leave(&e), 900);
    assert_eq!(t.token.balance(&t.parent), START - 300);
    assert_eq!(t.token.balance(&t.institute), 300);
    assert_eq!(t.held(), 0);
    assert_eq!(t.c.try_leave(&e), Err(Ok(Error::AlreadyLeft)));
    assert_eq!(t.c.try_release(&e), Err(Ok(Error::NothingDue)));
}

#[test]
fn institute_is_paid_only_for_finished_months() {
    let t = setup();
    let e = t.c.enroll(&t.parent, &t.course);
    assert_eq!(t.c.try_release(&e), Err(Ok(Error::NothingDue)));
    t.wait(2 * MONTH + 5);
    assert_eq!(t.c.release(&e), 200);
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
    assert_eq!(t.c.release(&e), 1_200);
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
    assert_eq!(t.c.release(&e), 200);
    assert_eq!(t.c.try_release(&e), Err(Ok(Error::NothingDue)));
    assert_eq!(t.c.quote(&e).refund, 1_000);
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
    assert_eq!(t.held(), 1_200 + 300);
    t.c.close_course(&t.course);
    assert_eq!(t.c.course(&other).closed_at, None);
    assert_eq!(t.c.leave(&a), 1_200);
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
        t.c.try_create_course(&t.institute, &n, &tok, &FEE, &12, &0, &3, &MONTH),
        Err(Ok(Error::BadCourse))
    );
    let ok =
        t.c.create_course(&t.institute, &n, &tok, &FEE, &12, &3, &2, &MONTH);
    assert_eq!(t.c.course(&ok).notice_months, 2);
}
