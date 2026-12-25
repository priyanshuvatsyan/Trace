// Purpose: Shares weekday ordering and week-boundary calculations across activity views.
export const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export function getWeekdayNames(firstDayOfWeek = 'monday') {
  return firstDayOfWeek === 'sunday' ? ['Sunday', ...WEEKDAY_NAMES.slice(0, 6)] : WEEKDAY_NAMES
}

export function getWeekdayIndex(date, firstDayOfWeek = 'monday') {
  return firstDayOfWeek === 'sunday' ? date.getDay() : (date.getDay() + 6) % 7
}

export function getWeekStart(date, firstDayOfWeek = 'monday') {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  start.setDate(start.getDate() - getWeekdayIndex(start, firstDayOfWeek))
  const year = start.getFullYear()
  const month = String(start.getMonth() + 1).padStart(2, '0')
  const day = String(start.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
