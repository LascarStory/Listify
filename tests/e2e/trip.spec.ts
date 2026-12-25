import { expect, test } from "@playwright/test";

import {
  addExpense,
  addItem,
  createTrip,
  inviteLink,
  joinAsGuest,
  openTab,
  signUp,
} from "./helpers";

test("two people take a trip from packing to settled", async ({ page, browser }) => {
  await signUp(page, "민지");
  await createTrip(page, "제주 2박 3일");
  await addItem(page, "여권");

  const guest = await joinAsGuest(browser, await inviteLink(page), "준호");
  await expect(guest.getByRole("checkbox", { name: "여권" })).toBeVisible();

  // A tick on one screen shows up on the other without a reload.
  await guest.getByRole("checkbox", { name: "여권" }).check();
  await expect(page.getByText("1/2명")).toBeVisible();

  await addExpense(page, "숙소", "100000");
  await openTab(guest, "비용");
  await expect(guest.getByText("숙소")).toBeVisible();
  await expect(guest.getByText("민지 결제 · 2명이 나눔")).toBeVisible();

  // The guest owes half and says they sent it.
  await openTab(guest, "정산");
  await expect(guest.getByText("준호 (나) → 민지")).toBeVisible();
  await expect(guest.getByText("₩50,000").first()).toBeVisible();
  await guest.getByRole("button", { name: "보냈어요" }).click();
  await expect(guest.getByText("확인 대기")).toBeVisible();
  await expect(guest.getByText("모두 정산했습니다.")).toBeVisible();

  // The organiser confirms the money arrived.
  await openTab(page, "정산");
  await page.getByRole("button", { name: "받았어요" }).click();
  await expect(page.getByText("확인됨")).toBeVisible();
  await expect(guest.getByText("확인됨")).toBeVisible();

  await openTab(page, "모임");
  await expect(page.getByText("준호 님이 참여했습니다")).toBeVisible();
  await expect(page.getByText("민지 (나) 님이 ‘숙소’ 비용을 등록했습니다")).toBeVisible();
});

test("an uneven split still adds up, and can be edited", async ({ page, browser }) => {
  await signUp(page, "민지");
  await createTrip(page, "속초");
  const link = await inviteLink(page);
  await joinAsGuest(browser, link, "준호");
  const third = await joinAsGuest(browser, link, "서연");

  await expect(page.getByText("3명")).toBeVisible();
  await addExpense(page, "저녁", "10000");

  await openTab(page, "정산");
  // 10,000 between three: 3,334 + 3,333 + 3,333. The organiser paid, so gets back 6,666.
  await expect(page.getByText("₩6,666 받을 돈")).toBeVisible();
  await expect(page.getByText("₩3,333").first()).toBeVisible();

  // Change it to exact amounts.
  await openTab(page, "비용");
  await page.getByRole("button", { name: "저녁 수정" }).click();
  const dialog = page.getByRole("dialog", { name: "비용 수정" });
  await dialog.getByText("금액 지정").click();
  await dialog.getByLabel("준호의 금액").fill("7000");
  await dialog.getByRole("button", { name: "저장" }).click();
  await expect(dialog.getByText("나눈 금액의 합이 전체 금액과 같아야 합니다.")).toBeVisible();
  await expect(dialog.getByText("남은 금액 ₩3,000")).toBeVisible();
  await dialog.getByLabel("서연의 금액").fill("3000");
  await dialog.getByRole("button", { name: "저장" }).click();
  await expect(dialog).toBeHidden();

  await openTab(third, "정산");
  await expect(third.getByText("서연 (나) → 민지")).toBeVisible();
  await expect(third.getByText("₩3,000 보낼 돈")).toBeVisible();
});

test("a tick made offline is saved once the connection returns", async ({ page, browser }) => {
  await signUp(page, "민지");
  await createTrip(page, "부산");
  await addItem(page, "충전기");
  const guest = await joinAsGuest(browser, await inviteLink(page), "준호");

  await guest.context().setOffline(true);
  await guest.getByRole("checkbox", { name: "충전기" }).check();
  await expect(
    guest.getByRole("status").filter({ hasText: "오프라인: 1건 저장 대기" }),
  ).toBeVisible();
  await expect(page.getByText("0/2명")).toBeVisible();

  await guest.context().setOffline(false);
  await expect(guest.getByRole("status").filter({ hasText: "모두 저장됨" })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByText("1/2명")).toBeVisible();
});

test("pasting a list adds dated items in one go", async ({ page }) => {
  await signUp(page, "민지");
  await createTrip(page, "강릉");
  await page.getByRole("button", { name: "여러 개 한 번에 추가" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("목록 붙여넣기").fill("- 수영복\n## 2027-01-04\n- 서핑 예약\n- 회 먹기");
  await expect(dialog.getByText("추가할 항목 3개")).toBeVisible();
  await dialog.getByRole("checkbox", { name: /회 먹기/ }).uncheck();
  await dialog.getByRole("button", { name: "2개 추가" }).click();

  await expect(page.getByRole("checkbox", { name: "수영복" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /1월 4일/ })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "회 먹기" })).toHaveCount(0);
  await expect(page.getByText("모두 끝난 항목 0/2개")).toBeVisible();
});

test("a shared task is done once one person does it", async ({ page, browser }) => {
  await signUp(page, "민지");
  await createTrip(page, "경주");
  await addItem(page, "렌터카 예약");

  await page.getByRole("button", { name: "렌터카 예약 수정" }).click();
  const dialog = page.getByRole("dialog", { name: "항목 수정" });
  await dialog.getByText("한 명만").click();
  await dialog.getByLabel("담당").selectOption({ label: "민지 (나)" });
  await dialog.getByRole("button", { name: "저장" }).click();
  await expect(page.getByText("민지 (나) 담당")).toBeVisible();

  const guest = await joinAsGuest(browser, await inviteLink(page), "준호");
  await page.getByRole("checkbox", { name: "렌터카 예약" }).check();
  await expect(guest.getByText("민지 완료")).toBeVisible();
  await expect(guest.getByRole("checkbox", { name: "렌터카 예약" })).toBeDisabled();
  await expect(guest.getByText("모두 끝난 항목 1/1개")).toBeVisible();
});
