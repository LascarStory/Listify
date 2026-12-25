import { describe, expect, it } from "vitest";

import { buildContentSecurityPolicy } from "./csp";

describe("buildContentSecurityPolicy", () => {
  it("allows no unsafe sources in production", () => {
    const policy = buildContentSecurityPolicy("abc", false);
    expect(policy).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic';");
    expect(policy).toContain("style-src 'self' 'nonce-abc';");
    expect(policy).not.toContain("unsafe-");
  });

  it("lets the offline worker load from this site only", () => {
    expect(buildContentSecurityPolicy("abc", false)).toContain("worker-src 'self';");
  });

  it("allows what hot reloading needs in development", () => {
    const policy = buildContentSecurityPolicy("abc", true);
    expect(policy).toContain("'unsafe-eval'");
    expect(policy).toContain("style-src 'self' 'unsafe-inline'");
  });
});
