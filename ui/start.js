'use strict';
/* The start page of the installed program: which data to open, and the Rithmic login. The password is never sent back to this page. */
const $ = id => document.getElementById(id),
  form = $('form');
/* The theme you chose for the charts. */
try {
  const light = JSON.parse(localStorage.getItem('tidemark.state')).theme.name === 'Light theme';
  document.documentElement.classList.toggle('light', light);
} catch {} // nothing saved yet
const ask = async (what, body) => {
  const r = await fetch('/program/' + what, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {}),
    }),
    a = await r.json();
  if (!r.ok) throw Error(a.error || 'That did not work.');
  return a;
};
const say = (s, bad) => {
  $('say').textContent = s;
  $('say').className = bad ? 'warn' : '';
};
function show(a) {
  $('live').disabled = !a.filled;
  $('liveNote').textContent = a.filled
    ? 'Only if Lucid has said your own app is allowed.'
    : 'Fill in your Rithmic login below first.';
  for (const [k, v] of Object.entries(a.login)) form.elements[k].value = v;
  form.elements.password.value = '';
  form.elements.password.placeholder = a.password ? 'saved' : '';
  for (const k of ['demo', 'live']) $(k).classList.toggle('now', a.now === k);
}
const open = async what => {
  say('Opening…');
  for (const b of document.querySelectorAll('button')) b.disabled = true;
  try {
    location.href = (await ask('open', { what })).url;
  } catch (e) {
    for (const b of document.querySelectorAll('button')) b.disabled = false;
    load();
    say(e.message, true);
  }
};
$('demo').onclick = () => open('demo');
$('live').onclick = () => open('live');
$('folder').onclick = () => ask('folder').catch(e => say(e.message, true));
form.onsubmit = async e => {
  e.preventDefault();
  try {
    show(await ask('login', Object.fromEntries(new FormData(form))));
    say('Saved.');
  } catch (x) {
    say(x.message, true);
  }
};
$('check').onclick = async () => {
  const out = $('result'),
    b = $('check');
  out.hidden = false;
  out.textContent = '';
  b.disabled = true;
  try {
    const r = (await fetch('/program/check', { method: 'POST' })).body.getReader(),
      d = new TextDecoder();
    for (;;) {
      const { done, value } = await r.read();
      if (done) break;
      out.textContent += d.decode(value, { stream: true });
    }
  } catch {
    out.textContent += '\nThe check stopped.';
  }
  b.disabled = false;
};
/* Updates: the same button looks for a new version, and installs it once there is one. */
const showVersion = a => {
  const wait = a.percent !== null;
  $('version').hidden = false;
  $('update').disabled = wait;
  $('update').textContent = a.new ? `Update to ${a.new.version}` : 'Look for updates';
  $('version').firstElementChild.textContent =
    a.error ||
    (wait
      ? a.percent < 100
        ? `Downloading, ${a.percent}%`
        : 'Closing to install it…'
      : a.new
        ? a.new.notes.join(' ')
        : `Version ${a.version}${a.asked ? ', the newest one.' : '.'}`);
  $('update').value = a.new ? 'get' : 'look';
  return a;
};
const version = what =>
  ask('update', { what })
    .then(showVersion)
    .catch(() => {});
$('update').onclick = async () => {
  let a = await version($('update').value);
  while (a && a.percent !== null) {
    await new Promise(r => setTimeout(r, 300));
    a = await version();
  }
};
version();
setTimeout(version, 5000);
const load = () =>
  fetch('/program/state')
    .then(r => r.json())
    .then(a => {
      show(a);
      if (!a.filled && !a.now) $('login').open = false;
    });
load();
