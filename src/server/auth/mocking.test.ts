import { describe, expect, it } from "vitest";
import { isAuthMockingAllowed } from "./mocking";

describe("isAuthMockingAllowed", () => {
  it.each([
    ["localhost", undefined],
    ["test.localhost", undefined],
    ["tolo.example.net", "tolo.example.net"],
    ["s3.tolo.example.net", " other.example , Tolo.Example.NET "],
  ])("allows %s with allowlist %j", (rootDomain, allowlist) => {
    expect(isAuthMockingAllowed(rootDomain, allowlist)).toBe(true);
  });

  it.each([
    ["example.com", "tolo.example.net"],
    ["eviltolo.example.net", "tolo.example.net"],
    ["localhost.example.com", undefined],
    ["tolo.example.net", undefined],
    ["tolo.example.net", ""],
    ["tolo.example.net", " , "],
  ])("refuses %s with allowlist %j", (rootDomain, allowlist) => {
    expect(isAuthMockingAllowed(rootDomain, allowlist)).toBe(false);
  });
});
