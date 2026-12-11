import { describe, expect, it, vi } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { SwipeReplyRow } from "@/components/exg/ChatMedia";

// The test browser has no pointer events of its own: a mouse event carrying the pointer id stands in.
class TestPointerEvent extends MouseEvent {
  pointerId: number; pointerType = "touch";
  constructor(type: string, init: PointerEventInit = {}) { super(type, init); this.pointerId = init.pointerId ?? 0; }
}
vi.stubGlobal("PointerEvent", TestPointerEvent);

function drag(el: Element, dx: number) {
  fireEvent.pointerDown(el, { pointerId: 1, clientX: 100, clientY: 100, button: 0 });
  fireEvent.pointerMove(el, { pointerId: 1, clientX: 100 + dx / 2, clientY: 101 });
  fireEvent.pointerMove(el, { pointerId: 1, clientX: 100 + dx, clientY: 102 });
  fireEvent.pointerUp(el, { pointerId: 1, clientX: 100 + dx, clientY: 102 });
}

describe("swiping a chat message", () => {
  it("their message: a drag to the right starts a reply, to the left does not", () => {
    const onReply = vi.fn();
    const { container } = render(<SwipeReplyRow mine={false} onReply={onReply}><p>salut</p></SwipeReplyRow>);
    const row = container.querySelector(".chat-row")!;
    drag(row, -90);
    expect(onReply).not.toHaveBeenCalled();
    drag(row, 90);
    expect(onReply).toHaveBeenCalledTimes(1);
  });

  it("my message: a drag to the left starts a reply, to the right does not", () => {
    const onReply = vi.fn();
    const { container } = render(<SwipeReplyRow mine onReply={onReply}><p>salut</p></SwipeReplyRow>);
    const row = container.querySelector(".chat-row")!;
    drag(row, 90);
    expect(onReply).not.toHaveBeenCalled();
    drag(row, -90);
    expect(onReply).toHaveBeenCalledTimes(1);
  });
});
