import { describe, it, expect } from 'vitest';
import { calculateLeadScore } from '../leadScoring';

describe('leadScoring', () => {
  it('returns base score 4 for minimal lead', () => {
    expect(calculateLeadScore({ name: 'Test', phone: '9876543210', source: 'Website' })).toBe(4);
  });

  it('awards points for completeness, revenue, and high-intent sources capped at 10', () => {
    expect(
      calculateLeadScore({
        name: 'Vikram',
        phone: '9876543210',
        email: 'vikram@company.com',
        companyName: 'Global Exports',
        serviceType: 'Cheque Manager',
        revenue: 25000,
        source: 'Referral',
      })
    ).toBe(10);
  });

  it('ignores Not specified placeholders', () => {
    expect(
      calculateLeadScore({
        email: 'a@b.com',
        companyName: 'Not specified',
        serviceType: 'Not specified',
        source: 'Website',
      })
    ).toBe(6);
  });
});
