/** "1 job" / "2 jobs" for appointment and receipt email copy. */
export function formatJobCountLabel(count: number): string {
  return count === 1 ? '1 job' : `${count} jobs`;
}
