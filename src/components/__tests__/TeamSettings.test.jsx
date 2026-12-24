import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import TeamSettings from '../Settings/TeamSettings';

const mockUseAuth = vi.fn();

const mockMembers = [
  { id: 'm1', org_id: 'org-1', user_id: 'u-owner', role: 'owner', created_at: '2026-01-01' },
  { id: 'm2', org_id: 'org-1', user_id: 'u-member', role: 'member', created_at: '2026-01-02' },
];

const mockProfiles = [
  { id: 'u-owner', email: 'owner@tether.app', username: 'Owner' },
  { id: 'u-member', email: 'alex@tether.app', username: 'Alex' },
];

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../../lib/supabaseClient', () => ({
  supabase: {
    from: (table) => {
      if (table === 'organization_members') {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({ data: mockMembers, error: null }),
            }),
          }),
        };
      }
      if (table === 'profiles') {
        return {
          select: () => ({
            in: async () => ({ data: mockProfiles, error: null }),
          }),
        };
      }
      if (table === 'invitations') {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({ data: [], error: null }),
            }),
          }),
        };
      }
      return {};
    },
  },
}));

describe('TeamSettings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('displays role permissions guide and owner role/transfer controls only on teammates', async () => {
    mockUseAuth.mockReturnValue({
      currentOrg: { id: 'org-1', name: 'Acme Corp' },
      orgRole: 'owner',
      user: { id: 'u-owner', email: 'owner@tether.app' },
      refreshOrg: vi.fn(),
    });

    render(<TeamSettings />);

    expect(await screen.findByText('alex@tether.app')).toBeInTheDocument();
    expect(screen.getByText('Owner', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText('Admin', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText('Member', { selector: 'p' })).toBeInTheDocument();

    expect(screen.getByLabelText('Role for alex@tether.app')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Make Owner/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generate Code' })).toBeInTheDocument();
  });

  it('hides invite and role controls for standard members', async () => {
    mockUseAuth.mockReturnValue({
      currentOrg: { id: 'org-1', name: 'Acme Corp' },
      orgRole: 'member',
      user: { id: 'u-member', email: 'alex@tether.app' },
      refreshOrg: vi.fn(),
    });

    render(<TeamSettings />);

    expect(await screen.findByText('owner@tether.app')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Generate Code' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Make Owner/i })).not.toBeInTheDocument();
  });
});
