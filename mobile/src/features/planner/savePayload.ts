import type { PlanDay, SavedPlan } from '../../services/backendTypes';

/**
 * The draft's choices, ready to save. Only AI text is sent: the server rebuilds every other title,
 * note and fact (names, minutes, prices, photos) from the catalogue and refuses any it did not expect.
 */
export function toSavedPlan(days: readonly PlanDay[]): SavedPlan {
  return {
    days: days.map(day => ({
      title: day.title_from_ai ? day.title : null,
      blocks: day.blocks.map(block => ({ id: block.id, note: block.note_from_ai ? block.note : null })),
    })),
  };
}

/**
 * One key per draft, reused on every Save retry so a lost answer can't save the trip twice
 * (api-contract.md, Idempotency-Key). It must be unique, not secret.
 */
export function newIdempotencyKey(): string {
  // shortcut: Math.random, because Hermes has no crypto.randomUUID; fine for a dedupe key, never use it for secrets.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
    const digit = Math.floor(Math.random() * 16);
    return (char === 'x' ? digit : 8 + (digit % 4)).toString(16); // 'y' is 8, 9, a or b: the UUID v4 variant bits
  });
}
