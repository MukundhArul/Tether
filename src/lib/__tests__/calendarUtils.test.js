import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { generateICS } from '../calendarUtils';

describe('calendarUtils', () => {
  let capturedBlob = null;
  const mockLink = {
    href: '',
    setAttribute: vi.fn(),
    click: vi.fn(),
  };

  beforeEach(() => {
    capturedBlob = null;
    vi.stubGlobal('Blob', class MockBlob {
      constructor(parts, opts) {
        this.parts = parts;
        this.type = opts?.type;
        capturedBlob = this;
      }
    });
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:mock-ics'),
      revokeObjectURL: vi.fn(),
    });
    vi.stubGlobal('document', {
      createElement: vi.fn(() => mockLink),
      body: {
        appendChild: vi.fn(),
        removeChild: vi.fn(),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('generates valid iCalendar content formatting note arrays without [object Object]', () => {
    generateICS(
      {
        id: 42,
        name: 'Rajesh Kumar',
        email: 'rajesh@acme.com',
        phone: '9876543210',
        companyName: 'Acme, Inc.',
        serviceType: 'Cheque Manager',
        notes: [{ text: 'Needs Q1 rollout' }],
      },
      '2026-12-10T10:00:00.000Z',
      45
    );

    const content = capturedBlob.parts[0];
    expect(content).toContain('BEGIN:VCALENDAR');
    expect(content).toContain('SUMMARY:Demo/Meeting with Rajesh Kumar');
    expect(content).toContain('Needs Q1 rollout');
    expect(content).not.toContain('[object Object]');
    expect(mockLink.setAttribute).toHaveBeenCalledWith('download', 'meeting_Rajesh_Kumar.ics');
    expect(mockLink.click).toHaveBeenCalledTimes(1);
  });
});
