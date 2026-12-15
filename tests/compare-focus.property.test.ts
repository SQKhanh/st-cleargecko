import type { KeyboardEvent } from "react";
import { expect, it, vi } from "vitest";
import { dismissComparison, focusComparison } from "@/components/compare-focus";

it("leaves Escape to editors and IME, and never takes unrelated keys", () => {
  const editable = ["input", "textarea", "select", "[contenteditable]", '[role="textbox"]'];
  for (const target of [...editable, "a", "button", "h3"]) {
    for (const key of ["Enter", " ", "Tab", "Escape", "e"]) {
      for (const defaultPrevented of [false, true]) for (const isComposing of [false, true]) {
        const event = {
          key, defaultPrevented, nativeEvent: { isComposing },
          target: { closest: (query: string) => query.split(/,\s*/).includes(target) ? {} : null },
        } as unknown as KeyboardEvent<HTMLElement>;
        expect(dismissComparison(event)).toBe(
          key === "Escape" && !isComposing && !defaultPrevented && !editable.includes(target),
        );
      }
    }
  }
});

it("does not focus removed results or scroll a detached trigger", () => {
  const focus = vi.fn();
  const scrollIntoView = vi.fn();
  const node = { focus, scrollIntoView, isConnected: false };
  focusComparison(null);
  focusComparison(node as unknown as HTMLElement);
  expect(focus).not.toHaveBeenCalled();
  expect(scrollIntoView).not.toHaveBeenCalled();
  node.isConnected = true;
  focusComparison(node as unknown as HTMLElement);
  expect(focus).toHaveBeenCalledTimes(1);
  expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  expect(scrollIntoView).toHaveBeenCalledWith({ block: "center", inline: "nearest" });
});
