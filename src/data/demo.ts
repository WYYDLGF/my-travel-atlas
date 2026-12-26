import type { AtlasData } from '../types/atlas'

const countries = [
  { code: 'JP', name: 'Japan', isoNumeric: '392' },
  { code: 'DE', name: 'Germany', isoNumeric: '276' },
  { code: 'FR', name: 'France', isoNumeric: '250' },
  { code: 'GB', name: 'United Kingdom', isoNumeric: '826' },
  { code: 'TH', name: 'Thailand', isoNumeric: '764' },
  { code: 'US', name: 'United States', isoNumeric: '840' },
  { code: 'AU', name: 'Australia', isoNumeric: '036' },
]

export const demoData: AtlasData = {
  isDemo: true,
  atlas: { id: 'demo', name: 'My Travel Atlas', ownerId: 'demo-user' },
  members: [{ atlasId: 'demo', userId: 'demo-user', role: 'owner' }],
  profile: { id: 'demo-user', displayName: 'Alex Morgan' },
  countries,
  cities: [
    { id: 'tokyo', name: 'Tokyo', countryCode: 'JP', coordinates: [139.69, 35.68] },
    { id: 'kyoto', name: 'Kyoto', countryCode: 'JP', coordinates: [135.77, 35.01] },
    { id: 'berlin', name: 'Berlin', countryCode: 'DE', coordinates: [13.41, 52.52] },
    { id: 'paris', name: 'Paris', countryCode: 'FR', coordinates: [2.35, 48.86] },
    { id: 'london', name: 'London', countryCode: 'GB', coordinates: [-0.12, 51.51] },
    { id: 'bangkok', name: 'Bangkok', countryCode: 'TH', coordinates: [100.5, 13.75] },
    { id: 'new-york', name: 'New York', countryCode: 'US', coordinates: [-74.01, 40.71] },
    { id: 'sydney', name: 'Sydney', countryCode: 'AU', coordinates: [151.21, -33.87] },
  ],
  trips: [
    { id: 't1', atlasId: 'demo', cityId: 'kyoto', startDate: '2025-04-12', endDate: '2025-04-19', title: 'Spring in Kyoto' },
    { id: 't2', atlasId: 'demo', cityId: 'paris', startDate: '2025-03-03', endDate: '2025-03-09', title: 'A week in Paris' },
    { id: 't3', atlasId: 'demo', cityId: 'new-york', startDate: '2025-02-14', endDate: '2025-02-21', title: 'New York winter' },
    { id: 't4', atlasId: 'demo', cityId: 'sydney', startDate: '2025-01-06', endDate: '2025-01-15', title: 'Sydney summer' },
    ...['tokyo', 'berlin', 'london', 'bangkok'].map((id, i) => ({
      id: 't' + (i + 5),
      atlasId: 'demo',
      cityId: id,
      startDate: '2024-12-0' + (i + 1),
      endDate: '2024-12-1' + i,
      title: id[0].toUpperCase() + id.slice(1) + ' visit',
    })),
  ],
  photos: ['kyoto', 'paris', 'new-york', 'sydney'].map((id, i) => ({
    id: 'p' + i,
    atlasId: 'demo',
    tripId: 't' + (i + 1),
    url: '/photos/' + id + '.jpg',
    alt: 'Illustrative travel photograph of ' + id.replace('-', ' '),
  })),
}
