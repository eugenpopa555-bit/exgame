import { render, fireEvent, screen, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { I18nProvider, useI18n } from "@/lib/i18n";

afterEach(cleanup);
describe("Language switching", () => {
  it("preserves the language setter so authentication subscriptions do not restart", () => {
    localStorage.setItem("exg-lang", "ro");
    const setters: unknown[] = [];
    function Consumer() {
      const { lang, setLang } = useI18n();
      setters.push(setLang);
      return <button onClick={() => setLang("ru")}>{lang}</button>;
    }
    render(<I18nProvider><Consumer /></I18nProvider>);
    const initial = setters[0];
    fireEvent.click(screen.getByRole("button", { name: "ro" }));
    expect(screen.getByRole("button", { name: "ru" })).toBeTruthy();
    expect(setters.at(-1)).toBe(initial);
  });
});