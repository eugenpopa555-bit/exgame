import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ search: vi.fn(), userId: "player-a" }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/players.functions", () => ({ searchPlayers: mocks.search, getPlayer: vi.fn(), sendFriendRequest: vi.fn(), respondFriendRequest: vi.fn(), playerSearchMeta: vi.fn(), mutualFriends: vi.fn() }));
vi.mock("@/lib/following.functions", () => ({ setPlayerFollow: vi.fn() }));
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ userId: mocks.userId }) }));
vi.mock("@/lib/i18n", () => ({ useI18n: () => ({ lang: "ro" }) }));
vi.mock("@/lib/season-provider", () => ({ useWinter: () => false }));
vi.mock("@/components/exg/FfProfile", () => ({ FfProfileDialog: () => null }));
vi.mock("@/components/exg/Img", () => ({ StoredAvatar: () => null }));
import { GlobalSearch } from "@/components/exg/GlobalSearch";

beforeEach(() => {
  localStorage.clear();
  mocks.search.mockReset().mockResolvedValue({ results: [], ffDown: false });
  mocks.userId = "player-a";
});
afterEach(cleanup);

function openSearch() {
  render(<QueryClientProvider client={new QueryClient()}><GlobalSearch /></QueryClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Caută jucători" }));
}

it("repeats a submitted ID from history after reopening and supports removing it", async () => {
  openSearch();
  fireEvent.change(screen.getByPlaceholderText("UID Free Fire sau nickname"), { target: { value: "12345678" } });
  fireEvent.click(screen.getByRole("button", { name: /^Caută$/ }));
  await waitFor(() => expect(mocks.search).toHaveBeenCalledWith({ data: { q: "12345678" } }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Caută ID 12345678" })).toBeEnabled());
  cleanup();
  openSearch();
  fireEvent.click(screen.getByRole("button", { name: "Caută ID 12345678" }));
  await waitFor(() => expect(mocks.search).toHaveBeenCalledTimes(2));
  fireEvent.click(screen.getByRole("button", { name: "Șterge ID 12345678" }));
  expect(screen.queryByRole("button", { name: "Caută ID 12345678" })).not.toBeInTheDocument();
  cleanup();
  openSearch();
  expect(screen.queryByRole("button", { name: "Caută ID 12345678" })).not.toBeInTheDocument();
});