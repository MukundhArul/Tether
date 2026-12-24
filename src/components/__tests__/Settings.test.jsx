import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import SettingsPage from '../Settings';

const mockUseAuth = vi.fn();
const mockUseTheme = vi.fn();

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../../context/ThemeContext', () => ({
  useTheme: () => mockUseTheme(),
}));

vi.mock('../Settings/TeamSettings', () => ({
  default: () => <div>TeamSettings Mock</div>,
}));

vi.mock('../../lib/supabaseClient', () => ({
  isSupabaseConfigured: false,
  supabase: null,
}));

describe('SettingsPage', () => {
  let saveRemotePreferences;
  let deleteOrganization;
  let leaveOrganization;

  beforeEach(() => {
    saveRemotePreferences = vi.fn();
    deleteOrganization = vi.fn().mockResolvedValue({ error: null });
    leaveOrganization = vi.fn().mockResolvedValue({ error: null });

    mockUseTheme.mockReturnValue({
      color: 'blue',
      setColor: vi.fn(),
      font: 'inter',
      setFont: vi.fn(),
      themeMode: 'light',
      setThemeMode: vi.fn(),
      compactMode: false,
      setCompactMode: vi.fn(),
      rowsPerPage: '10',
      setRowsPerPage: vi.fn(),
      notificationPrefs: { newLead: true, leadAssigned: true, dealClosed: true, dailyDigest: false, emailNotifs: true },
      setNotificationPrefs: vi.fn(),
      leadPrefs: { autoAssign: true, leadScoring: true },
      setLeadPrefs: vi.fn(),
      saveRemotePreferences,
    });

    mockUseAuth.mockReturnValue({
      user: { id: 'u1', email: 'owner@tether.app', user_metadata: { username: 'Owner' } },
      currentOrg: { id: 'org-1', name: 'Acme Corp', industry: 'SaaS' },
      orgRole: 'owner',
      refreshOrg: vi.fn(),
      updatePassword: vi.fn(),
      deleteOrganization,
      leaveOrganization,
    });
  });

  it('auto-saves typography selection without a manual save button', async () => {
    render(<SettingsPage />);

    expect(screen.getByText('Auto-save on')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /save settings/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Space Grotesk/i }));
    expect(saveRemotePreferences).toHaveBeenCalledWith({ font: 'spaceGrotesk' });
    expect(await screen.findByText('Changes saved')).toBeInTheDocument();
  });

  it('requires typing exact organization name before owner can delete organization', async () => {
    render(<SettingsPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Account & Security' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete Organization' }));

    const confirmBtn = screen.getByRole('button', { name: 'Confirm Delete' });
    expect(confirmBtn).toBeDisabled();

    const input = screen.getByPlaceholderText('Acme Corp');
    fireEvent.change(input, { target: { value: 'Wrong Name' } });
    expect(confirmBtn).toBeDisabled();

    fireEvent.change(input, { target: { value: 'Acme Corp' } });
    expect(confirmBtn).not.toBeDisabled();

    fireEvent.click(confirmBtn);
    await waitFor(() => {
      expect(deleteOrganization).toHaveBeenCalledWith('org-1');
    });
  });

  it('shows Leave Workspace instead of Delete Organization for non-owners', () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'u2', email: 'member@tether.app', user_metadata: { username: 'Member' } },
      currentOrg: { id: 'org-1', name: 'Acme Corp', industry: 'SaaS' },
      orgRole: 'member',
      refreshOrg: vi.fn(),
      updatePassword: vi.fn(),
      deleteOrganization,
      leaveOrganization,
    });

    render(<SettingsPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Account & Security' }));

    expect(screen.queryByRole('button', { name: 'Delete Organization' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Leave Workspace' })).toBeInTheDocument();
  });
});
