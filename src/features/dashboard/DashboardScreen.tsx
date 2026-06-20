/** Dashboard screen: shows summary stat cards and a list of AI-generated QA insights. */
import { useCallback } from 'react'
import { dashboardService } from '@/services'
import { useAsync } from '@/hooks/useAsync'
import { AsyncBoundary, Card, StatCard, Tag } from '@/components/ui'
import type { Insight } from '@/types'

// Maps an insight severity level to its status emoji.
const LEVEL_ICON: Record<Insight['level'], string> = {
  red: '🔴',
  yellow: '🟡',
  green: '🟢',
}

export function DashboardScreen() {
  // Fetch dashboard data (stats + insights) from the backend; signal supports request cancellation.
  const load = useCallback((signal: AbortSignal) => dashboardService.get({ signal }), [])
  // useAsync tracks loading/error/data state for the fetch above.
  const state = useAsync(load)

  return (
    <div className="screen active" id="screen-dashboard">
      {/* AsyncBoundary renders loading/error UI; children receive the resolved data. */}
      <AsyncBoundary state={state} fallback={{ stats: [], insights: [] }}>
        {(data) => (
          <>
            <div className="stat-grid">
              {data.stats.map((s) => (
                <StatCard key={s.key} stat={s} />
              ))}
            </div>
            <Card
              title="AI INSIGHTS"
              headerRight={<Tag tone="p">{data.insights.length} findings</Tag>}
            >
              {data.insights.map((insight) => (
                <div className="insight-row" key={insight.id}>
                  <span style={{ fontSize: 16 }}>{LEVEL_ICON[insight.level]}</span>
                  <div>
                    <div className="insight-title">{insight.title}</div>
                    <div className="insight-desc">{insight.desc}</div>
                  </div>
                </div>
              ))}
            </Card>
          </>
        )}
      </AsyncBoundary>
    </div>
  )
}
