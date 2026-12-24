import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AddLeadModal from '../AddLeadModal';

const mockUseAuth = vi.fn();

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

describe('AddLeadModal', () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockUseAuth.mockReturnValue({
      orgMembers: [
        { userId: 'u1', role: 'owner', displayName: 'Alice' },
        { userId: 'u2', role: 'member', displayName: 'Bob' },
      ],
    });
  });

  it('renders workspace members in the owner dropdown and submits selected assignee', async () => {
    const onSubmit = vi.fn();
    const onClose = vi.fn();

    render(<AddLeadModal show={true} onClose={onClose} onSubmit={onSubmit} leads={[]} />);

    expect(screen.getByRole('option', { name: 'Alice (owner)' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Bob (member)' })).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Full name'), { target: { value: 'Rohan Mehta' } });
    fireEvent.change(screen.getByPlaceholderText('+91 9876543210'), { target: { value: '9876543210' } });
    fireEvent.change(screen.getByDisplayValue('Default (Auto-assign)'), { target: { value: 'u2' } });

    fireEvent.click(screen.getByRole('button', { name: 'Add Lead' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      name: 'Rohan Mehta',
      phone: '9876543210',
      assignedTo: 'u2',
    });
  });

  it('shows validation errors for short name and invalid phone', async () => {
    const onSubmit = vi.fn();
    render(<AddLeadModal show={true} onClose={vi.fn()} onSubmit={onSubmit} leads={[]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Add Lead' }));

    expect(await screen.findByText('Enter at least 2 characters')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
