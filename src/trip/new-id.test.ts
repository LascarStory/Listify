import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { newId } from "./new-id";

afterEach(() => vi.unstubAllGlobals());

describe("newId", () => {
  it("uses the platform's generator when there is one", () => {
    expect(z.uuid().safeParse(newId()).success).toBe(true);
  });

  it("builds a valid version 4 UUID without it", () => {
    vi.stubGlobal("crypto", { getRandomValues: crypto.getRandomValues.bind(crypto) });
    const ids = new Set(Array.from({ length: 50 }, newId));
    expect(ids.size).toBe(50);
    for (const id of ids) {
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    }
  });
});
