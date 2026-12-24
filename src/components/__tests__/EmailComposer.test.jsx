import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import EmailComposer from '../EmailComposer';

const mockUseEmail = vi.fn();

vi.mock('../../context/EmailContext', () => ({
  useEmail: () => mockUseEmail(),
}));

describe('EmailComposer', () => {
  let sendEmail;

  beforeEach(() => {
    sendEmail = vi.fn().mockResolvedValue({ deliveryMode: 'edge' });
    const tpl = {
      id: 1,
      name: 'Intro',
      category: 'introduction',
      subject: 'Hello {firstName} from {company}',
      body: 'Interested in {service}?',
    };

    mockUseEmail.mockReturnValue({
      templates: [tpl],
      sendEmail,
      getTemplate: (id) => (id === 1 ? tpl : null),
    });
  });

  it('interpolates template placeholders and sends via EmailContext', async () => {
    const lead = {
      id: 42,
      name: 'Priya Sharma',
      email: 'priya@acme.io',
      companyName: 'Acme Labs',
      serviceType: 'GST Invoice Manager',
    };

    render(<EmailComposer lead={lead} isOpen={true} onClose={vi.fn()} onSent={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Intro/i }));

    expect(screen.getByDisplayValue('Hello Priya from Acme Labs')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Interested in GST Invoice Manager?')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Send Email' }));

    await waitFor(() => {
      expect(sendEmail).toHaveBeenCalledTimes(1);
    });

    expect(sendEmail.mock.calls[0][0]).toMatchObject({
      leadId: 42,
      to: 'priya@acme.io',
      subject: 'Hello Priya from Acme Labs',
      body: 'Interested in GST Invoice Manager?',
    });
  });
});
