import { describe, expect, it } from "vitest";
import { redactSecrets } from "./redact";

describe("redactSecrets", () => {
  it("replaces every secret, longest first", () => {
    expect(
      redactSecrets("password=abc123 and prefix=abc", [
        "abc",
        "abc123",
        null,
        "",
      ]),
    ).toBe("password=[redacted] and prefix=[redacted]");
  });

  it("leaves the message unchanged without secrets", () => {
    expect(redactSecrets("invalid_credential", [null, ""])).toBe(
      "invalid_credential",
    );
  });
});
