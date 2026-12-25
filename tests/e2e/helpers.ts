import AxeBuilder from "@axe-core/playwright";
import { expect, type Browser, type Page } from "@playwright/test";

export const PASSWORD = "correct horse battery";

const unique = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export async function expectAccessible(page: Page) {
  // Colours measured halfway through a fade are not the ones people read.
  // One that is cut short, by its dialog closing, is over as well.
  await page.evaluate(async () => {
    await Promise.allSettled(document.getAnimations().map((animation) => animation.finished));
  });
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations).toEqual([]);
}

export async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}

/** Creates an account and lands on the list of trips. */
export async function signUp(page: Page, name: string): Promise<string> {
  const email = `${unique()}@example.com`;
  await page.goto("/signup");
  await page.getByLabel("이름", { exact: true }).fill(name);
  await page.getByLabel("이메일").fill(email);
  await page.getByLabel("비밀번호", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "계정 만들기" }).click();
  await expect(page.getByRole("heading", { name: "내 모임" })).toBeVisible();
  return email;
}

/** Creates a trip from the list of trips and lands inside it. */
export async function createTrip(page: Page, name: string) {
  await page.getByLabel("모임 이름").fill(name);
  await page.getByLabel(/시작일/).fill("2027-01-03");
  await page.getByLabel(/종료일/).fill("2027-01-05");
  await page.getByRole("button", { name: "모임 만들기" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

export const TABS = ["준비물", "일정", "비용", "정산", "모임"] as const;

export async function openTab(page: Page, name: (typeof TABS)[number]) {
  await page.getByRole("tab", { name }).click();
}

export async function inviteLink(page: Page): Promise<string> {
  await openTab(page, "모임");
  const link = await page.getByLabel("초대 링크").inputValue();
  await openTab(page, "준비물");
  return link;
}

/** Opens the invite link in a fresh browser profile and joins as a guest. */
export async function joinAsGuest(browser: Browser, link: string, nickname: string): Promise<Page> {
  const context = await browser.newContext({ locale: "ko-KR" });
  const page = await context.newPage();
  await page.goto(link);
  await page.getByLabel("닉네임").fill(nickname);
  await page.getByRole("button", { name: "참여하기" }).click();
  await expect(page.getByRole("tab", { name: "준비물" })).toBeVisible();
  return page;
}

export async function addItem(page: Page, text: string) {
  await page.getByLabel("새 항목").fill(text);
  await page.getByRole("button", { name: "추가", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: text })).toBeVisible();
}

export async function addExpense(page: Page, label: string, amount: string) {
  await openTab(page, "비용");
  await page.getByRole("button", { name: "비용 추가" }).click();
  const dialog = page.getByRole("dialog", { name: "비용 추가" });
  await dialog.getByLabel("내용").fill(label);
  await dialog.getByLabel("금액 (KRW)").fill(amount);
  await dialog.getByRole("button", { name: "저장" }).click();
  await expect(dialog).toBeHidden();
}
