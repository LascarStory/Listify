import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

import {
  addExpense,
  addItem,
  createTrip,
  inviteLink,
  joinAsGuest,
  openTab,
  PASSWORD,
  signUp,
} from "./helpers";

test("a schedule is shared, sorted by time, and survives a reload on its own tab", async ({
  page,
  browser,
}) => {
  await signUp(page, "민지");
  await createTrip(page, "제주 일정");
  const guest = await joinAsGuest(browser, await inviteLink(page), "준호");

  await openTab(page, "일정");
  await expect(page.getByRole("heading", { name: /3일차/ })).toBeVisible();
  const add = async (title: string, time: string, place = "") => {
    await page.getByRole("button", { name: "일정 추가", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "일정 추가" });
    await dialog.getByLabel("무엇을 하나요?").fill(title);
    await dialog.getByLabel(/시간/).fill(time);
    await dialog.getByLabel(/장소/).fill(place);
    await dialog.getByRole("button", { name: "저장" }).click();
    await expect(dialog).toBeHidden();
  };
  await add("저녁 식사", "18:30");
  await add("렌터카 인수", "14:30", "제주공항");

  await openTab(guest, "일정");
  await expect(guest.getByRole("listitem")).toHaveText([/14:30.*렌터카 인수/, /18:30.*저녁 식사/]);
  await expect(guest.getByRole("link", { name: /제주공항/ })).toHaveAttribute(
    "href",
    /map\.kakao\.com/,
  );
  await guest.reload();
  await expect(guest.getByRole("tab", { name: "일정" })).toHaveAttribute("aria-selected", "true");

  await page.getByRole("button", { name: "저녁 식사 수정" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "삭제" }).click();
  const confirm = page.getByRole("dialog", { name: "‘저녁 식사’ 일정을 삭제할까요?" });
  await confirm.getByRole("button", { name: "삭제" }).click();
  await expect(guest.getByText("저녁 식사")).toHaveCount(0);
});

test("everyone can see how an expense was split, but not change it", async ({ page, browser }) => {
  await signUp(page, "민지");
  await createTrip(page, "비용 확인");
  const guest = await joinAsGuest(browser, await inviteLink(page), "준호");
  await addExpense(page, "숙소", "100000");

  await openTab(guest, "비용");
  await expect(guest.getByRole("button", { name: "숙소 수정" })).toHaveCount(0);
  await guest.getByRole("button", { name: /숙소/ }).click();
  const detail = guest.getByRole("dialog", { name: "숙소" });
  await expect(detail.getByRole("listitem")).toHaveText([/민지.*₩50,000/, /준호.*₩50,000/]);
  await detail.getByRole("button", { name: "닫기" }).click();

  await openTab(guest, "모임");
  const download = guest.waitForEvent("download");
  await guest.getByRole("link", { name: /비용 내려받기/ }).click();
  const file = await readFile(await (await download).path(), "utf8");
  expect(file).toContain("숙소,민지,100000,50000,50000");
});

test("dragging out of a dialog keeps it open; pressing outside closes it", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "A mouse is needed to drag a selection");
  await signUp(page, "민지");
  await createTrip(page, "끌기");
  await openTab(page, "비용");
  await page.getByRole("button", { name: "비용 추가" }).click();
  const dialog = page.getByRole("dialog");
  const field = dialog.getByLabel("내용");
  await field.fill("숙소 예약");

  const box = (await field.boundingBox())!;
  await page.mouse.move(box.x + 80, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(5, box.y + 10, { steps: 4 });
  await page.mouse.up();
  await expect(field).toHaveValue("숙소 예약");

  await page.mouse.click(5, 5);
  await expect(dialog).toBeHidden();
});

test("only-mine hides what I finished, and the item says who is left", async ({
  page,
  browser,
}) => {
  await signUp(page, "민지");
  await createTrip(page, "내 할 일");
  await addItem(page, "여권");
  await addItem(page, "충전기");
  await joinAsGuest(browser, await inviteLink(page), "준호");
  await page.getByRole("checkbox", { name: "여권" }).check();
  await page.getByRole("checkbox", { name: "내 할 일만" }).check();
  await expect(page.getByRole("checkbox", { name: "여권" })).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: "충전기" })).toBeVisible();

  await page.getByRole("checkbox", { name: "내 할 일만" }).uncheck();
  await page.getByRole("button", { name: "여권 수정" }).click();
  await expect(page.getByRole("dialog").getByRole("definition")).toHaveText(["민지 (나)", "준호"]);
});

test("a guest finds their trips on the front page, and can leave one", async ({
  page,
  browser,
}) => {
  await signUp(page, "민지");
  await createTrip(page, "다시 찾기");
  const guest = await joinAsGuest(browser, await inviteLink(page), "준호");

  await guest.goto("/");
  await expect(guest.getByRole("heading", { name: "참여 중인 모임" })).toBeVisible();
  await guest.getByRole("link", { name: /다시 찾기/ }).click();
  await openTab(guest, "모임");
  await guest.getByRole("button", { name: "모임 나가기" }).click();
  await guest.getByRole("dialog").getByRole("button", { name: "모임 나가기" }).click();
  await expect(guest.getByRole("heading", { name: "이 모임에서 나왔습니다" })).toBeVisible();
  await openTab(page, "모임");
  await expect(page.getByText("준호 님이 모임에서 나갔습니다")).toBeVisible();
});

test("when the login ends, the trip asks to log in again and comes back", async ({
  page,
  context,
}) => {
  const email = await signUp(page, "민지");
  await createTrip(page, "로그인 만료");
  // Typed first: once the cookies are gone, any background refresh may show the
  // "log in again" screen, and the form with it would be gone.
  await page.getByLabel("새 항목").fill("남아야 하는 항목");
  await context.clearCookies();
  await page.getByRole("button", { name: "추가", exact: true }).click();
  await expect(page.getByRole("heading", { name: "다시 로그인해 주세요" })).toBeVisible();

  await page.getByRole("link", { name: "로그인" }).click();
  await page.getByLabel("이메일").fill(email);
  await page.getByLabel("비밀번호", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  // The change made in between is still there, and reaches the server.
  await expect(page.getByRole("checkbox", { name: "남아야 하는 항목" })).toBeVisible();
  await expect(page.getByText("모두 저장됨")).toBeVisible();
});

test("a login link cannot send people to another site", async ({ page, context }) => {
  const email = await signUp(page, "민지");
  await context.clearCookies();
  await page.goto("/login?next=//evil.example/t/x");
  await page.getByLabel("이메일").fill(email);
  await page.getByLabel("비밀번호", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  await expect(page.getByRole("heading", { name: "내 모임" })).toBeVisible();
});

test("an account can change its password and be deleted", async ({ page }) => {
  const email = await signUp(page, "민지");
  await createTrip(page, "사라질 모임");
  const tripUrl = page.url();
  await page.goto("/account");
  await page.getByLabel("지금 비밀번호").fill(PASSWORD);
  await page.getByLabel("새 비밀번호").fill("another long secret");
  await page.getByRole("button", { name: "비밀번호 바꾸기" }).click();
  await expect(page.getByText("비밀번호를 바꿨습니다.")).toBeVisible();

  await page.getByRole("button", { name: "계정 삭제" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("비밀번호", { exact: true }).fill(PASSWORD);
  await dialog.getByRole("button", { name: "계정 삭제" }).click();
  await expect(dialog.getByText("비밀번호가 맞지 않습니다.")).toBeVisible();
  await dialog.getByLabel("비밀번호", { exact: true }).fill("another long secret");
  await dialog.getByRole("button", { name: "계정 삭제" }).click();
  await expect(page.getByRole("link", { name: "모임 만들기" })).toBeVisible();

  await page.goto(tripUrl);
  await expect(page.getByRole("heading", { name: "초대 링크가 필요합니다" })).toBeVisible();
  await page.goto("/login");
  await page.getByLabel("이메일").fill(email);
  await page.getByLabel("비밀번호", { exact: true }).fill("another long secret");
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  await expect(page.getByText("이메일 또는 비밀번호가 맞지 않습니다.")).toBeVisible();
});

test("a rejected trip form keeps what was typed", async ({ page }) => {
  await signUp(page, "민지");
  await page.getByLabel("모임 이름").fill("거꾸로 여행");
  await page.getByLabel(/시작일/).fill("2027-01-05");
  await page.getByLabel(/종료일/).fill("2027-01-03");
  await page.getByLabel("통화").selectOption("JPY");
  await page.getByRole("button", { name: "모임 만들기" }).click();
  await expect(page.getByText(/종료일이 시작일보다/)).toBeVisible();
  await expect(page.getByLabel("모임 이름")).toHaveValue("거꾸로 여행");
  await expect(page.getByLabel(/시작일/)).toHaveValue("2027-01-05");
  await expect(page.getByLabel("통화")).toHaveValue("JPY");
});

test("an invite link previews the trip it is for", async ({ page, request }) => {
  await signUp(page, "민지");
  await createTrip(page, "미리보기 여행");
  await expect(page).toHaveTitle("미리보기 여행 · Listify");
  const html = await (
    await request.get(await inviteLink(page), { headers: { "accept-language": "ko" } })
  ).text();
  expect(html).toContain('property="og:title" content="미리보기 여행에 참여"');
  expect(html).toMatch(/property="og:image" content="http[^"]+\/og\.png"/);
  expect(html).toContain("noindex");

  const manifest = (await (await request.get("/manifest.webmanifest")).json()) as {
    icons: { src: string }[];
    screenshots: { src: string }[];
  };
  for (const { src } of [...manifest.icons, ...manifest.screenshots]) {
    expect((await request.get(src)).status()).toBe(200);
  }
});

test("the browser accepts the site as an installable app", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium reports whether a page can be installed");
  await page.goto("/");
  const session = await page.context().newCDPSession(page);
  const { errors } = await session.send("Page.getAppManifest");
  expect(errors).toEqual([]);
  const { installabilityErrors } = await session.send("Page.getInstallabilityErrors");
  // Tests run in private windows, which is the one reason left not to install.
  expect(installabilityErrors.filter((e) => e.errorId !== "in-incognito")).toEqual([]);
});

test("the install button uses the browser's offer, or explains what to do", async ({ page }) => {
  await page.goto("/");
  const button = page.getByRole("button", { name: "앱으로 설치" });
  await button.click();
  await expect(page.getByRole("dialog", { name: "앱으로 설치" })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.evaluate(() => {
    const offer = Object.assign(new Event("beforeinstallprompt"), {
      prompt: () => {
        document.title = "asked";
        return Promise.resolve({ outcome: "accepted" });
      },
    });
    window.dispatchEvent(offer);
  });
  await button.click();
  await expect(page).toHaveTitle("asked");
});

test("a guest can continue in the installed app by pasting a link", async ({ page, browser }) => {
  await signUp(page, "민지");
  await createTrip(page, "설치한 앱");
  const link = await inviteLink(page);

  const app = await (await browser.newContext({ locale: "ko-KR" })).newPage();
  // Stand in for a browser running the site as an installed app.
  await app.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (query) =>
      real(query === "(display-mode: standalone)" ? "(min-width: 0px)" : query);
  });
  await app.goto("/");
  await expect(app.getByRole("button", { name: "앱으로 설치" })).toHaveCount(0);
  await app.getByLabel("받은 링크로 열기").fill("https://evil.example/j/abc");
  await app.getByRole("button", { name: "열기" }).click();
  await expect(app.getByText("이 서비스의 초대 링크나 이어 쓰기 링크가 아닙니다.")).toBeVisible();
  await app.getByLabel("받은 링크로 열기").fill(`같이 가요 ${link}`);
  await app.getByRole("button", { name: "열기" }).click();
  await expect(app.getByRole("heading", { name: "설치한 앱에 참여" })).toBeVisible();
});
