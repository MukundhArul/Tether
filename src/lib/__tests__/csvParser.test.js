import { describe, it, expect } from 'vitest';
import { parseCSV, generateCSVTemplate } from '../csvParser';

describe('csvParser', () => {
  it('parses the generated CSV template accurately including Service Type and Revenue', () => {
    const csv = generateCSVTemplate();
    const { data, errors } = parseCSV(csv);

    expect(errors).toEqual([]);
    expect(data).toHaveLength(2);
    expect(data[0]).toEqual({
      name: 'John Doe',
      email: 'john@example.com',
      phone: '9876543210',
      source: 'Website',
      serviceType: 'Cheque Manager',
      companyName: 'Acme Manufacturing',
      revenue: 15000,
    });
    expect(data[1].serviceType).toBe('GST Invoice Manager');
    expect(data[1].revenue).toBe(25000);
  });

  it('handles CRLF line endings and quoted commas', () => {
    const csv =
      'Name,Email,Phone,Source,Service Type,Company Name,Revenue\r\n' +
      '"Doe, Jane",jane@example.com,+91 9876543210,LinkedIn,Freelancing,"Alpha, Inc.",42000';
    const { data, errors } = parseCSV(csv);

    expect(errors).toEqual([]);
    expect(data[0].name).toBe('Doe, Jane');
    expect(data[0].companyName).toBe('Alpha, Inc.');
    expect(data[0].revenue).toBe(42000);
  });

  it('reports invalid rows without crashing valid rows', () => {
    const csv = [
      'Name,Email,Phone,Source',
      'A,bad-email,123,Website',
      'Valid Lead,valid@example.com,9876543210,Referral',
    ].join('\n');

    const { data, errors } = parseCSV(csv);
    expect(data).toHaveLength(1);
    expect(data[0].name).toBe('Valid Lead');
    expect(errors).toHaveLength(1);
  });

  it('throws when required columns are missing', () => {
    expect(() => parseCSV('Name,Email\nAlice,alice@example.com')).toThrow(/Missing required columns/);
  });
});
