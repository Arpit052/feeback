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
        t.c.try_create_course(&t.institute, &n, &tok, &0, &12, &MONTH),
        Err(Ok(Error::BadCourse))
    );
    assert_eq!(
        t.c.try_create_course(&t.institute, &n, &tok, &FEE, &0, &MONTH),
        Err(Ok(Error::BadCourse))
    );
    assert_eq!(
        t.c.try_create_course(&t.institute, &n, &tok, &FEE, &12, &0),
        Err(Ok(Error::BadCourse))
    );
    assert_eq!(
        t.c.try_create_course(&t.institute, &empty, &tok, &FEE, &12, &MONTH),
        Err(Ok(Error::BadCourse))
    );
    assert_eq!(
        t.c.try_create_course(&t.institute, &long, &tok, &FEE, &12, &MONTH),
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
