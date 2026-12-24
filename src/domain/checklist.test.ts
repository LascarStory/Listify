import { describe, expect, it } from "vitest";

import { itemProgress, MAX_ITEM_TEXT, parseMarkdownChecklist } from "./checklist";

describe("itemProgress", () => {
  const members = ["a", "b", "c"];

  it("needs every member for an 'each' item", () => {
    expect(itemProgress("each", ["a"], members)).toEqual({ done: 1, needed: 3, complete: false });
    expect(itemProgress("each", ["a", "b", "c"], members).complete).toBe(true);
  });

  it("needs one member for a 'one' item", () => {
    expect(itemProgress("one", [], members)).toEqual({ done: 0, needed: 1, complete: false });
    expect(itemProgress("one", ["b", "c"], members)).toEqual({
      done: 1,
      needed: 1,
      complete: true,
    });
  });

  it("ignores checks from people who left and repeated checks", () => {
    expect(itemProgress("each", ["a", "a", "gone"], members).done).toBe(1);
  });

  it("is never complete in a trip with no members", () => {
    expect(itemProgress("each", [], []).complete).toBe(false);
  });
});

describe("parseMarkdownChecklist", () => {
  it("reads list lines and dates them from headings", () => {
    const markdown = [
      "# 제주 여행",
      "- 여권",
      "## 2027-01-03 첫째 날",
      "* [ ] 렌터카 픽업",
      "+ [x] 숙소 체크인",
      "그냥 메모",
      "## 기타",
      "- 선크림",
    ].join("\r\n");

    expect(parseMarkdownChecklist(markdown)).toEqual([
      { text: "여권", date: null },
      { text: "렌터카 픽업", date: "2027-01-03" },
      { text: "숙소 체크인", date: "2027-01-03" },
      { text: "선크림", date: null },
    ]);
  });

  it("ignores dates that do not exist and empty items", () => {
    expect(parseMarkdownChecklist("## 2027-02-30\n- 짐 싸기\n-   \n- ")).toEqual([
      { text: "짐 싸기", date: null },
    ]);
  });

  it("cuts overlong items", () => {
    const [item] = parseMarkdownChecklist(`- ${"가".repeat(MAX_ITEM_TEXT + 50)}`);
    expect(item?.text).toHaveLength(MAX_ITEM_TEXT);
  });
});
