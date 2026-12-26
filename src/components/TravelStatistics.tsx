import type { AtlasData } from '../types/atlas'
import { getVisitedCities } from '../utils/mapData'

export function TravelStatistics({ data }: { data: AtlasData }) {
  const visited = getVisitedCities(data.cities, data.trips)
  const stats = [
    { n: new Set(visited.map(c => c.countryCode)).size, label: 'Countries' },
    { n: visited.length, label: 'Cities' },
    { n: data.trips.length, label: 'Trips' },
  ]
  return (
    <div className="statistics" aria-label="Travel statistics">
      {stats.map(s => (
        <div className="stat" key={s.label}>
          <strong>{String(s.n).padStart(2, '0')}</strong>
          <span>{s.label}</span>
        </div>
      ))}
    </div>
  )
}
