import { describe, it, expect } from 'vitest';
import { computeWeightedForecast, computeLostReasonBreakdown } from '../forecastUtils';

describe('forecastUtils', () => {
  it('computes weighted open pipeline and current-month won revenue while ignoring archived leads', () => {
    const now = new Date('2026-12-15T12:00:00Z');
    const leads = [
      { id: 1, status: 'New', revenue: 10000, archived: false }, // 10% = 1000
      { id: 2, status: 'Contacted', revenue: 20000, archived: false }, // 25% = 5000
      { id: 3, status: 'Demo/Help Scheduled', revenue: 30000, archived: false }, // 50% = 15000
      { id: 4, status: 'Negotiating', revenue: 40000, archived: false }, // 75% = 30000
      {
        id: 5,
        status: 'Bought',
        revenue: 50000,
        archived: false,
        timeline: [{ action:'Deal Closed',createdAt: '2026-12-10T10:00:00Z' }],
      },
      {
        id: 6,
        status: 'Bought',
        revenue: 25000,
        archived: false,
        timeline: [{ action:'Deal Closed',createdAt: '2026-11-20T10:00:00Z' }, {action:'Note Added',createdAt:'2026-12-10T10:00:00Z'}],
      },
      { id: 7, status: 'Negotiating', revenue: 99999, archived: true },
    ];

    const result = computeWeightedForecast(leads, now);
    expect(result.openPipelineRevenue).toBe(100000);
    expect(result.weightedOpenRevenue).toBe(51000);
    expect(result.closedWonRevenue).toBe(75000);
    expect(result.wonThisMonthRevenue).toBe(50000);
  });

  it('aggregates lost reasons sorted by count and lost value', () => {
    const leads = [
      { id: 1, status: 'Lost', revenue: 10000, lostReason: 'Budget / Pricing', archived: false },
      { id: 2, status: 'Lost', revenue: 20000, lostReason: 'Budget / Pricing', archived: false },
      { id: 3, status: 'Lost', revenue: 15000, lostReason: 'Chose Competitor', archived: false },
      { id: 4, status: 'Lost', revenue: 5000, lostReason: '', archived: false },
      { id: 5, status: 'Bought', revenue: 40000, archived: false },
      { id: 6, status: 'Lost', revenue: 90000, lostReason: 'Budget / Pricing', archived: true },
    ];

    const breakdown = computeLostReasonBreakdown(leads);
    expect(breakdown).toEqual([
      { reason: 'Budget / Pricing', count: 2, value: 30000 },
      { reason: 'Chose Competitor', count: 1, value: 15000 },
      { reason: 'Unspecified', count: 1, value: 5000 },
    ]);
  });
});
