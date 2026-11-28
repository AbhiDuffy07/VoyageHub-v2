// Where the floating bar sits (DESIGN.md "Navigation bar"), shared by the bar and by Screen's end padding.
export const BAR_HEIGHT = 68;
const MIN_BOTTOM_GAP = 28;
const GAP_ABOVE_INSET = 8;
const CLEAR_GAP = 16;

/** Distance from the bottom of the window to the bar: 28dp, or more above a system navigation bar. */
export function tabBarBottom(insetBottom: number): number {
  return Math.max(MIN_BOTTOM_GAP, insetBottom + GAP_ABOVE_INSET);
}

/** End padding for a tab screen: the bar's top edge plus a gap, so the last item is never behind it. */
export function tabBarClearance(insetBottom: number, minimum: number): number {
  return Math.max(minimum, tabBarBottom(insetBottom) + BAR_HEIGHT + CLEAR_GAP);
}

// Horizontal layout: the bar is inset by the screen gutter and its own padding; the raised button's ring sits in the
// middle, and each side shares what is left between its idle tabs and (for the active place) a pill.
const GUTTER = 20;
const BAR_PADDING = 4;
export const RING_SIZE = 76;
export const IDLE_WIDTH = 40;
// Below this the "Explore" / "Profile" label no longer fits beside an idle tab at the default font size.
const MIN_LABELLED_PILL = 90;
// Air between the pill's end and the raised button's ring, so they never touch at large font sizes.
const PILL_GAP = 4;

/** The widest the active pill may be so it ends before the raised button's ring, and whether it has room for its label. */
export function activePillLayout(windowWidth: number): { maxWidth: number; showLabel: boolean } {
  const group = (windowWidth - GUTTER * 2 - BAR_PADDING * 2 - RING_SIZE) / 2;
  const maxWidth = Math.max(IDLE_WIDTH, group - IDLE_WIDTH - PILL_GAP);
  return { maxWidth, showLabel: maxWidth >= MIN_LABELLED_PILL };
}
