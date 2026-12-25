// Purpose: Renders the reusable contribution heatmap for yearly, monthly, and weekly activity.
import { getContributionLevel } from './contribution'
import { getWeekdayNames } from '../../utils/week'
import './ContributionGraph.css'

function describeDay(day) {
  if (!day.inPeriod) return `${day.date}, outside the selected period`
  if (day.isFuture) return `${day.date}, future day`
  if (day.isRestDay) return `${day.date}, rest day`
  if (day.bonusDone > 0) return `${day.date}, ${day.bonusDone} bonus ${day.bonusDone === 1 ? 'work item' : 'work items'} completed`
  return `${day.date}: ${day.completed} of ${day.planned} activities completed`
}

export function ContributionLegend({ mode, periodTitle }) {
  return (
    <div className="contribution-legend">
      <span>
        {mode === 'year'
            ? 'Rest days are orange. Bonus work is purple.'
            : `Showing ${periodTitle}. Rest days are orange; bonus work is purple.`}
      </span>
      <div className="contribution-scale" aria-label="Activity completion level">
        <span>Less</span>
        {[0, 1, 2, 3, 4].map((level) => <i key={level} className={`activity-cell level-${level}`} />)}
        <span>More</span>
      </div>
    </div>
  )
}

export default function ContributionGraph({
  days,
  weekCount,
  monthMarkers = [],
  mode = 'year',
  periodTitle = '',
  firstDayOfWeek = 'monday',
  compact = false,
  overview = false,
  showLegend = true,
  getCellDescription = describeDay,
}) {
  const weekdayNames = getWeekdayNames(firstDayOfWeek)
  return (
    <>
      <div className={`contribution-scroll${compact ? ' contribution-scroll-compact' : ''}`}>
        <div className={`contribution-layout${compact ? ' contribution-layout-compact' : ''}${overview ? ' contribution-layout-overview' : ''}`}>
          {!compact && (
            <div className="contribution-weekday-labels" aria-hidden="true">
              {weekdayNames.map((day, index) => (
                (index % 2 === 0 || index === 6)
                  ? <span key={day}>{day.slice(0, 3)}</span>
                  : <span key={`${day}-blank`} />
              ))}
            </div>
          )}
          <div
            className={`contribution-graph${compact ? ' contribution-graph-compact' : ''}${overview ? ' contribution-graph-overview' : ''}`}
            style={{ '--week-count': weekCount }}
          >
            {!compact && (
              <div className="contribution-month-labels">
                {monthMarkers.map((marker) => (
                  <span key={`${marker.name}-${marker.week}`} style={{ gridColumnStart: marker.week + 1 }}>
                    {marker.name}
                  </span>
                ))}
              </div>
            )}
            <div className="contribution-cells">
              {days.map((day) => {
                const level = !day.inPeriod || day.isFuture || day.completed === 0
                  ? 0
                  : getContributionLevel(day.percentage)
                return (
                  <i
                    key={day.date}
                    className={`activity-cell level-${level} ${!day.inPeriod ? 'outside-period' : ''} ${day.isRestDay ? 'rest-day' : ''} ${day.bonusDone > 0 ? 'bonus-day' : ''} ${day.isFuture ? 'future' : ''}`}
                    style={{ gridColumnStart: day.week + 1, gridRowStart: day.weekday + 1 }}
                    role="img"
                    aria-label={getCellDescription(day)}
                    title={getCellDescription(day)}
                  />
                )
              })}
            </div>
          </div>
        </div>
      </div>
      {showLegend && <ContributionLegend mode={mode} periodTitle={periodTitle} />}
    </>
  )
}
