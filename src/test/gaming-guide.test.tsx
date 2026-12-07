import React from "react";
import { cleanup, fireEvent, render as mount, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { gamingGuideKey, needsGamingGuide } from "@/lib/gaming-guide";

vi.mock("@/hooks/use-wheel-winners", () => ({ useWheelWinners: () => ({ q: { isPending: false, isError: false, data: { winners: [] }, refetch: vi.fn() }, unseen: 0, markSeen: vi.fn() }) }));
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ userId: "player-a" }) }));
vi.mock("@/lib/i18n", () => ({ useI18n: () => ({ lang: "ro" }) }));
vi.mock("@/components/exg/FfProfile", () => ({ useFfProfile: () => ({ open: vi.fn(), node: null }) }));
vi.mock("@/components/exg/Img", () => ({ StoredAvatar: () => null }));
import { WheelWinners } from "@/components/exg/WheelWinners";

// The winners list hosts the prize wallet, which lives under the app-wide query provider.
const render = (node: React.ReactElement) => mount(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>);

beforeEach(() => localStorage.clear());
afterEach(cleanup);

it("requires opening and X closing before completing catalog guidance", () => {
  render(<WheelWinners guided />);
  expect(needsGamingGuide(true, false, false)).toBe(true);
  expect(document.body.style.overflow).toBe("hidden");
  fireEvent.click(screen.getByRole("button", { name: "Câștigători" }));
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(screen.getByRole("switch")).not.toBeChecked();
  expect(screen.getByRole("button", { name: "Închide câștigătorii" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Continuă" }));
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Închide câștigătorii" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(document.body.style.overflow).not.toBe("hidden");
  expect(needsGamingGuide(true, false, true)).toBe(false);
  expect(localStorage.getItem(gamingGuideKey("player-a"))).toBe("1");
  cleanup();
  render(<WheelWinners guided />);
  expect(document.body.style.overflow).not.toBe("hidden");
});

it("repeats guidance next visit only when explicitly enabled, scoped to the account", () => {
  render(<WheelWinners guided />);
  fireEvent.click(screen.getByRole("button", { name: "Câștigători" }));
  fireEvent.click(screen.getByRole("switch"));
  expect(localStorage.getItem(gamingGuideKey("player-a"))).toBe("0");
  expect(localStorage.getItem(gamingGuideKey("player-b"))).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Continuă" }));
  fireEvent.click(screen.getByRole("button", { name: "Închide câștigătorii" }));
  cleanup();
  render(<WheelWinners guided />);
  expect(document.body.style.overflow).toBe("hidden");
  fireEvent.click(screen.getByRole("button", { name: "Câștigători" }));
  expect(screen.getByRole("switch")).toBeChecked();
  fireEvent.click(screen.getByRole("switch"));
  fireEvent.click(screen.getByRole("button", { name: "Continuă" }));
  fireEvent.click(screen.getByRole("button", { name: "Închide câștigătorii" }));
  cleanup();
  render(<WheelWinners guided />);
  expect(document.body.style.overflow).not.toBe("hidden");
});

it("guides every new visit without opt-out, but not the wheel detail page", () => {
  expect(needsGamingGuide(true, false, false)).toBe(true);
  expect(needsGamingGuide(false, false, false)).toBe(false);
  expect(needsGamingGuide(true, true, false)).toBe(false);
});
it("tapping anywhere on the dimmed screen opens the winners, then closes them on the last step", () => {
  render(<WheelWinners guided />);
  const shade = () => Array.from(document.querySelectorAll<HTMLElement>(".gaming-guide-shade")).at(-1)!;
  fireEvent.click(shade());
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Continuă" }));
  fireEvent.click(shade());
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(localStorage.getItem(gamingGuideKey("player-a"))).toBe("1");
});
