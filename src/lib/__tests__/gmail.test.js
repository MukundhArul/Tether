import { afterEach, expect, it, vi } from 'vitest';
import { authorizeGmail } from '../gmail';

afterEach(() => vi.unstubAllGlobals());

function consent(granted, expiresIn = 3600) {
  const profile = vi.fn().mockResolvedValue({
    ok: true, json: async () => ({ email: 'alex@example.test', email_verified: true }),
  });
  vi.stubGlobal('fetch', profile);
  vi.stubGlobal('google', { accounts: { oauth2: {
    hasGrantedAllScopes: () => granted,
    initTokenClient: ({ callback }) => ({
      requestAccessToken: () => callback({ access_token: 'offline-only', expires_in: expiresIn }),
    }),
  } } });
  return profile;
}

it('rejects partial consent before looking up an address', async () => {
  const profile = consent(false);
  await expect(authorizeGmail('test')).rejects.toThrow('grant sending access');
  expect(profile).not.toHaveBeenCalled();
});

it('rejects a grant too close to expiry', async () => {
  const profile = consent(true, 45);
  await expect(authorizeGmail('test')).rejects.toThrow();
  expect(profile).not.toHaveBeenCalled();
});

it('requires a verified sender for the current grant', async () => {
  const profile = consent(true);
  profile.mockResolvedValueOnce({ ok: true, json: async () => ({ email_verified: false }) });
  await expect(authorizeGmail('test')).rejects.toThrow();
  await expect(authorizeGmail('test')).resolves.toMatchObject({ address: 'alex@example.test' });
});
