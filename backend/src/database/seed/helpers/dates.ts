/**
 * Helper to compute deterministic relative dates relative to a base date
 */
export function relativeDate(daysOffset: number, hoursOffset = 0, baseDate = new Date()): Date {
  const d = new Date(baseDate.getTime());
  d.setDate(d.getDate() + daysOffset);
  d.setHours(d.getHours() + hoursOffset);
  return d;
}

export function formatDateString(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
