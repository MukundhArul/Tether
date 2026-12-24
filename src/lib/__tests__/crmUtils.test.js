import { describe, it, expect } from 'vitest';
import { findDuplicateLeads } from '../deduplicationUtils';
import { isValidStatusTransition, getValidNextStatuses } from '../statusFlowValidation';
import { leadFormSchema } from '../leadValidation';

describe('CRM domain helpers', () => {
  describe('findDuplicateLeads', () => {
    const leads = [
      { id: 1, name: 'Alice', email: 'Alice@Example.com', phone: '9876543210' },
      { id: 2, name: 'Bob', email: 'bob@example.com', phone: '9999999999' },
    ];

    it('detects case-insensitive email and phone duplicates', () => {
      const emailDup = findDuplicateLeads(leads, 'alice@example.com', '1111111111');
      expect(emailDup.hasDuplicate).toBe(true);
      expect(emailDup.duplicates[0].matchType).toBe('email');

      const phoneDup = findDuplicateLeads(leads, 'new@example.com', '9999999999');
      expect(phoneDup.hasDuplicate).toBe(true);
      expect(phoneDup.duplicates[0].matchType).toBe('phone');
    });

    it('excludes the current lead when editing', () => {
      const result = findDuplicateLeads(leads, 'alice@example.com', '9876543210', 1);
      expect(result.hasDuplicate).toBe(false);
    });
  });

  describe('statusFlowValidation', () => {
    it('validates allowed transitions and rejects skipped stages', () => {
      expect(isValidStatusTransition('New', 'Contacted').isValid).toBe(true);
      expect(isValidStatusTransition('New', 'Bought').isValid).toBe(false);
      expect(getValidNextStatuses('Negotiating')).toEqual(['Bought', 'Lost']);
    });
  });

  describe('leadFormSchema', () => {
    it('validates valid input and coerces revenue strings', () => {
      const parsed = leadFormSchema.parse({
        name: 'Vikram Singh',
        phone: '+91 9876543210',
        email: '',
        source: 'LinkedIn',
        serviceType: 'Cheque Manager',
        companyName: 'Global Exports',
        revenue: '28000',
      });

      expect(parsed.revenue).toBe(28000);
      expect(parsed.source).toBe('LinkedIn');
      expect(parsed.assignedTo).toBe('');
    });

    it('rejects invalid phone numbers', () => {
      const res = leadFormSchema.safeParse({
        name: 'Vikram',
        phone: 'abc',
        email: '',
        source: 'Website',
        serviceType: '',
        companyName: '',
      });
      expect(res.success).toBe(false);
    });
  });
});
