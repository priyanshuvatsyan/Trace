// Purpose: Provides the shared completion-level scale for contribution graph cells.
export function getContributionLevel(percentage) {
  if (percentage <= 0) return 0
  if (percentage <= 25) return 1
  if (percentage <= 50) return 2
  if (percentage <= 75) return 3
  return 4
}
