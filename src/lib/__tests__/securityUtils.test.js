import { describe, it, expect } from 'vitest';
import { isSafeHttpUrl, validateOptionalHttpUrl, sanitizeCsvCell } from '../securityUtils';

describe('securityUtils', () => {
  describe('isSafeHttpUrl', () => {
    it('accepts http and https URLs', () => {
      expect(isSafeHttpUrl('https://invoice.stripe.com/i/123')).toBe(true);
      expect(isSafeHttpUrl('http://localhost:3000/invoice')).toBe(true);
    });

    it('rejects dangerous or invalid URLs', () => {
      expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
      expect(isSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
      expect(isSafeHttpUrl('not-a-url')).toBe(false);
      expect(isSafeHttpUrl('')).toBe(false);
      expect(isSafeHttpUrl(null)).toBe(false);
    });
  });

  describe('validateOptionalHttpUrl', () => {
    it('allows empty input', () => {
      expect(validateOptionalHttpUrl('')).toEqual({ valid: true, url: null });
      expect(validateOptionalHttpUrl('   ')).toEqual({ valid: true, url: null });
    });

    it('trims valid URLs and rejects unsafe schemes', () => {
      expect(validateOptionalHttpUrl('  https://example.com/inv  ')).toEqual({
        valid: true,
        url: 'https://example.com/inv',
      });
      expect(validateOptionalHttpUrl('javascript:alert(1)').valid).toBe(false);
    });
  });

  describe('sanitizeCsvCell', () => {
    it('neutralizes formula prefixes to prevent CSV injection', () => {
      expect(sanitizeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
      expect(sanitizeCsvCell('+1234')).toBe('"\'+1234"');
      expect(sanitizeCsvCell('-1+1')).toBe('"\'-1+1"');
      expect(sanitizeCsvCell('@SUM(A1:A2)')).toBe('"\'@SUM(A1:A2)"');
      expect(sanitizeCsvCell('\t=1+1')).toBe('"\'\t=1+1"');
    });

    it('wraps normal values and escapes double quotes', () => {
      expect(sanitizeCsvCell('Acme "Corp"')).toBe('"Acme ""Corp"""');
      expect(sanitizeCsvCell(null)).toBe('""');
      expect(sanitizeCsvCell(15000)).toBe('"15000"');
    });
  });
});
