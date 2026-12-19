// Pure admission calculation. Caller must persist reservations atomically before launch.
// All amounts use one operator-defined unit, never inferred dollar costs.
export type Reservation = { attempt: string; ceiling: number; measured?: number }
function units(n: number) {
  if (!Number.isSafeInteger(n) || n < 0) throw new Error('Invalid budget units')
  return BigInt(n)
}
export function admitAttempt(limit: number, prior: readonly Reservation[], next: Reservation) {
  let remaining = units(limit)
  const ids = new Set<string>()
  for (const row of [...prior, next]) {
    if (typeof row.attempt !== 'string' || !row.attempt.trim() || ids.has(row.attempt)) throw new Error('Missing or duplicate attempt identity')
    ids.add(row.attempt)
    const ceiling = units(row.ceiling)
    if (!ceiling) throw new Error('Missing enforceable ceiling')
    const debit = row.measured === undefined ? ceiling : units(row.measured)
    if (debit > ceiling) throw new Error('Historical ceiling exceeded')
    remaining -= debit
  }
  if (next.measured !== undefined) throw new Error('Cannot predeclare actual usage')
  return remaining >= 0n
}
