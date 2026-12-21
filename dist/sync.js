const endpoint = 'https://maxhuyzsiifplqsigxxv.supabase.co';
const publicKey = 'sb_publishable_D883xRTC7G5iOsB9i_wzSA_ythjoobx';
const loginDialog = $('#login');
const syncButton = $('#syncState');
const sessionKey = 'flowlane.session';
let session = JSON.parse(localStorage.getItem(sessionKey));
let revision = null;
let queue = [];
let busy = false;
let conflict = false;
let retryTimer;
const queueKey = () => 'flowlane.pending.' + session.user.id;

async function request(path, body, token) {
  const headers = {apikey:publicKey,'Content-Type':'application/json'};
  if (token) headers.Authorization = 'Bearer ' + token;
  const response = await fetch(endpoint + path, {
    method:'POST', headers, body:JSON.stringify(body), signal:AbortSignal.timeout(18000)
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.msg || data.message || 'Request failed'), {status:response.status});
  return data;
}

function remember(data) {
  session = {user:{id:data.user.id}, access_token:data.access_token, refresh_token:data.refresh_token, expires_at:data.expires_at};
  localStorage.setItem(sessionKey, JSON.stringify(session));
}

async function rpc(name, body) {
  if (session.expires_at < Date.now()/1000 + 60) {
    await navigator.locks.request(sessionKey, async () => {
      const fresh = JSON.parse(localStorage.getItem(sessionKey));
      if (fresh?.user.id !== session.user.id) throw new Error('Sign in again');
      if (fresh.expires_at > Date.now()/1000 + 60) session = fresh;
      else remember(await request('/auth/v1/token?grant_type=refresh_token',{refresh_token:fresh.refresh_token}));
    });
  }
  return request('/rest/v1/rpc/' + name, body, session.access_token);
}

function persist() {
  if (queue.length) localStorage.setItem(queueKey(), JSON.stringify(queue));
  else localStorage.removeItem(queueKey());
}

function save() {
  const previous = queue.length ? queue[0].next_id : revision;
  queue[queue.length ? 1 : 0] = {payload:structuredClone(state), previous, next_id:crypto.randomUUID()};
  try { persist(); } catch { toast('Browser storage full. Keep this page open until synced.'); }
  flush();
}

async function flush() {
  if (busy || !queue.length || conflict) return;
  clearTimeout(retryTimer);
  busy = true;
  syncButton.textContent = 'Saving…';
  try {
    while (queue.length) {
      const change = queue[0];
      revision = await rpc('save_kanban',change);
      queue.shift();
      persist();
    }
    syncButton.textContent = '✓ Saved to Supabase';
  } catch (error) {
    conflict = error.status === 409;
    syncButton.textContent = conflict ? 'Conflict · Review changes' : 'Not synced · Retry';
    toast(conflict ? 'Another session edited this workspace. Review in the sidebar.' : 'Not synced: ' + error.message);
    if (!error.status || error.status >= 500) retryTimer = setTimeout(flush,10000);
    if ([400,401].includes(error.status)) $('#notice').textContent = error.message;
    if (error.status === 401 || /refresh token/i.test(error.message)) loginDialog.showModal();
  } finally { busy = false; }
}

syncButton.onclick = () => {
  if (!conflict) return flush();
  if (confirm('Export affected boards first if needed. Discard unsynced local changes and load the cloud version?')) {
    localStorage.removeItem(queueKey());
    location.reload();
  }
};
addEventListener('online',flush);
addEventListener('beforeunload',event=>{
  if (queue.length) { event.preventDefault(); event.returnValue = true; }
});
addEventListener('storage',event=>{
  if (event.key === sessionKey && JSON.parse(event.newValue)?.user.id !== session?.user.id) location.reload();
});
$('#logout').onclick = async () => {
  if (queue.length) return toast('Finish syncing before signing out.');
  const token = session.access_token;
  localStorage.removeItem(sessionKey);
  fetch(endpoint+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:publicKey,Authorization:'Bearer '+token},keepalive:true}).catch(()=>{});
  location.reload();
};

async function startWorkspace() {
  const remote = await rpc('load_kanban',{});
  revision = remote?.revision ?? null;
  queue = JSON.parse(localStorage.getItem(queueKey()) || '[]');
  if (queue[0]?.next_id === revision && revision) queue.shift();
  persist();
  state = normalise(queue.at(-1)?.payload ?? remote?.payload ?? seed());
  applyTheme();
  renderAll();
  loginDialog.close();
  syncButton.textContent = '✓ Saved to Supabase';
  if (queue.length) flush();
  else if (!remote) save();
}

loginDialog.oncancel = event => event.preventDefault();
$('#credentials').onsubmit = async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const signup = event.submitter?.value === 'signup';
  const credentials = Object.fromEntries(new FormData(form));
  form.querySelectorAll('button').forEach(button=>button.disabled=true);
  $('#notice').textContent = 'Connecting…';
  try {
    const data = await request(signup ? '/auth/v1/signup' : '/auth/v1/token?grant_type=password',credentials);
    if (!data.access_token) {
      $('#notice').textContent = 'Check your email to confirm your account, then return here and sign in.';
      return;
    }
    remember(data);
    form.reset();
    if (state) return location.reload();
    await startWorkspace();
  } catch (error) { $('#notice').textContent = error.message; }
  finally { form.querySelectorAll('button').forEach(button=>button.disabled=false); }
};
loginDialog.showModal();
if (session) startWorkspace().catch(error=>$('#notice').textContent = 'Could not load workspace. Sign in again. ' + error.message);
