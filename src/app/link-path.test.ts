import { expect, it } from "vitest";

import { linkPath } from "./link-path";

const HERE = "https://listify.example";

it.each([
  ["https://listify.example/j/abc_-1", "/j/abc_-1"],
  ["제주 여행에 초대합니다\nhttps://listify.example/r/xyz", "/r/xyz"],
  ["https://evil.example/j/abc", null],
  ["https://listify.example/account", null],
  ["https://", null],
  ["hello", null],
])("reads %j as %s", (text, path) => {
  expect(linkPath(text, HERE)).toBe(path);
});
