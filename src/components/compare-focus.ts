import type { KeyboardEvent } from "react";

// The comparison is an inline disclosure, not a focus trap. Only explicit
// keyboard/assistive activation enters it, never a deep link or a late result.
export function focusComparison(target: HTMLElement | null) {
  if (!target?.isConnected) return;
  target.focus({ preventScroll: true });
  // Keep the focus indicator clear of the mobile sticky header after reflow.
  target.scrollIntoView({ block: "center", inline: "nearest" });
}

export function dismissComparison(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing) return false;
  return !(event.target as Element).closest('input, textarea, select, [contenteditable], [role="textbox"]');
}
