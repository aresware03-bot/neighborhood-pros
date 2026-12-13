/** Shared member-side transition guard (used by app + tests). Mirrors
 *  member_can_transition() in SQL (migration 0003). */
const ALLOWED: Array<[string, string]> = [
  ["Assigned", "Accepted"],
  ["Accepted", "On the Way"],
  ["On the Way", "Arrived"],
  ["Arrived", "In Progress"],
  ["In Progress", "Completed"],
  ["In Progress", "Needs Assistance"],
  ["Accepted", "Needs Assistance"],
  ["On the Way", "Unable to Complete"],
  ["Arrived", "Unable to Complete"],
  ["In Progress", "Unable to Complete"],
];

export function memberCanTransition(oldStatus: string, newStatus: string): boolean {
  return ALLOWED.some(([a, b]) => a === oldStatus && b === newStatus);
}
