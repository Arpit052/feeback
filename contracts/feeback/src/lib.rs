//! FeeBack: coaching fees that come back when a student leaves.
//!
//! A parent pays the whole course fee into this contract instead of to the
//! institute. The institute is paid one month at a time, each month's fee on
//! that month's first day. If the student leaves, the institute keeps the
//! months used so far (a month that has begun counts in full) and the rest
//! goes straight back to the parent in the same transaction.
//!
//! To be fair to the institute as well, a course can have a trial and a
//! notice period. Leaving during the trial costs only the current month.
//! Leaving after it also costs the notice months, so the institute has time
//! to plan. If the institute closes the course itself, neither applies and it
//! keeps only the months it finished, plus a month in progress it was already
//! paid. With no notice period this is exactly
//! the pro-rata refund rule in India's 2024 coaching-centre guidelines.
#![no_std]
// A course is defined by its terms, so create_course takes them all as arguments,
// and the contract macros generate wrappers with the same long signature.
#![allow(clippy::too_many_arguments)]
use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, Env,
    String, Vec,
};

#[contracterror]
#[derive(Copy, Clone, Debug, PartialEq)]
#[repr(u32)]
pub enum Error {
    BadCourse = 1,
    NoCourse = 2,
    NoEnrollment = 3,
    CourseClosed = 4,
    AlreadyLeft = 5,
    NothingDue = 6,
}

#[contracttype]
#[derive(Clone)]
pub struct Course {
    pub name: String,
    pub institute: Address,
    pub token: Address,
    pub monthly_fee: i128,
    pub months: u32,
    /// Months at the start in which leaving costs only the current month.
    pub trial_months: u32,
    /// Extra months the institute keeps when a student leaves after the trial.
    pub notice_months: u32,
    /// Length of one month in seconds (short in the demo).
    pub period: u64,
    pub closed_at: Option<u64>,
}

#[contracttype]
#[derive(Clone)]
pub struct Enrollment {
    pub course: u32,
    pub parent: Address,
    pub start: u64,
    /// Months already paid to the institute.
    pub paid_months: u32,
    /// Months the institute is entitled to once the student has left.
    pub final_months: Option<u32>,
    pub refunded: i128,
}

/// What would happen if the parent pressed "leave" right now.
#[contracttype]
#[derive(Clone)]
pub struct Quote {
    pub months_used: u32,
    pub to_institute: i128,
    pub refund: i128,
}

#[contracttype]
enum Key {
    Courses,
    Enrollments,
    Course(u32),
    Enrollment(u32),
    CourseEnrollments(u32),
}

#[contractevent]
pub struct Enrolled {
    #[topic]
    pub enrollment: u32,
    pub course: u32,
    pub parent: Address,
    pub paid: i128,
}

#[contractevent]
pub struct Released {
    #[topic]
    pub enrollment: u32,
    pub months: u32,
    pub amount: i128,
}

#[contractevent]
pub struct Refunded {
    #[topic]
    pub enrollment: u32,
    pub months_used: u32,
    pub refund: i128,
}

#[contractevent]
pub struct Closed {
    #[topic]
    pub course: u32,
    pub at: u64,
}

/// Longest trial a course can offer, in months.
pub const MAX_TRIAL: u32 = 3;
/// Longest notice period a course can ask for, in months.
pub const MAX_NOTICE: u32 = 3;

#[contract]
pub struct FeeBack;

#[contractimpl]
impl FeeBack {
    pub fn create_course(
        env: Env,
        institute: Address,
        name: String,
        token: Address,
        monthly_fee: i128,
        months: u32,
        trial_months: u32,
        notice_months: u32,
        period: u64,
    ) -> Result<u32, Error> {
        institute.require_auth();
        if name.is_empty()
            || name.len() > 60
            || monthly_fee <= 0
            || !(1..=60).contains(&months)
            || trial_months > MAX_TRIAL
            || notice_months > MAX_NOTICE
            || period == 0
        {
            return Err(Error::BadCourse);
        }
        if monthly_fee.checked_mul(months as i128).is_none() {
            return Err(Error::BadCourse);
        }
        let id = next(&env, Key::Courses);
        put(
            &env,
            Key::Course(id),
            &Course {
                name,
                institute,
                token,
                monthly_fee,
                months,
                trial_months,
                notice_months,
                period,
                closed_at: None,
            },
        );
        Ok(id)
    }

    /// The parent pays the full course fee into the contract.
    pub fn enroll(env: Env, parent: Address, course_id: u32) -> Result<u32, Error> {
        parent.require_auth();
        let c = course(&env, course_id)?;
        if c.closed_at.is_some() {
            return Err(Error::CourseClosed);
        }
        let total = c.monthly_fee * c.months as i128;
        token::Client::new(&env, &c.token).transfer(
            &parent,
            env.current_contract_address(),
            &total,
        );
        let id = next(&env, Key::Enrollments);
        let mut e = Enrollment {
            course: course_id,
            parent: parent.clone(),
            start: env.ledger().timestamp(),
            paid_months: 0,
            final_months: None,
            refunded: 0,
        };
        // Month 1 has begun, so its fee goes to the institute straight away.
        pay_institute(&env, &c, &mut e, 1);
        put(&env, Key::Enrollment(id), &e);
        let mut list: Vec<u32> =
            get(&env, Key::CourseEnrollments(course_id)).unwrap_or(Vec::new(&env));
        list.push_back(id);
        put(&env, Key::CourseEnrollments(course_id), &list);
        Enrolled {
            enrollment: id,
            course: course_id,
            parent,
            paid: total,
        }
        .publish(&env);
        Ok(id)
    }

    /// Pays the institute for every month that has begun, on its first day.
    /// Anyone may call it.
    pub fn release(env: Env, enrollment_id: u32) -> Result<i128, Error> {
        let mut e = enrollment(&env, enrollment_id)?;
        let c = course(&env, e.course)?;
        let earned = e.final_months.unwrap_or_else(|| begun(&env, &c, &e));
        let amount = pay_institute(&env, &c, &mut e, earned);
        if amount == 0 {
            return Err(Error::NothingDue);
        }
        put(&env, Key::Enrollment(enrollment_id), &e);
        Released {
            enrollment: enrollment_id,
            months: e.paid_months,
            amount,
        }
        .publish(&env);
        Ok(amount)
    }

    /// The student leaves. The institute keeps the months used, including the
    /// current one and any notice months, and the parent gets the rest back
    /// at once. After the
    /// institute closes a course, anyone can trigger this for any family.
    pub fn leave(env: Env, enrollment_id: u32) -> Result<i128, Error> {
        let mut e = enrollment(&env, enrollment_id)?;
        let c = course(&env, e.course)?;
        if e.final_months.is_some() {
            return Err(Error::AlreadyLeft);
        }
        if c.closed_at.is_none() {
            e.parent.require_auth();
        }
        let used = used_on_exit(&env, &c, &e);
        pay_institute(&env, &c, &mut e, used);
        let refund = c.monthly_fee * (c.months - used) as i128;
        if refund > 0 {
            token::Client::new(&env, &c.token).transfer(
                &env.current_contract_address(),
                &e.parent,
                &refund,
            );
        }
        e.final_months = Some(used);
        e.refunded = refund;
        put(&env, Key::Enrollment(enrollment_id), &e);
        Refunded {
            enrollment: enrollment_id,
            months_used: used,
            refund,
        }
        .publish(&env);
        Ok(refund)
    }

    /// The institute stops teaching the course. From now on it is owed only
    /// the months it finished, and every family can be refunded the rest.
    pub fn close_course(env: Env, course_id: u32) -> Result<(), Error> {
        let mut c = course(&env, course_id)?;
        c.institute.require_auth();
        if c.closed_at.is_some() {
            return Err(Error::CourseClosed);
        }
        let at = env.ledger().timestamp();
        c.closed_at = Some(at);
        put(&env, Key::Course(course_id), &c);
        Closed {
            course: course_id,
            at,
        }
        .publish(&env);
        Ok(())
    }

    pub fn quote(env: Env, enrollment_id: u32) -> Result<Quote, Error> {
        let e = enrollment(&env, enrollment_id)?;
        let c = course(&env, e.course)?;
        let used = e.final_months.unwrap_or_else(|| used_on_exit(&env, &c, &e));
        let refund = if e.final_months.is_some() {
            0
        } else {
            c.monthly_fee * (c.months - used) as i128
        };
        Ok(Quote {
            months_used: used,
            to_institute: c.monthly_fee * used as i128,
            refund,
        })
    }

    pub fn course(env: Env, course_id: u32) -> Result<Course, Error> {
        course(&env, course_id)
    }

    pub fn enrollment(env: Env, enrollment_id: u32) -> Result<Enrollment, Error> {
        enrollment(&env, enrollment_id)
    }

    /// Every enrollment in a course, oldest first.
    pub fn course_enrollments(env: Env, course_id: u32) -> Result<Vec<u32>, Error> {
        course(&env, course_id)?;
        Ok(get(&env, Key::CourseEnrollments(course_id)).unwrap_or(Vec::new(&env)))
    }
}

/// Months fully taught, counting only up to the closing time if closed.
fn completed(env: &Env, c: &Course, e: &Enrollment) -> u32 {
    let now = c.closed_at.unwrap_or(env.ledger().timestamp());
    let m = now.saturating_sub(e.start) / c.period;
    m.min(c.months as u64) as u32
}

/// Months the institute may collect now: each month is paid on its first day.
/// After the course is closed, no new month begins.
fn begun(env: &Env, c: &Course, e: &Enrollment) -> u32 {
    let done = completed(env, c, e);
    if c.closed_at.is_some() {
        done.max(e.paid_months)
    } else {
        (done + 1).min(c.months)
    }
}

/// Months charged when leaving. During the trial: the current month. After
/// it: the current month plus the notice months. If the institute closed the
/// course: the months it finished. A month already paid out is never refunded,
/// so a course closed halfway through a month keeps that month.
fn used_on_exit(env: &Env, c: &Course, e: &Enrollment) -> u32 {
    let done = completed(env, c, e);
    let used = if c.closed_at.is_some() {
        done
    } else if done < c.trial_months {
        (done + 1).min(c.months)
    } else {
        (done + 1 + c.notice_months).min(c.months)
    };
    used.max(e.paid_months)
}

fn pay_institute(env: &Env, c: &Course, e: &mut Enrollment, months: u32) -> i128 {
    if months <= e.paid_months {
        return 0;
    }
    let amount = c.monthly_fee * (months - e.paid_months) as i128;
    token::Client::new(env, &c.token).transfer(
        &env.current_contract_address(),
        &c.institute,
        &amount,
    );
    e.paid_months = months;
    amount
}

fn course(env: &Env, id: u32) -> Result<Course, Error> {
    get(env, Key::Course(id)).ok_or(Error::NoCourse)
}

fn enrollment(env: &Env, id: u32) -> Result<Enrollment, Error> {
    get(env, Key::Enrollment(id)).ok_or(Error::NoEnrollment)
}

fn next(env: &Env, key: Key) -> u32 {
    let id: u32 = env.storage().instance().get(&key).unwrap_or(0);
    env.storage().instance().set(&key, &(id + 1));
    id
}

/// About one day of ledgers (one ledger closes roughly every 5 seconds).
pub const DAY: u32 = 17_280;
/// Data the contract touches is kept for at least this long...
pub const KEEP_FOR: u32 = 30 * DAY;
/// ...and only extended once it has less than this left, so most calls pay no rent.
pub const KEEP_IF_BELOW: u32 = 7 * DAY;

/// Reads an entry and, if it exists, keeps it from expiring. A course can run
/// for a year, longer than the network keeps data by default, so every call
/// that touches a course or enrollment pushes its expiry back.
fn get<T: soroban_sdk::TryFromVal<Env, soroban_sdk::Val>>(env: &Env, key: Key) -> Option<T> {
    let value = env.storage().persistent().get(&key);
    if value.is_some() {
        keep(env, &key);
    }
    value
}

fn put<T: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(env: &Env, key: Key, value: &T) {
    env.storage().persistent().set(&key, value);
    keep(env, &key);
}

fn keep(env: &Env, key: &Key) {
    env.storage()
        .persistent()
        .extend_ttl(key, KEEP_IF_BELOW, KEEP_FOR);
    env.storage().instance().extend_ttl(KEEP_IF_BELOW, KEEP_FOR);
}

#[cfg(test)]
mod test;
