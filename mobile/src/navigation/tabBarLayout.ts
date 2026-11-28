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
