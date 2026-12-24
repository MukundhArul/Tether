import { describe, it, expect } from 'vitest';
import { getDaysSinceLastActivity, getActivityReminderStatus } from '../activityUtils';

describe('activityUtils', () => {
  it('returns -1 when timeline is empty or missing createdAt', () => {
    expect(getDaysSinceLastActivity([])).toBe(-1);
    expect(getDaysSinceLastActivity([{ action: 'Created' }])).toBe(-1);
  });

  it('computes days since last timeline activity', () => {
    const fiveDaysAgo = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString();
    expect(getDaysSinceLastActivity([{ createdAt: fiveDaysAgo }])).toBe(5);
  });

  it('categorizes reminder thresholds accurately', () => {
    expect(getActivityReminderStatus(-1).status).toBe('no-activity');
    expect(getActivityReminderStatus(1).status).toBe('hot');
    expect(getActivityReminderStatus(5).status).toBe('warm');
    expect(getActivityReminderStatus(10).status).toBe('cold');
    expect(getActivityReminderStatus(20).status).toBe('freezing');
  });
});
