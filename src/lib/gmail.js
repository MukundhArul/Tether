const sendScope = 'https://www.googleapis.com/auth/gmail.send';
let loading;

export function loadGoogle() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        script.remove();
        loading = null;
        reject(new Error('Google could not load. Check your connection and try again.'));
      };
      document.head.appendChild(script);
    });
  }
  return loading;
}

// Invoke synchronously from a click so popup blockers can identify the user gesture.
export function authorizeGmail(clientId) {
  return new Promise((resolve, reject) => {
    const oauth = window.google.accounts.oauth2;
    const fail = () => reject(new Error('Gmail was not connected. Allow popups and grant sending access.'));
    oauth.initTokenClient({
      client_id: clientId,
      scope: 'email ' + sendScope,
      include_granted_scopes: false,
      prompt: 'select_account',
      error_callback: fail,
      callback: async (reply) => {
        if (reply.error || !reply.access_token || !oauth.hasGrantedAllScopes(reply, sendScope)) return fail();
        const expiresAt = Date.now() + (Number(reply.expires_in) - 60) * 1000;
        if (!(expiresAt > Date.now())) return fail();
        try {
          const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: 'Bearer ' + reply.access_token },
            signal: AbortSignal.timeout(10000),
          });
          if (!response.ok) return fail();
          const account = await response.json();
          if (!account.email_verified || !account.email) return fail();
          resolve({ address: account.email, token: reply.access_token, expiresAt });
        } catch {
          fail();
        }
      },
    }).requestAccessToken();
  });
}
