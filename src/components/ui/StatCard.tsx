import type { DashboardStat } from '@/types'

// Maps a stat's tone code to the CSS colour used for its value.
const toneColor: Record<DashboardStat['tone'], string> = {
  g: 'var(--accent)',
  r: 'var(--red)',
  p: 'var(--text)',
  o: 'var(--text)',
}

// Reusable KPI tile for dashboard metrics (label, value, optional delta).
export function StatCard({ stat }: { stat: DashboardStat }) {
  return (
    <div className={`stat-card ${stat.tone}`}>
      <div className="stat-lbl">{stat.label}</div>
      <div className="stat-val" style={{ color: toneColor[stat.tone] }}>
        {stat.value}
      </div>
      {stat.delta && (
        <div className={`stat-delta${stat.deltaDir ? ' ' + stat.deltaDir : ''}`}>
          {stat.delta}
        </div>
      )}
    </div>
  )
}
