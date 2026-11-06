import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
vi.mock("@/lib/i18n", () => ({ useI18n: () => ({ lang: "ro", t: (key: string) => key }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import { AvatarCatalog } from "@/components/exg/AvatarCatalog";

afterEach(cleanup);
describe("catalog actions", () => {
  it("equips the last extracted portrait with one tap and closes after saving", async () => {
    const equip = vi.fn().mockResolvedValue(undefined);
    const close = vi.fn();
    render(<AvatarCatalog open onOpenChange={close} current="default-avatar:female" onEquip={equip} onUpload={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Avatar 165" }));
    await waitFor(() => expect(equip).toHaveBeenCalledWith("catalog-avatar:avatar-7-6-4"));
    await waitFor(() => expect(close).toHaveBeenCalledWith(false));
  });
  it("keeps the picker open when the saved avatar cannot be updated", async () => {
    const close = vi.fn();
    const equip = vi.fn().mockRejectedValue(new Error("denied"));
    render(<AvatarCatalog open onOpenChange={close} current={null} onEquip={equip} onUpload={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Avatar 3" }));
    await waitFor(() => expect(equip).toHaveBeenCalledWith("catalog-avatar:avatar-1-1-2"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Avatar 3" })).toBeEnabled());
    expect(close).not.toHaveBeenCalled();
  });
});