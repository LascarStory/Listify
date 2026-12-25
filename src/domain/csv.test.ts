import { expect, it } from "vitest";

import { toCsv } from "./csv";

it("quotes what needs quoting and leaves the rest", () => {
  expect(toCsv([["숙소", 12000, null, 'a "b", c', "two\nlines"]])).toBe(
    '숙소,12000,,"a ""b"", c","two\nlines"\r\n',
  );
});

it("stops text from running as a formula, but keeps negative numbers", () => {
  expect(toCsv([["=1+1", "+82", "-x", "@me", -5]])).toBe("'=1+1,'+82,'-x,'@me,-5\r\n");
});
