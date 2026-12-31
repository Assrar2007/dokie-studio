const form = document.getElementById('authForm');
const message = document.getElementById('authMessage');
const button = document.getElementById('submitButton');
const mode = form.dataset.mode;
const label = button.firstChild.textContent;

const error = new URLSearchParams(location.search).get('error');
if (error) message.textContent = error.slice(0, 300);

fetch('/api/auth/session', { credentials: 'same-origin' })
  .then(response => response.json())
  .then(state => {
    if (state.authenticated) return location.replace('/');
    if (!state.configured) message.textContent = 'Accounts are not set up yet. The owner of this site needs to add AUTH_SECRET in the Vercel project settings.';
    if (state.configured && state.signups === false && mode === 'signup') message.textContent = 'New accounts are closed on this site right now.';
    if (state.google) { document.getElementById('googleButton').hidden = false; document.getElementById('orLine').hidden = false; }
  })
  .catch(() => { message.textContent = 'Could not reach the studio. Reload and try again.'; });

form.addEventListener('submit', async event => {
  event.preventDefault();
  message.textContent = '';
  button.disabled = true;
  button.firstChild.textContent = mode === 'signup' ? 'Creating account… ' : 'Signing in… ';
  const value = id => document.getElementById(id)?.value || '';
  try {
    const response = await fetch(`/api/auth/${mode}`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: value('email'), password: value('password'), name: value('name'), ownerCode: value('ownerCode') }) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'That did not work. Try again.');
    location.replace('/');
  } catch (e) {
    message.textContent = e.message;
    button.disabled = false;
    button.firstChild.textContent = label;
  }
});
