'use strict';
/* TeleConnect: frontend-only demo. Data stays in this browser (localStorage). */
const KEY = 'teleconnect';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const modal = $('#modal');
const CONTACTS = [['Asha Raman', '+91 90000 00001'], ['Vikram Das', '+91 90000 00002'], ['Meera Iyer', '+91 90000 00003'], ['John Mathew', '+91 90000 00004']];
const TABS = { home:'Home', all:'All', contacts:'Contacts', group:'Groups', channel:'Channels', saved:'Saved', archived:'Archived' };
const REPLIES = ['Sounds good!', 'Got it 👍', 'Let me check and get back to you.', 'Haha, nice!', 'Sure, talk soon.'];

// ---------- State ----------
const newChat = (name, type, extra = {}) => ({ id:uid(), name, type, members:[], msgs:[], unread:0, ...extra });
const newMsg = (from, text, extra = {}) => ({ id:uid(), from, text, time:Date.now(), ...extra });

function seed() {
  const asha = newChat('Asha Raman', 'personal', { phone:CONTACTS[0][1], unread:1 });
  asha.msgs.push(newMsg('Asha Raman', 'Hi! Welcome to TeleConnect.', { time:Date.now() - 864e5 }), newMsg('Asha Raman', 'Click any message to reply, react, pin and more.'));
  const team = newChat('Project Team', 'group', { members:['Asha Raman', 'Vikram Das'] });
  team.msgs.push(newMsg('Vikram Das', 'Meeting at 5 pm today.'));
  const news = newChat('TeleConnect News', 'channel');
  news.msgs.push(newMsg('me', 'This is your demo channel. Only you can post here.'));
  return { user:null, dark:false, notify:true, chats:[asha, team, news, newChat('Saved Messages', 'saved')] };
}

let state;
try { state = JSON.parse(localStorage.getItem(KEY)); } catch {}
state = state || seed();
let tab = 'all', active = null, editing = null, replying = null;

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch { toast('Browser storage is full. The latest change will be lost on refresh.'); }
}
const chat = () => state.chats.find(c => c.id === active);

// ---------- Small UI helpers ----------
let toastTimer;
function toast(text) {
  const t = $('#toast');
  t.textContent = text; t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2500);
}
function open(html) {
  modal.innerHTML = `<div class="stack">${html}<button type="button" data-a="close">Close</button></div>`;
  if (!modal.open) modal.showModal();
}
const avatar = (name, photo) => `<span class="av" ${photo ? `style="background-image:url('${esc(photo)}')"` : ''}>${photo ? '' : esc([...name][0])}</span>`;
const clock = t => new Date(t).toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' });
const preview = m => m ? m.text || m.file?.name || '' : 'No messages yet';
const status = c => ({ group:`${c.members.length + 1} members`, channel:'Channel · demo', saved:'Your notes' })[c.type] || 'online (simulated)';
const readFile = file => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(file); });

function media(f) {
  const url = esc(f.url), name = esc(f.name), kind = f.type.split('/')[0];
  const view = kind === 'image' ? `<img src="${url}" alt="${name}">` : kind === 'video' ? `<video src="${url}" controls></video>` : kind === 'audio' ? `<audio src="${url}" controls></audio>` : '📄 ';
  return `${view}<a href="${url}" download="${name}">⬇ ${name}</a>`;
}

// ---------- Rendering ----------
function renderList() {
  const q = $('#search').value.toLowerCase();
  $('#tabs').innerHTML = Object.entries(TABS).map(([k, v]) => `<button data-a="tab" data-id="${k}" class="${k === tab ? 'on' : ''}">${v}</button>`).join('');
  let rows;
  if (tab === 'contacts') {
    rows = CONTACTS.filter(([n]) => n.toLowerCase().includes(q)).map(([n, p]) => `<li><button class="row" data-a="contact" data-id="${n}">${avatar(n)}<span><b>${n}</b><small>${p}</small></span></button></li>`);
  } else {
    rows = state.chats.filter(c => (tab === 'archived' ? c.archived : !c.archived) && (!['group', 'channel', 'saved'].includes(tab) || c.type === tab))
      .filter(c => (c.name + c.msgs.map(preview).join(' ')).toLowerCase().includes(q))
      .sort((a, b) => (b.msgs.at(-1)?.time || 0) - (a.msgs.at(-1)?.time || 0))
      .map(c => `<li><button class="row ${c.id === active ? 'on' : ''}" data-a="chat" data-id="${c.id}">${avatar(c.name)}<span><b>${esc(c.name)} ${c.muted ? '🔇' : ''}</b><small>${esc(preview(c.msgs.at(-1)))}</small></span>${c.unread ? `<span class="badge">${c.unread}</span>` : ''}</button></li>`);
  }
  $('#list').innerHTML = rows.join('') || '<li class="empty">🗂️<p>Nothing here yet.</p></li>';
  const u = state.user;
  if (u) $('#me').innerHTML = `${avatar(u.name, u.photo)}<span><b>${esc(u.name)}</b><br><small>@${esc(u.username)}</small></span>`;
}

function renderChat(scroll = true) {
  const c = chat();
  $('#chat').hidden = !c; $('#empty').hidden = !!c;
  $('#app').classList.toggle('open', !!c);
  if (!c) { $('#info').hidden = true; return; }
  $('#peer').innerHTML = `${avatar(c.name)}<span><b>${esc(c.name)}</b><br><small>${status(c)}</small></span>`;
  document.querySelectorAll('.callbtn').forEach(b => b.hidden = c.type !== 'personal');
  const pin = c.msgs.find(m => m.id === c.pinned);
  $('#pinned').hidden = !pin;
  $('#pinned').textContent = pin ? `📌 ${preview(pin)}` : '';
  const q = $('#find').hidden ? '' : $('#find').value.toLowerCase();
  let day = '';
  const html = c.msgs.filter(m => preview(m).toLowerCase().includes(q)).map(m => {
    const d = new Date(m.time).toDateString();
    const sep = d === day ? '' : `<div class="date">${d === new Date().toDateString() ? 'Today' : d}</div>`;
    day = d;
    const mine = m.from === 'me', quoted = c.msgs.find(x => x.id === m.reply);
    return `${sep}<div class="msg ${mine ? 'mine' : ''}" data-a="actions" data-id="${m.id}" tabindex="0">
      ${!mine && c.type === 'group' ? `<b>${esc(m.from)}</b>` : ''}${m.fwd ? '<small>Forwarded</small>' : ''}
      ${quoted ? `<blockquote>${esc(preview(quoted))}</blockquote>` : ''}${m.file ? media(m.file) : ''}
      <div>${esc(m.text)}</div>${m.react ? `<span>${m.react}</span>` : ''}
      <small>${m.edited ? 'edited ' : ''}${clock(m.time)} ${mine && c.type === 'personal' ? (m.read ? '✓✓' : '✓') : ''}</small></div>`;
  }).join('');
  const box = $('#msgs'), pos = box.scrollTop;
  box.innerHTML = (html || '<div class="empty">👋<p>No messages to show.</p></div>') + (c.typing ? '<div class="typing">typing…</div>' : '');
  box.scrollTop = scroll ? box.scrollHeight : pos;
  if (!$('#info').hidden) renderInfo();
}

function renderInfo() {
  const c = chat(), files = c.msgs.filter(m => m.file).map(m => m.file);
  const visual = f => /^(image|video)\//.test(f.type);
  $('#info').innerHTML = `<button data-a="info">✕</button>${avatar(c.name)}<h2>${esc(c.name)}</h2><small>${status(c)}</small>
    ${c.phone ? `<p>${c.phone} <small>(demo)</small></p><p>@${esc(c.name.split(' ')[0].toLowerCase())}</p>` : ''}
    ${c.type === 'group' ? `<h3>Members</h3><p>${['You', ...c.members].map(esc).join('<br>')}</p>` : ''}
    <h3>Shared media</h3><div class="grid">${files.filter(visual).map(f => f.type[0] === 'i' ? `<img src="${esc(f.url)}" alt="${esc(f.name)}">` : `<video src="${esc(f.url)}" controls></video>`).join('')}</div>
    <h3>Shared files</h3>${files.filter(f => !visual(f)).map(f => `<p><a href="${esc(f.url)}" download="${esc(f.name)}">${esc(f.name)}</a></p>`).join('') || '<small>None yet</small>'}
    <h3>Chat</h3><small>${c.msgs.length} messages · not encrypted</small><br>
    <button data-a="mute">${c.muted ? '🔔 Unmute' : '🔇 Mute'}</button><button data-a="archive">${c.archived ? '📤 Unarchive' : '🗄️ Archive'}</button><button data-a="confirm">🗑️ Delete chat</button>`;
}
const render = scroll => { renderList(); renderChat(scroll); };

// ---------- Chat and message logic ----------
function show(id) {
  if (!state.chats.some(c => c.id === id)) return;
  active = id; editing = replying = null;
  chat().unread = 0;
  if (innerWidth >= 1100) $('#info').hidden = false; // wide screens: show details panel
  $('#text').value = ''; $('#find').hidden = true; $('#context').hidden = true;
  save(); render();
}
function add(chatData) { state.chats.push(chatData); tab = 'all'; modal.close(); show(chatData.id); }

function send(extra) {
  const c = chat(), msg = newMsg('me', '', { reply:replying, ...extra });
  c.msgs.push(msg);
  replying = null; $('#context').hidden = true;
  save(); render();
  if (c.type === 'personal' || c.type === 'group') simulateReply(c.id, msg);
}

function simulateReply(id, sent) {
  const find = () => state.chats.find(c => c.id === id);
  find().typing = true; renderChat();
  setTimeout(() => {
    const c = find();
    if (!c) return; // chat was deleted meanwhile
    delete c.typing;
    sent.read = true;
    const from = c.type === 'group' ? c.members[Math.floor(Math.random() * c.members.length)] : c.name;
    c.msgs.push(newMsg(from, REPLIES[Math.floor(Math.random() * REPLIES.length)]));
    if (active !== id) c.unread++;
    if (state.notify && !c.muted) toast(`Demo message from ${from}`);
    save(); render(active === id);
  }, 1500);
}

function setContext(label) {
  $('#context').hidden = false;
  $('#context span').textContent = label;
  $('#text').focus();
}

// ---------- Click actions (buttons use data-a="name") ----------
let selected; // message chosen in the action menu
const msg = () => chat().msgs.find(m => m.id === selected);
const done = () => { save(); modal.close(); render(false); };

const actions = {
  tab: id => { tab = id; if (id === 'home') { active = null; tab = 'all'; } render(); },
  chat: show,
  contact: name => {
    const found = state.chats.find(c => c.type === 'personal' && c.name === name);
    if (found) { modal.close(); show(found.id); }
    else add(newChat(name, 'personal', { phone:CONTACTS.find(c => c[0] === name)[1] }));
  },
  back: () => { active = null; render(); },
  close: () => modal.close(),
  theme: () => { state.dark = !state.dark; applyTheme(); save(); },
  info: () => { $('#info').hidden = !$('#info').hidden; if (!$('#info').hidden) renderInfo(); },
  find: () => { const f = $('#find'); f.hidden = !f.hidden; f.value = ''; f.focus(); renderChat(); },
  jump: () => document.querySelector(`.msg[data-id="${chat().pinned}"]`)?.scrollIntoView({ behavior:'smooth', block:'center' }),
  cancel: () => { if (editing) $('#text').value = ''; editing = replying = null; $('#context').hidden = true; },
  mute: () => { chat().muted = !chat().muted; done(); },
  archive: () => { chat().archived = !chat().archived; done(); },
  confirm: () => open('<h3>Delete this chat?</h3><p>Its messages will be removed from this browser.</p><button class="primary" data-a="remove">Delete chat</button>'),
  remove: () => { state.chats = state.chats.filter(c => c.id !== active); active = null; $('#info').hidden = true; done(); },

  new: () => open(`<h3>New chat</h3>${CONTACTS.map(([n]) => `<button data-a="contact" data-id="${n}">👤 ${n}</button>`).join('')}
    <form data-form="group"><h3>New group or channel</h3><input name="name" placeholder="Name" required maxlength="40">
    ${CONTACTS.map(([n]) => `<label><input type="checkbox" name="m" value="${n}" style="width:auto"> ${n}</label>`).join('')}
    <button class="primary" name="type" value="group">Create group</button><button name="type" value="channel">Create channel</button></form>`),

  actions: id => {
    selected = id;
    const m = msg();
    open(`<div>${['👍', '❤️', '😂', '😮', '🙏'].map(e => `<button data-a="react" data-id="${e}">${e}</button>`).join('')}</div>
      <button data-a="reply">↩️ Reply</button><button data-a="forward">↪️ Forward</button><button data-a="copy">📋 Copy</button>
      <button data-a="pin">📌 ${chat().pinned === id ? 'Unpin' : 'Pin'}</button>${m.from === 'me' ? '<button data-a="edit">✏️ Edit</button>' : ''}<button data-a="del">🗑️ Delete</button>`);
  },
  react: e => { msg().react = msg().react === e ? '' : e; done(); },
  reply: () => { modal.close(); editing = null; replying = selected; setContext(`Replying to: ${preview(msg())}`); },
  edit: () => { modal.close(); replying = null; editing = selected; $('#text').value = msg().text; setContext('Editing message'); },
  del: () => { chat().msgs = chat().msgs.filter(m => m.id !== selected); done(); },
  pin: () => { chat().pinned = chat().pinned === selected ? null : selected; done(); },
  copy: () => {
    const text = preview(msg());
    modal.close();
    navigator.clipboard?.writeText(text).then(() => toast('Copied'), () => toast('Copy was blocked by the browser'));
    if (!navigator.clipboard) toast('Copy is not available in this browser');
  },
  forward: () => open(`<h3>Forward to</h3>${state.chats.map(c => `<button data-a="forwardTo" data-id="${c.id}">${esc(c.name)}</button>`).join('')}`),
  forwardTo: id => {
    const m = msg();
    state.chats.find(c => c.id === id).msgs.push(newMsg('me', m.text, { file:m.file, fwd:true }));
    modal.close(); show(id);
  },

  settings: () => open(`<h3>Settings</h3><button data-a="profile">👤 Edit profile</button><button data-a="theme">🌓 Switch dark / light mode</button>
    <button data-a="notify">🔔 Demo notifications: ${state.notify ? 'on' : 'off'}</button><button data-a="logout">🚪 Log out</button><button data-a="askReset">♻️ Reset demo data</button>
    <p class="note">Demo only: no real messaging, verification, push notifications or encryption.</p>`),
  notify: () => { state.notify = !state.notify; save(); actions.settings(); },
  logout: () => { state.user = null; save(); location.reload(); },
  askReset: () => open('<h3>Reset everything?</h3><p>Chats, profile and settings will be erased.</p><button class="primary" data-a="reset">Erase demo data</button>'),
  reset: () => { try { localStorage.removeItem(KEY); } catch {} location.reload(); },
  profile: () => open(`<h3>Edit profile</h3><form data-form="profile">${profileFields(state.user)}<button class="primary">Save profile</button></form>`)
};

document.addEventListener('click', e => {
  if (e.target.closest('a, video, audio')) return; // let media controls work
  const t = e.target.closest('[data-a]');
  if (t) actions[t.dataset.a](t.dataset.id);
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.msg')) { e.preventDefault(); actions.actions(e.target.dataset.id); } });

// Desktop keyboard shortcut: Esc closes the open chat
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#call').hidden && !modal.open && active) actions.back(); });

// ---------- Simulated calls (no microphone, camera or network is used) ----------
let call = null, callTimer;
const duration = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

function startCall(video, phase) {
  call = { id:active, name:chat().name, video, phase, mic:true, speaker:false, cam:true, secs:0 };
  $('#call').hidden = false;
  drawCall();
  if (phase === 'calling') callTimer = setTimeout(connect, 2500); // demo: contact answers
}
function connect() {
  clearTimeout(callTimer);
  call.phase = 'active';
  callTimer = setInterval(() => { call.secs++; $('#clock').textContent = duration(call.secs); }, 1000);
  drawCall();
}
function drawCall() {
  const b = (a, label) => `<button data-a="${a}">${label}</button>`;
  const text = { calling:'Calling…', incoming:'Incoming call', active:`<span id="clock">${duration(call.secs)}</span>` }[call.phase];
  const buttons = call.phase === 'incoming' ? b('accept', '✅ Accept') + b('end', '❌ Decline')
    : b('mic', call.mic ? '🎙️ Mute' : '🔇 Unmute') +
      (call.video ? b('cam', call.cam ? '📷 Camera off' : '📷 Camera on') + b('full', '⛶ Full screen') : b('speaker', call.speaker ? '🔊 Speaker on' : '🔈 Speaker off')) +
      b('end', '📵 End call');
  $('#call').innerHTML = `<small>Simulated ${call.video ? 'video' : 'voice'} call: not a real connection</small>
    <h2>${esc(call.name)}</h2><p>${text}</p>
    ${call.video && call.cam ? `<div class="screen">${avatar(call.name)}<span>Demo video<br>You</span></div>` : avatar(call.name)}
    <div class="controls">${buttons}</div>`;
}
const toggle = key => { call[key] = !call[key]; drawCall(); };

Object.assign(actions, {
  voice: () => startCall(false, 'calling'),
  video: () => startCall(true, 'calling'),
  incoming: () => startCall(false, 'incoming'),
  accept: connect,
  mic: () => toggle('mic'),
  cam: () => toggle('cam'),
  speaker: () => toggle('speaker'),
  full: () => document.fullscreenElement ? document.exitFullscreen() : $('#call').requestFullscreen?.(),
  end: () => {
    clearTimeout(callTimer); clearInterval(callTimer);
    const c = state.chats.find(x => x.id === call.id);
    c?.msgs.push(newMsg('me', `${call.video ? '🎥 Video' : '📞 Voice'} call (demo) · ${call.secs ? duration(call.secs) : 'not connected'}`));
    if (document.fullscreenElement) document.exitFullscreen();
    call = null; $('#call').hidden = true;
    save(); render();
  },
  // Demo audio message: a generated one-second tone, not a microphone recording
  audio: () => {
    const rate = 8000, bytes = new Uint8Array(44 + rate), view = new DataView(bytes.buffer);
    const tag = (at, s) => [...s].forEach((ch, i) => bytes[at + i] = ch.charCodeAt(0));
    tag(0, 'RIFF'); view.setUint32(4, 36 + rate, true); tag(8, 'WAVEfmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, rate, true); view.setUint32(28, rate, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true);
    tag(36, 'data'); view.setUint32(40, rate, true);
    for (let i = 0; i < rate; i++) bytes[44 + i] = 128 + 40 * Math.sin(i * 2 * Math.PI * 440 / rate);
    send({ file:{ name:'demo-audio.wav', type:'audio/wav', url:'data:audio/wav;base64,' + btoa(String.fromCharCode(...bytes)) } });
  }
});

// ---------- Forms ----------
const profileFields = u => `<input name="name" placeholder="Your name" required maxlength="40" value="${esc(u?.name)}">
  <input name="username" placeholder="Username (letters, numbers, _)" required pattern="[A-Za-z0-9_]{3,20}" value="${esc(u?.username)}">
  <label class="note">Profile picture (under 1 MB)<input name="photo" type="file" accept="image/*"></label>`;

function login(step, phone) {
  const body = {
    phone:`<p>Enter your phone number</p><div class="phone"><select name="code" aria-label="Country code"><option value="+91">🇮🇳 +91</option><option value="+1">🇺🇸 +1</option><option value="+44">🇬🇧 +44</option><option value="+971">🇦🇪 +971</option><option value="+65">🇸🇬 +65</option></select>
      <input name="phone" type="tel" placeholder="Phone number" required pattern="[0-9 ]{6,15}"></div><button class="primary">Send code</button>`,
    otp:`<p>Your demo code is <b>12345</b>. No SMS was sent.</p><input name="otp" inputmode="numeric" placeholder="Enter code" required><button class="primary">Verify</button>`,
    setup:`<p>Create your profile</p>${profileFields()}<button class="primary">Start messaging</button>`
  }[step];
  $('#login').innerHTML = `<form data-form="${step}" data-phone="${esc(phone)}"><h1>🔷 TeleConnect</h1>${body}<p class="note">Sign-in is simulated on this device. It does not verify your identity or create a real account.</p></form>`;
}

document.addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target, data = new FormData(form, e.submitter), kind = form.dataset.form;
  if (form.id === 'composer') {
    const text = $('#text').value.trim();
    if (!text) return;
    $('#text').value = '';
    if (editing) {
      const m = chat().msgs.find(m => m.id === editing);
      if (m) Object.assign(m, { text, edited:true });
      actions.cancel(); $('#text').value = ''; save(); render(false);
    } else send({ text });
  } else if (kind === 'phone') login('otp', `${data.get('code')} ${data.get('phone')}`);
  else if (kind === 'otp') data.get('otp') === '12345' ? login('setup', form.dataset.phone) : toast('Wrong code. Enter 12345.');
  else if (kind === 'group') {
    const type = data.get('type') || 'group', members = data.getAll('m'), name = data.get('name').trim();
    if (!name) return toast('Enter a name');
    if (type === 'group' && !members.length) return toast('Choose at least one member');
    add(newChat(name, type, { members }));
  } else { // setup or profile
    const file = data.get('photo'), name = data.get('name').trim();
    if (!name) return toast('Enter your name');
    if (file?.size > 1e6) return toast('Choose a picture under 1 MB');
    const photo = file?.size ? await readFile(file) : state.user?.photo;
    state.user = { name, username:data.get('username'), photo, phone:state.user?.phone || form.dataset.phone };
    save(); modal.close(); start();
  }
});

// ---------- Inputs ----------
$('#search').oninput = renderList;
$('#find').oninput = () => renderChat();
$('#file').onchange = async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (file.size > 1.5e6) return toast('Demo limit: files up to 1.5 MB');
  const id = active, url = await readFile(file);
  if (id !== active) return;
  editing = null;
  send({ file:{ name:file.name, type:file.type || 'application/octet-stream', url } });
};

// ---------- Start ----------
const applyTheme = () => document.documentElement.classList.toggle('dark', state.dark);
function start() {
  applyTheme();
  $('#login').hidden = !!state.user;
  $('#app').hidden = !state.user;
  state.chats.forEach(c => delete c.typing);
  if (state.user) { render(); if (innerWidth > 600 && !active) show((state.chats.find(c => !c.archived) || state.chats[0])?.id); } else login('phone');
}
start();
