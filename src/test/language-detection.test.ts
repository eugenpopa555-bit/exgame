import { describe, expect, it } from "vitest";
import { detectPhoneLanguage } from "@/lib/i18n";

describe("phone language detection", () => {
  it("uses Russian when the phone prefers Russian", () => {
    expect(detectPhoneLanguage(["en-US", "ru-RU", "ru"])).toBe("ru");
  });

  it("uses Romanian when the phone prefers Romanian", () => {
    expect(detectPhoneLanguage(["ro-MD", "en-US"])).toBe("ro");
  });

  it("uses Romanian for unsupported phone languages", () => {
    expect(detectPhoneLanguage(["en-US", "fr-FR"])).toBe("ro");
  });
});
