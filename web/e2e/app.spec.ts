// The whole app in a real browser, with the chain kept in memory (e2e/mock-chain.ts).
// Courses here use 1-minute months, so a 2-month trial and 1 month of notice.
import { expect, test, type Page } from "@playwright/test";

const advance = (page: Page, seconds: number) => page.evaluate((s) => (window as any).__advance(s), seconds);

/** Lists a course with the default form values and returns its id. */
async function listCourse(page: Page) {
  await page.goto("#/institute");
  await page.getByRole("button", { name: "List the course" }).click();
  await expect(page).toHaveURL(/#\/institute\/\d+$/);
  return page.url().split("/").pop()!;
}

async function payAsParent(page: Page, id: string) {
  await page.goto(`#/c/${id}`);
  await page.locator("#pay").click();
  await expect(page.locator(".leave-panel")).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  (page as any).errors = errors;
});
test.afterEach(async ({ page }) => expect((page as any).errors).toEqual([]));

test("the parent sees the terms before paying", async ({ page }) => {
  const id = await listCourse(page);
  await page.goto(`#/c/${id}`);
  await expect(page.locator(".meta")).toContainText("2-month trial, then 1 month notice");
  await expect(page.locator(".promises")).toContainText("After the first 2 months, the institute also keeps 1 month of notice");
  await expect(page.locator("#pay")).toHaveText("Pay 1,200 XLM into FeeBack");
});

test("leaving in the trial costs only the current month", async ({ page }) => {
  const id = await listCourse(page);
  await payAsParent(page, id);
  const panel = page.locator(".leave-panel");
  await expect(panel).toContainText("1,100 XLM");
  await expect(panel).toContainText("Month 1 counts as taught. You are in the trial.");
  await page.locator("#leave").click();
  await page.locator("#leave-yes").click();
  await expect(panel).toContainText("You left the course");
  await expect(panel).toContainText("1,100 XLM");
  await expect(panel).toContainText("The institute kept 100 XLM for 1 month");
});

test("leaving after the trial adds the notice, and the passbook shows it", async ({ page }) => {
  const id = await listCourse(page);
  await payAsParent(page, id);
  await advance(page, 190); // month 4
  const panel = page.locator(".leave-panel");
  await expect(panel).toContainText("700 XLM");
  await expect(panel).toContainText("Month 4 counts as taught, plus 1 month notice.");
  await page.locator("#leave").click();
  await expect(panel).toContainText("700 XLM goes back to your wallet now");
  await page.locator("#leave-yes").click();
  await expect(panel).toContainText("The institute kept 500 XLM for 5 months");
  await expect(page.locator(".ledger")).toContainText("Month 5 notice");
  await expect(page.locator(".ledger")).toContainText("Refund, months 6 to 12");

  await page.goto(`#/institute/${id}`);
  await expect(page.locator("#collected")).toContainText("500 XLM");
  await expect(page.locator("#rows")).toContainText("700 XLM");
});

test("changing your mind keeps you in the course", async ({ page }) => {
  const id = await listCourse(page);
  await payAsParent(page, id);
  await page.locator("#leave").click();
  await page.locator("#leave-no").click();
  await expect(page.locator(".leave-panel")).toContainText("If your child leaves now");
});

test("the institute gets month 1 at once and each later month on its first day", async ({ page }) => {
  const id = await listCourse(page);
  await payAsParent(page, id);
  await page.goto(`#/institute/${id}`);
  await expect(page.locator("#collected")).toContainText("100 XLM");
  await expect(page.locator("#collect")).toHaveText("Nothing due yet");
  await advance(page, 130); // month 3 has begun
  await page.goto("#/");
  await page.goto(`#/institute/${id}`);
  const collect = page.locator("#collect");
  await expect(collect).toHaveText("Collect 200 XLM due");
  await collect.click();
  await expect(page.locator("#collected")).toContainText("300 XLM"); // month 1 was paid on day 1
  await expect(collect).toHaveText("Nothing due yet");
});

test("a closed course refunds every unfinished month, without notice", async ({ page }) => {
  const id = await listCourse(page);
  await payAsParent(page, id);
  await advance(page, 250); // month 5, after the trial
  await page.goto(`#/institute/${id}`);
  await page.locator("#close").click();
  await page.locator("#close-yes").click();
  await expect(page.locator("#state")).toContainText(/closed/i);
  await advance(page, 600);
  await page.goto(`#/c/${id}`);
  await expect(page.locator("#leave-yes")).toHaveText("Take back 800 XLM");
  await page.locator("#leave-yes").click();
  await expect(page.locator(".leave-panel")).toContainText("800 XLM");
  await page.goto(`#/c/${id}`);
  await expect(page.locator(".leave-panel")).toContainText("You left the course");
});

test("a closed course takes no new students", async ({ page }) => {
  const id = await listCourse(page);
  await page.locator("#close").click();
  await page.locator("#close-yes").click();
  await expect(page.locator("#state")).toContainText(/closed/i);
  await page.goto(`#/c/${id}`);
  await expect(page.locator("#pay")).toHaveCount(0);
  await expect(page.locator(".book-foot")).toContainText("no longer takes new students");
});

test("a course in an unknown token cannot be paid", async ({ page }) => {
  const id = await listCourse(page);
  await page.evaluate((i) => ((window as any).__mock.courses[Number(i)].token = "CSOMEOTHERTOKEN"), id);
  await page.goto(`#/c/${id}`);
  await expect(page.locator("#pay")).toHaveCount(0);
  await expect(page.locator(".book-foot")).toContainText("token FeeBack does not recognise");
});

test("a wrong link explains itself", async ({ page }) => {
  await page.goto("#/c/999");
  await expect(page.locator("body")).toContainText("This course does not exist on FeeBack");
});

test("without Freighter installed, the app says so and switches back", async ({ page }) => {
  await page.goto("#/institute");
  await page.locator("[data-switch]").click();
  await expect(page.locator("body")).toContainText("Freighter is not installed");
  await page.locator("[data-switch]").click();
  await expect(page.locator(".chip")).toContainText("Institute test wallet");
  await expect(page.locator("#new")).toBeVisible();
});

test("the home page shows the example and both ways in", async ({ page }) => {
  await page.goto("#/");
  await expect(page.locator(".tl-sum")).toContainText("₹40,000");
  await expect(page.locator(".tl-sum")).toContainText("₹56,000");
  await expect(page.getByText("What the institute gets")).toBeVisible();
});

test("phone layout has no sideways scroll", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const route of ["#/", "#/institute", "#/parent"]) {
    await page.goto(route);
    await page.waitForTimeout(300);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(wide, route).toBe(false);
  }
});
