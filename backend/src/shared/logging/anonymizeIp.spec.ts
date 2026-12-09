import { describe, expect, it } from "vitest";
import { anonymizeIp } from "@shared/logging/anonymizeIp";

describe("anonymizeIp", () => {
  it("zeroes the last IPv4 octet", () => {
    expect(anonymizeIp("203.0.113.57")).toBe("203.0.113.0");
  });

  it("treats IPv4-mapped IPv6 as IPv4", () => {
    expect(anonymizeIp("::ffff:127.0.0.1")).toBe("127.0.0.0");
  });

  it("keeps only the first three IPv6 groups", () => {
    expect(anonymizeIp("2001:db8:85a3:8d3:1319:8a2e:370:7348")).toBe("2001:db8:85a3::");
    expect(anonymizeIp("2001:db8::1")).toBe("2001:db8:0::");
    expect(anonymizeIp("::1")).toBe("0:0:0::");
  });

  it("never returns a non-IP value as is", () => {
    expect(anonymizeIp("1.2.3.4, 5.6.7.8")).toBe("invalid");
    expect(anonymizeIp("<script>")).toBe("invalid");
    expect(anonymizeIp(42)).toBe("invalid");
  });

  it("returns undefined when there is no IP", () => {
    expect(anonymizeIp(undefined)).toBeUndefined();
    expect(anonymizeIp("")).toBeUndefined();
  });
});
