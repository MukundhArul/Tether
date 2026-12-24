import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import LostReasonModal from '../LostReasonModal';

describe('LostReasonModal', () => {
  it('submits selected primary reason and optional context note', () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();

    render(
      <LostReasonModal
        lead={{ id: 1, name: 'Acme Corp' }}
        isOpen={true}
        onClose={onClose}
        onConfirm={onConfirm}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Chose Competitor' }));
    fireEvent.change(screen.getByPlaceholderText(/Competitor name/i), {
      target: { value: 'Went with Zoho' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Lost' }));

    expect(onConfirm).toHaveBeenCalledWith('Chose Competitor — Went with Zoho');
  });

  it('uses custom description when Other is selected', () => {
    const onConfirm = vi.fn();

    render(
      <LostReasonModal
        lead={{ id: 2, name: 'Beta LLC' }}
        isOpen={true}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Other' }));
    fireEvent.change(screen.getByPlaceholderText(/Describe why this deal was lost/i), {
      target: { value: 'Project paused' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Lost' }));

    expect(onConfirm).toHaveBeenCalledWith('Project paused');
  });
});
