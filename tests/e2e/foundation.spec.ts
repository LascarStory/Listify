import { expect, test } from "@playwright/test";

import {
  addExpense,
  addItem,
  createTrip,
  expectAccessible,
  expectNoSidewaysScroll,
  inviteLink,
  joinAsGuest,
  openTab,
  signUp,
  TABS,
} from "./helpers";

const publicPages = [
  { name: "home", path: "/", heading: "여행 준비부터 정산까지, 링크 하나로" },
  { name: "log in", path: "/login", heading: "로그인" },
  { name: "sign up", path: "/signup", heading: "계정 만들기" },
  { name: "privacy", path: "/privacy", heading: "저장하는 정보" },
  { name: "reset password", path: "/reset/some-token", heading: "새 비밀번호 정하기" },
  { name: "not found", path: "/no-such-page", heading: "페이지를 찾을 수 없습니다" },
];

for (const { name, path, heading } of publicPages) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`${name} page is accessible in ${colorScheme} mode`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
      await expectAccessible(page);
    });
  }

  test(`${name} page fits a 320px wide screen`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(path);
    await expectNoSidewaysScroll(page);
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`every trip screen is accessible in ${colorScheme} mode`, async ({ page, browser }) => {
    await page.emulateMedia({ colorScheme });
    await signUp(page, "민지");
    await expectAccessible(page);

    await createTrip(page, "접근성 점검 여행");
    await addItem(page, "여권");
    const guest = await joinAsGuest(browser, await inviteLink(page), "준호");
    await guest.emulateMedia({ colorScheme });
    await addExpense(page, "숙소", "100000");
    await openTab(guest, "정산");
    await guest.getByRole("button", { name: "보냈어요" }).click();
    await expect(guest.getByText("확인 대기")).toBeVisible();
    await expectAccessible(guest);

    for (const tab of TABS) {
      await openTab(page, tab);
      await expectAccessible(page);
    }

    await openTab(page, "일정");
    await page.getByRole("button", { name: "일정 추가", exact: true }).click();
    await expectAccessible(page);
    await page.getByLabel("무엇을 하나요?").fill("렌터카 인수");
    await page.getByLabel(/장소/).fill("제주공항");
    await page.getByRole("button", { name: "저장" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expectAccessible(page);

    await openTab(page, "비용");
    await page.getByRole("button", { name: "비용 추가" }).click();
    await page.getByRole("dialog").getByText("금액 지정").click();
    await expectAccessible(page);
    await page.keyboard.press("Escape");

    await openTab(page, "준비물");
    await page.getByRole("button", { name: "여권 수정" }).click();
    await page.getByRole("dialog").getByText("한 명만").click();
    await expectAccessible(page);
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "여러 개 한 번에 추가" }).click();
    await page.getByLabel("목록 붙여넣기").fill("- 수영복");
    await expectAccessible(page);

    await page.goto("/account");
    await expectAccessible(page);
  });
}

test("trip screens fit a 320px wide screen", async ({ page, browser }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await signUp(page, "민지");
  await expectNoSidewaysScroll(page);
  await createTrip(page, "이름이 아주 긴 겨울 제주도 가족 여행 2박 3일");
  await addItem(page, "아주 긴 준비물 이름은 줄이 바뀌어도 화면 밖으로 나가지 않아야 합니다");
  await joinAsGuest(browser, await inviteLink(page), "닉네임이스무글자까지가능합니다요요요");
  await addExpense(page, "숙소와 렌터카와 저녁 식사를 한 번에 결제한 금액", "1234567");

  for (const tab of TABS) {
    await openTab(page, tab);
    await expectNoSidewaysScroll(page);
  }
});

test("tabs and dialogs work from the keyboard", async ({ page }) => {
  await signUp(page, "민지");
  await createTrip(page, "키보드");

  await page.getByRole("tab", { name: "준비물" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "일정" })).toBeFocused();
  await expect(page.getByRole("button", { name: "일정 추가", exact: true })).toBeVisible();
  await page.keyboard.press("End");
  await expect(page.getByRole("tab", { name: "모임" })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "준비물" })).toBeFocused();

  await openTab(page, "비용");
  const opener = page.getByRole("button", { name: "비용 추가" });
  await opener.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "비용 추가" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(opener).toBeFocused();
});

test("the app follows the browser language and remembers a choice", async ({ browser }) => {
  const page = await (await browser.newContext({ locale: "en-US" })).newPage();
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "From packing to settling up, with one link",
  );
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expectAccessible(page);

  await page.goto("/signup");
  await page.getByLabel("Name").fill("Sam");
  await page.getByLabel("Email").fill(`${Date.now()}-${Math.random()}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("correct horse battery");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Trip name").fill("Lisbon");
  await page.getByLabel("Currency").selectOption("EUR");
  await page.getByRole("button", { name: "Create trip" }).click();

  await page.getByRole("tab", { name: "Expenses" }).click();
  await page.getByRole("button", { name: "Add expense" }).click();
  await page.getByLabel("What for").fill("Tram tickets");
  await page.getByLabel("Amount (EUR)").fill("12.50");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("€12.50").first()).toBeVisible();
  await expect(page.getByText("split with 1 person")).toBeVisible();

  await page.getByRole("tab", { name: "Group" }).click();
  await page.getByLabel("Language").selectOption("ko");
  await expect(page.getByRole("tab", { name: "모임" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("tab", { name: "모임" })).toBeVisible();
});

test("pages run under a strict content security policy without violations", async ({ page }) => {
  const errors: string[] = [];
  // Browsers differ in what they print, so also listen for the violation event itself.
  await page.exposeFunction("reportViolation", (detail: string) => errors.push(detail));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      void (
        window as unknown as { reportViolation: (detail: string) => Promise<void> }
      ).reportViolation(`${event.violatedDirective} blocked ${event.blockedURI}`);
    });
  });
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));

  const response = await page.goto("/", { waitUntil: "networkidle" });
  const policy = response?.headers()["content-security-policy"] ?? "";
  expect(policy).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
  expect(policy).not.toContain("unsafe-");

  // The trip screen is the one with real client code, live updates and dialogs.
  await signUp(page, "민지");
  await createTrip(page, "보안 정책");
  await addItem(page, "여권");
  await addExpense(page, "숙소", "50000");
  await openTab(page, "모임");
  await expect(page.getByLabel("초대 링크")).toBeVisible();
  expect(errors).toEqual([]);
});

test("responses carry security headers", async ({ request }) => {
  const headers = (await request.get("/")).headers();
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("same-origin");
  expect(headers["x-powered-by"]).toBeUndefined();
});

test("opening a page while offline explains what happened", async ({
  page,
  context,
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Playwright can only take Chromium offline behind a worker",
  );
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  // The worker takes over pages that were already open as it activates.
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  await context.setOffline(true);
  await page.goto("/login");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "인터넷에 연결되어 있지 않습니다",
  );
  await expectAccessible(page);

  await context.setOffline(false);
  await page.getByRole("link", { name: "다시 시도" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("로그인");
});
