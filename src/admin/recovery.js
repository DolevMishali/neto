'use strict';
const $ = (id) => document.getElementById(id);
const requestForm = $('request'),
  changeForm = $('change'),
  note = $('status');
const invalid = location.hash.includes('error=');
const client = window.supabase.createClient(ACC.url, ACC.key, {
  auth: {
    flowType: 'implicit',
    detectSessionInUrl: true,
    persistSession: true,
    storage: window.sessionStorage,
    storageKey: 'neto-recovery',
    autoRefreshToken: false,
  },
});
if (invalid) note.textContent = 'Link invalid or expired. Request a new link.';
client.auth.onAuthStateChange((event, session) => {
  if ((event === 'PASSWORD_RECOVERY' || event === 'INITIAL_SESSION') && session) {
    requestForm.hidden = true;
    changeForm.hidden = false;
    note.textContent = 'Choose a new password.';
  }
});
if (!invalid) note.textContent = 'Ready to request a recovery link.';
requestForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const button = requestForm.querySelector('button');
  button.disabled = true;
  note.textContent = 'Sending...';
  try {
    const { error } = await client.auth.resetPasswordForEmail($('email').value.trim(), {
      redirectTo: location.origin + '/recovery.html',
    });
    note.textContent = error
      ? 'Could not send. Try again.'
      : 'If the account exists, check your email for the link.';
  } catch {
    note.textContent = 'Could not send. Try again.';
  } finally {
    button.disabled = false;
  }
});
changeForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const password = $('p').value;
  const button = changeForm.querySelector('button');
  button.disabled = true;
  note.textContent = 'Saving...';
  try {
    const { error } = await client.auth.updateUser({ password });
    if (error) {
      note.textContent = 'Could not save. Try another password or request a new link.';
      return;
    }
    changeForm.reset();
    changeForm.hidden = true;
    note.textContent = 'Password saved. Sign in on the admin page.';
    client.auth.signOut({ scope: 'local' }).catch(() => {});
  } catch {
    note.textContent = 'Could not save. Check your connection and retry.';
  } finally {
    button.disabled = false;
  }
});
