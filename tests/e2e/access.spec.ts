import { expect, test } from "@playwright/test";

import { addItem, createTrip, inviteLink, joinAsGuest, openTab, signUp } from "./helpers";

test("only members can see a trip", async ({ page, browser }) => {
  await signUp(page, "민지");
  await createTrip(page, "비밀 여행");
  await addItem(page, "선물");
  const tripUrl = page.url();
  const tripId = tripUrl.split("/t/")[1]!;

  const stranger = await (await browser.newContext({ locale: "ko-KR" })).newPage();
  await stranger.goto(tripUrl);
  await expect(stranger.getByRole("heading", { name: "초대 링크가 필요합니다" })).toBeVisible();
  await expect(stranger.getByText("선물")).toHaveCount(0);

  for (const path of ["snapshot", "events", "export"]) {
    expect((await stranger.request.get(`/api/trips/${tripId}/${path}`)).status()).toBe(401);
  }
  const command = await stranger.request.post(`/api/trips/${tripId}/commands`, {
    data: { id: crypto.randomUUID(), command: { type: "trip.delete" } },
  });
  expect(command.status()).toBe(401);
  expect((await stranger.request.get("/api/trips/not-a-trip/snapshot")).status()).toBe(404);
});

test("a member cannot do what only the organiser may", async ({ page, browser }) => {
  await signUp(page, "민지");
  await createTrip(page, "권한 확인");
  const tripId = page.url().split("/t/")[1]!;
  const guest = await joinAsGuest(browser, await inviteLink(page), "준호");

  await openTab(guest, "모임");
  await expect(guest.getByText("초대 링크는 모임을 만든 민지 님에게 요청하세요.")).toBeVisible();
  await expect(guest.getByRole("heading", { name: "모임 설정" })).toHaveCount(0);

  // The server refuses even if the request is made by hand.
  const send = (command: object, headers?: Record<string, string>) =>
    guest.request.post(`/api/trips/${tripId}/commands`, {
      data: { id: crypto.randomUUID(), command },
      ...(headers ? { headers } : {}),
    });
  expect((await send({ type: "trip.delete" })).status()).toBe(403);
  expect((await send({ type: "link.rotate" })).status()).toBe(403);
  expect((await send({ type: "no.such.command" })).status()).toBe(400);

  // A request arriving from another site is refused before anything else.
  const check = { type: "trip.update", details: { name: "x", startDate: null, endDate: null } };
  expect((await send(check, { Origin: "https://evil.example" })).status()).toBe(403);
  expect((await send(check, { "Sec-Fetch-Site": "cross-site" })).status()).toBe(403);
});

test("the organiser can remove a member and replace the invite link", async ({ page, browser }) => {
  await signUp(page, "민지");
  await createTrip(page, "정리");
  const link = await inviteLink(page);
  const guest = await joinAsGuest(browser, link, "준호");

  await openTab(page, "모임");
  await page.getByRole("button", { name: "준호 제외" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "제외", exact: true }).click();
  await expect(guest.getByRole("heading", { name: "이 모임에서 나왔습니다" })).toBeVisible();

  await page.getByRole("button", { name: "링크 새로 만들기" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "링크 새로 만들기" }).click();
  await expect(page.getByLabel("초대 링크")).not.toHaveValue(link);

  const response = await guest.goto(link);
  expect(response?.status()).toBe(404);
});

test("a guest can continue on another device with a one-time link", async ({ page, browser }) => {
  await signUp(page, "민지");
  await createTrip(page, "기기 이동");
  const guest = await joinAsGuest(browser, await inviteLink(page), "준호");

  await openTab(guest, "모임");
  await guest.getByRole("button", { name: "이어 쓰기 링크 만들기" }).click();
  const link = await guest.getByLabel("이어 쓰기 링크").inputValue();

  const phone = await (await browser.newContext({ locale: "ko-KR" })).newPage();
  await phone.goto(link);
  await phone.getByRole("button", { name: "이 기기에서 계속하기" }).click();
  await openTab(phone, "모임");
  await expect(phone.getByText("준호 (나)", { exact: true })).toBeVisible();

  // Used once: a second visit is refused.
  const other = await (await browser.newContext({ locale: "ko-KR" })).newPage();
  await other.goto(link);
  await expect(other.getByRole("heading", { name: "링크를 쓸 수 없습니다" })).toBeVisible();
});

test("two people cannot take the same nickname", async ({ page, browser }) => {
  await signUp(page, "민지");
  await createTrip(page, "닉네임");
  const link = await inviteLink(page);

  const visitor = await (await browser.newContext({ locale: "ko-KR" })).newPage();
  await visitor.goto(link);
  await visitor.getByLabel("닉네임").fill("민지");
  await visitor.getByRole("button", { name: "참여하기" }).click();
  await expect(
    visitor.getByText("이미 쓰고 있는 닉네임입니다. 다른 닉네임을 입력해 주세요."),
  ).toBeVisible();
});

test("the organiser can delete the trip", async ({ page }) => {
  await signUp(page, "민지");
  await createTrip(page, "취소된 여행");
  await openTab(page, "모임");
  await page.getByRole("button", { name: "모임 삭제" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "모임 삭제" }).click();
  await expect(page.getByRole("heading", { name: "모임이 삭제되었습니다" })).toBeVisible();

  await page.getByRole("link", { name: "처음으로" }).click();
  await expect(page.getByText("아직 모임이 없습니다.")).toBeVisible();
});

test("logging in with the wrong password explains what happened", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("이메일").fill("nobody@example.com");
  await page.getByLabel("비밀번호", { exact: true }).fill("wrong password");
  await page.getByRole("button", { name: "로그인" }).click();
  await expect(page.getByText("이메일 또는 비밀번호가 맞지 않습니다.")).toBeVisible();
  // Only the password has to be typed again.
  await expect(page.getByLabel("이메일")).toHaveValue("nobody@example.com");
});
