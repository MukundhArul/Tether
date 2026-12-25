import React from 'react';
import { it, vi, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import BulkEmailSender from '../BulkEmailSender';

const queue = vi.hoisted(() => vi.fn());
vi.mock('../../context/EmailContext', () => ({
  useEmail: () => ({ live: true, templates: [], queueBulkEmails: queue }),
}));
vi.mock('../../context/LeadsContext', () => ({
  useLeads: () => ({ leads: [
    { id: 1, email: 'outside@example.test' },
    { id: 2, email: 'selected@example.test' },
    { id: 3, email: 'SELECTED@example.test' },
    { id: 4, email: 'archived@example.test', archived: true },
  ] }),
}));

it('requires confirmation and sends only to distinct selected active recipients', async () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  try {
    queue.mockResolvedValue({ deliveryMode: 'edge', sentCount: 0, failedCount: 1, unknownCount: 0, skippedCount: 0 });
    render(<BulkEmailSender isOpen selectedLeadIds={[2, 3, 4]} />);
    fireEvent.change(screen.getByPlaceholderText('Email subject'), { target: { value: 'Hello' } });
    fireEvent.change(screen.getByPlaceholderText('Write your email here...'), { target: { value: 'Hi' } });
    const send = screen.getByRole('button', { name: 'Send to 1' });
    fireEvent.click(send);
    expect(queue).not.toHaveBeenCalled();
    fireEvent.click(send);
    expect(await screen.findByRole('alert')).toHaveTextContent('Check email history');
    expect(queue).toHaveBeenCalledWith([expect.objectContaining({ leadId: 2, to: 'selected@example.test' })]);
  } finally {
    confirm.mockRestore();
  }
});
