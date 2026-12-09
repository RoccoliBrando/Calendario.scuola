/* Calendario Circolari I.T.T.S. Belluzzi da Vinci
 * Login email/password, upload allegati (PDF/DOC/ODT/HTML...), estrazione testo,
 * sincronizzazione Gmail. Tutto via API REST.
 */
(() => {
  'use strict';
  const CATS = {
    circolare: { label: 'Circolare', color: 'var(--c-circolare)' },
    docenti:   { label: 'Impegno docenti', color: 'var(--c-docenti)' },
    studenti:  { label: 'Impegno studenti', color: 'var(--c-studenti)' },
    riunione:  { label: 'Riunione / Collegio', color: 'var(--c-riunione)' },
    scadenza:  { label: 'Scadenza', color: 'var(--c-scadenza)' }
  };
  const AUD = { docenti: 'Docenti', studenti: 'Studenti', tutti: 'Tutti' };
  const API = '/api/events', AUTH = '/api/auth';

  const $ = id => document.getElementById(id);
  const pad = n => String(n).padStart(2, '0');
  const toISO = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  const fromISO = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
  const fmtLong = iso => fromISO(iso).toLocaleDateString('it-IT', { weekday:'long', day:'numeric', month:'long', year:'numeric' });
  const fmtShort = iso => fromISO(iso).toLocaleDateString('it-IT', { day:'numeric', month:'short' });
  const el = (tag, props = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') e.className = v;
      else if (k === 'style') e.style.cssText = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    kids.flat().forEach(k => e.append(k instanceof Node ? k : document.createTextNode(k)));
    return e;
  };
  const safeUrl = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
  let toastT;
  const toast = msg => { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400); };
  const isReadable = (mt, name) => /^(application\/(pdf|msword|vnd\.(openxmlformats-officedocument\.wordprocessingml\.document|oasis\.opendocument\.text|ms-excel|openxmlformats-officedocument\.spreadsheetml\.sheet)|rtf)|text\/(html|plain|csv))/.test(mt) || /\.(pdf|docx?|odt|rtf|html?|txt|csv)$/i.test(name);
  const fmtSize = b => b < 1024 ? b+' B' : b < 1048576 ? (b/1024).toFixed(1)+' KB' : (b/1048576).toFixed(1)+' MB';

  async function api(path, opts = {}) {
    const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', ...opts });
    let data = null;
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) { try { data = await res.json(); } catch { data = null; } }
    if (!res.ok) { const err = new Error((data && data.error) || `Errore ${res.status}`); err.status = res.status; throw err; }
    return data;
  }

  const today = new Date();
  const state = { events: [], currentUser: null, cursor: new Date(today.getFullYear(), today.getMonth(), 1), selected: toISO(today), editingId: null, loading: false };

  const myEmail = () => state.currentUser?.email?.toLowerCase() || '';
  const isSignedByMe = ev => (ev.signatures || []).some(s => (s.email || '').toLowerCase() === myEmail());
  const needsMySign = ev => ev.needsSign && !isSignedByMe(ev);
  const onDay = (ev, iso) => ev.start <= iso && iso <= (ev.end || ev.start);

  function filtered() {
    const q = $('q').value.trim().toLowerCase();
    const cat = $('fCat').value, aud = $('fAud').value, onlyU = $('fUnsigned').checked;
    return state.events.filter(ev => {
      if (cat !== 'all' && ev.cat !== cat) return false;
      if (aud !== 'all' && ev.audience !== aud) return false;
      if (onlyU && !needsMySign(ev)) return false;
      if (q && !(`${ev.title} ${ev.num} ${ev.desc}`.toLowerCase().includes(q))) return false;
      return true;
    });
  }

  function renderUserbox() {
    const box = $('userbox'); if (!box) return; box.replaceChildren();
    if (state.currentUser) {
      box.append(el('span', { class: 'uname' }, state.currentUser.name), el('span', { class: 'uemail' }, state.currentUser.email), el('button', { onclick: logout }, 'Esci'));
    } else {
      box.append(el('button', { class: 'primary', onclick: () => openAuth('login') }, 'Accedi'), el('button', { onclick: () => openAuth('register') }, 'Registrati'));
    }
  }

  function renderCalendar() {
    const cur = state.cursor;
    $('monthTitle').textContent = cur.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
    const grid = $('grid'); grid.replaceChildren();
    ['Lun','Mar','Mer','Gio','Ven','Sab','Dom'].forEach(n => grid.append(el('div', { class: 'dow' }, n)));
    const first = new Date(cur.getFullYear(), cur.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7;
    const start = new Date(cur.getFullYear(), cur.getMonth(), 1 - offset);
    const evs = filtered(), todayISO = toISO(today);
    for (let i = 0; i < 42; i++) {
      const dt = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const iso = toISO(dt);
      const dayEvs = evs.filter(e => onDay(e, iso));
      const cell = el('div', { class: 'day'+(dt.getMonth()!==cur.getMonth()?' other':'')+(iso===todayISO?' today':'')+(iso===state.selected?' selected':''), role:'button', tabindex:'0', 'aria-label': fmtLong(iso)+`, ${dayEvs.length} eventi`, onclick: () => { state.selected = iso; render(); }, ondblclick: () => openDialog(null, iso), onkeydown: e => { if (e.key==='Enter') { state.selected = iso; render(); } } },
        el('span', { class: 'num' }, String(dt.getDate())),
        el('button', { class: 'add', title: 'Aggiungi', onclick: e => { e.stopPropagation(); openDialog(null, iso); } }, '+'));
      dayEvs.slice(0, 3).forEach(ev => cell.append(el('span', { class: 'chip'+(needsMySign(ev)?' unsigned':''), style: `background:${CATS[ev.cat]?.color||'var(--brand)'}`, title: ev.title }, (ev.num?`n.${ev.num} `:'')+ev.title)));
      if (dayEvs.length > 3) cell.append(el('span', { class: 'more' }, `+${dayEvs.length-3} altri`));
      grid.append(cell);
    }
    const y = cur.getFullYear(), m = cur.getMonth();
    const inMonth = evs.filter(e => { const s = fromISO(e.start), f = fromISO(e.end||e.start); return s <= new Date(y,m+1,0) && f >= new Date(y,m,1); });
    $('stTot').textContent = state.loading ? '…' : inMonth.length;
    $('stSign').textContent = state.currentUser ? state.events.filter(needsMySign).length : '—';
  }

  function renderDay() {
    $('dayTitle').textContent = fmtLong(state.selected);
    const list = filtered().filter(e => onDay(e, state.selected));
    $('daySub').textContent = state.loading ? 'Caricamento…' : list.length ? `${list.length} element${list.length===1?'o':'i'}` : 'Nessun evento';
    const box = $('dayList'); box.replaceChildren();
    if (state.loading) { box.append(el('div', { class: 'empty' }, 'Caricamento…')); return; }
    if (!list.length) { box.append(el('div', { class: 'empty' }, state.currentUser ? 'Nessuna circolare. Usa il pulsante per aggiungerne.' : 'Nessuna circolare. Accedi per aggiungere.')); return; }
    list.forEach(ev => {
      const c = CATS[ev.cat] || { label: ev.cat, color: 'var(--brand)' };
      const card = el('div', { class: 'card', style: `border-left-color:${c.color}` });
      card.append(el('h4', {}, (ev.num?`Circ. n. ${ev.num} – `:'')+ev.title));
      card.append(el('div', {}, el('span', { class: 'tag', style: `background:${c.color}` }, c.label), el('span', { class: 'tag gray' }, '👥 '+(AUD[ev.audience]||ev.audience)), ev.needsSign ? el('span', { class: 'tag gray' }, '✎ Firma richiesta') : ''));
      card.append(el('div', { class: 'meta', style: 'margin-top:6px' }, '📅 '+fmtShort(ev.start)+(ev.end&&ev.end!==ev.start?' → '+fmtShort(ev.end):'')));
      if (ev.desc) card.append(el('p', {}, ev.desc));
      const url = safeUrl(ev.link);
      if (url) card.append(el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', class: 'meta' }, '📎 Apri PDF (link)'));
      // Allegati
      const atts = ev.attachments || [];
      if (atts.length) {
        const ab = el('div', { class: 'attach-list' });
        atts.forEach(a => {
          const item = el('div', { class: 'attach-item' });
          item.append(el('a', { href: `/api/attachments/${a.id}`, target: '_blank', rel: 'noopener', class: 'meta' }, `📎 ${a.originalName} (${fmtSize(a.size)})`));
          if (isReadable(a.mimeType, a.originalName)) item.append(el('button', { class: 'small', style: 'margin-left:6px', title: 'Leggi testo', onclick: () => readAttachment(a.id, a.originalName) }, '📖'));
          if (state.currentUser) item.append(el('button', { class: 'small danger', style: 'margin-left:4px', onclick: () => deleteAttachment(a.id, ev.id) }, '✕'));
          ab.append(item);
        });
        card.append(ab);
      }
      if (ev.needsSign) {
        const sigs = el('div', { class: 'sigs' });
        const arr = ev.signatures || [];
        if (arr.length) sigs.append(el('b', {}, `Firmato da ${arr.length}: `), arr.map(s => `${s.name} (${new Date(s.at).toLocaleString('it-IT',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})})`).join(' · '));
        else sigs.append('Nessuna firma.');
        card.append(sigs);
      }
      const act = el('div', { class: 'actions' });
      if (ev.needsSign && state.currentUser) act.append(isSignedByMe(ev) ? el('button', { class: 'small', onclick: () => unsign(ev.id) }, '↩ Revoca firma') : el('button', { class: 'small ok', onclick: () => sign(ev.id) }, '✎ Firma'));
      else if (ev.needsSign && !state.currentUser) act.append(el('button', { class: 'small ok', onclick: () => openAuth('login') }, '🔒 Accedi per firmare'));
      if (state.currentUser) { act.append(el('button', { class: 'small', onclick: () => openDialog(ev.id) }, '✏️ Modifica')); act.append(el('button', { class: 'small danger', onclick: () => remove(ev.id) }, '🗑 Elimina')); }
      card.append(act); box.append(card);
    });
  }

  function renderLegend() {
    const lg = $('legend'); lg.replaceChildren();
    Object.values(CATS).forEach(c => lg.append(el('span', {}, el('i', { style: `background:${c.color}` }), c.label)));
    if (state.currentUser) lg.append(el('span', {}, '✎ = da firmare da me'));
  }
  function render() { renderUserbox(); renderCalendar(); renderDay(); renderLegend(); }

  async function loadEvents() {
    state.loading = true; renderCalendar();
    try { const d = await api(API); state.events = Array.isArray(d.events) ? d.events : (Array.isArray(d) ? d : []); }
    catch (e) { toast(`Errore caricamento: ${e.message}`); state.events = []; }
    finally { state.loading = false; render(); }
  }
  async function loadMe() { try { const d = await api(`${AUTH}/me`); state.currentUser = d.user || null; } catch { state.currentUser = null; } renderUserbox(); }

  function requireAuth() { if (state.currentUser) return true; toast('Devi accedere'); openAuth('login'); return false; }

  async function sign(id) { if (!requireAuth()) return; const ev = state.events.find(e => e.id===id); if (!ev||isSignedByMe(ev)) return; try { const d = await api(`${API}/${id}/sign`, { method:'POST', body:'{}' }); const i = state.events.findIndex(e=>e.id===id); if (i>=0) state.events[i]=d.event; render(); toast('Firma registrata ✔'); } catch (e) { toast(`Errore: ${e.message}`); } }
  async function unsign(id) { if (!requireAuth()) return; try { const d = await api(`${API}/${id}/sign`, { method:'DELETE' }); const i = state.events.findIndex(e=>e.id===id); if (i>=0) state.events[i]=d.event; render(); toast('Firma revocata'); } catch (e) { toast(`Errore: ${e.message}`); } }
  async function remove(id) { if (!requireAuth()) return; const ev = state.events.find(e=>e.id===id); if (!ev||!confirm(`Eliminare "${ev.title}"?`)) return; try { await api(`${API}/${id}`, { method:'DELETE' }); state.events = state.events.filter(e=>e.id!==id); render(); toast('Eliminato'); } catch (e) { toast(`Errore: ${e.message}`); } }

  const dlg = $('dlg');
  function openDialog(id, presetDate) {
    if (!requireAuth()) return;
    state.editingId = id;
    const ev = id ? state.events.find(e => e.id===id) : null;
    $('dlgTitle').textContent = ev ? 'Modifica elemento' : 'Nuova circolare / impegno';
    $('fTitle').value = ev?.title||''; $('fNum').value = ev?.num||''; $('fCategory').value = ev?.cat||'circolare';
    $('fStart').value = ev?.start||presetDate||state.selected; $('fEnd').value = ev?.end||'';
    $('fAudience').value = ev?.audience||'docenti'; $('fLink').value = ev?.link||'';
    $('fDesc').value = ev?.desc||''; $('fSign').checked = ev ? ev.needsSign : true;
    renderDialogAttachments(ev); $('fFiles').value = '';
    dlg.showModal(); $('fTitle').focus();
  }

  function renderDialogAttachments(ev) {
    const box = $('fAttachList'); box.replaceChildren();
    const atts = ev?.attachments || [];
    if (!atts.length) { box.append(el('span', { class: 'meta' }, 'Nessun allegato.')); return; }
    atts.forEach(a => {
      const item = el('div', { class: 'attach-item' });
      item.append(el('a', { href: `/api/attachments/${a.id}`, target: '_blank', rel: 'noopener', class: 'meta' }, `📎 ${a.originalName} (${fmtSize(a.size)})`));
      if (isReadable(a.mimeType, a.originalName)) item.append(el('button', { class: 'small', style: 'margin-left:6px', onclick: () => readAttachment(a.id, a.originalName) }, '📖'));
      item.append(el('button', { class: 'small danger', style: 'margin-left:4px', onclick: () => deleteAttachment(a.id, ev.id) }, '✕'));
      box.append(item);
    });
  }

  async function deleteAttachment(attId, eventId) {
    if (!requireAuth()) return; if (!confirm('Eliminare allegato?')) return;
    try { await api(`/api/attachments/${attId}`, { method: 'DELETE' }); const ev = state.events.find(e=>e.id===eventId); if (ev) ev.attachments = (ev.attachments||[]).filter(a=>a.id!==attId); const ed = state.editingId===eventId ? state.events.find(e=>e.id===eventId) : null; if (ed && $('dlg').open) renderDialogAttachments(ed); render(); toast('Allegato eliminato'); } catch (e) { toast(`Errore: ${e.message}`); }
  }

  async function readAttachment(attId, name) {
    $('readerTitle').textContent = `📖 ${name}`;
    $('readerBody').replaceChildren(el('div', { class: 'meta' }, 'Estrazione testo…'));
    $('readerDlg').showModal();
    try {
      const d = await api(`/api/attachments/${attId}/text`);
      const body = $('readerBody'); body.replaceChildren();
      if (d.hasText && d.text) body.append(el('pre', { class: 'reader-text' }, d.text));
      else body.append(el('div', { class: 'empty' }, 'Nessun testo estratto. Potrebbe essere un\'immagine o un PDF scansionato senza OCR. Usa il link per aprirlo.'));
    } catch (e) { $('readerBody').replaceChildren(el('div', { class: 'empty' }, `Errore: ${e.message}`)); }
  }

  async function uploadAttachments(eventId) {
    const files = $('fFiles').files; if (!files || !files.length) return null;
    const fd = new FormData(); for (const f of files) fd.append('files', f);
    const res = await fetch(`${API}/${eventId}/attachments`, { method: 'POST', body: fd, credentials: 'same-origin' });
    if (!res.ok) { let m = `Errore upload (${res.status})`; try { const d = await res.json(); if (d.error) m = d.error; } catch {} throw new Error(m); }
    return await res.json();
  }

  $('form').addEventListener('submit', async e => {
    e.preventDefault();
    const start = $('fStart').value, end = $('fEnd').value;
    if (!start) return;
    if (end && end < start) { toast('Data fine non può precedere inizio'); return; }
    const link = $('fLink').value.trim();
    if (link && !safeUrl(link)) { toast('Link deve iniziare con http:// o https://'); return; }
    const payload = { title: $('fTitle').value.trim(), num: $('fNum').value.trim(), cat: $('fCategory').value, start, end, audience: $('fAudience').value, link, desc: $('fDesc').value.trim(), needsSign: $('fSign').checked };
    if (!payload.title) return;
    $('saveBtn').disabled = true;
    try {
      let saved;
      if (state.editingId) { const d = await api(`${API}/${state.editingId}`, { method:'PUT', body: JSON.stringify(payload) }); saved = d.event; const i = state.events.findIndex(e=>e.id===state.editingId); if (i>=0) state.events[i]=saved; toast('Salvato'); }
      else { const d = await api(API, { method:'POST', body: JSON.stringify(payload) }); saved = d.event; state.events.push(saved); toast('Aggiunto'); }
      if ($('fFiles').files.length > 0) { try { const u = await uploadAttachments(saved.id); if (u) { saved = u.event; const i = state.events.findIndex(e=>e.id===saved.id); if (i>=0) state.events[i]=saved; toast(`${u.uploaded} allegato/i`); } } catch (ue) { toast(`Salvato, upload fallito: ${ue.message}`); } }
      state.selected = start; state.cursor = new Date(fromISO(start).getFullYear(), fromISO(start).getMonth(), 1);
      dlg.close(); render();
    } catch (err) { if (err.status===401) { toast('Sessione scaduta'); openAuth('login'); } else toast(`Errore: ${err.message}`); }
    finally { $('saveBtn').disabled = false; }
  });
  $('cancelBtn').onclick = () => dlg.close();

  // Auth dialog
  const authDlg = $('authDlg'); let authMode = 'login';
  function openAuth(mode) {
    authMode = mode;
    $('authTitle').textContent = mode==='login' ? 'Accedi' : 'Crea account';
    $('authName').value=''; $('authEmail').value=''; $('authPass').value=''; $('authError').textContent='';
    $('nameWrap').hidden = mode==='login';
    $('authSubmit').textContent = mode==='login' ? 'Accedi' : 'Registrati';
    $('authToggle').textContent = mode==='login' ? 'Non hai account? Registrati' : 'Hai account? Accedi';
    authDlg.showModal(); ($('authEmail')||$('authName')).focus();
  }
  $('authForm').addEventListener('submit', async e => {
    e.preventDefault(); $('authError').textContent='';
    const email = $('authEmail').value.trim(), password = $('authPass').value;
    if (!email||!password) { $('authError').textContent='Email e password obbligatorie'; return; }
    $('authSubmit').disabled = true;
    try {
      const path = authMode==='login' ? `${AUTH}/login` : `${AUTH}/register`;
      const body = authMode==='login' ? { email, password } : { name: $('authName').value.trim(), email, password };
      if (authMode==='register' && !body.name) { $('authError').textContent='Nome obbligatorio'; return; }
      const d = await api(path, { method:'POST', body: JSON.stringify(body) });
      state.currentUser = d.user; authDlg.close();
      toast(authMode==='login' ? `Bentornato, ${d.user.name}` : `Account creato: ${d.user.name}`);
      render();
    } catch (err) { $('authError').textContent = err.message; }
    finally { $('authSubmit').disabled = false; }
  });
  $('authCancel').onclick = () => authDlg.close();
  $('authToggle').onclick = () => openAuth(authMode==='login' ? 'register' : 'login');
  async function logout() { try { await api(`${AUTH}/logout`, { method:'POST' }); } catch {} state.currentUser = null; toast('Disconnesso'); render(); }

  // Gmail
  const gmailDlg = $('gmailDlg');
  function openGmail() { if (!requireAuth()) return; $('gmailError').textContent=''; $('gmailStatus').textContent='Caricamento…'; gmailDlg.showModal(); loadGmailConfig(); }
  async function loadGmailConfig() {
    try { const d = await api('/api/gmail/config'); const c = d.config;
      if (c) { $('gEmail').value=c.email; $('gPass').value=''; $('gPass').placeholder='•••••••••••••••• (inserisci per aggiornare)'; $('gFolder').value=c.folder; $('gFrom').value=c.filterFrom; $('gSubject').value=c.filterSubject; $('gDays').value=c.syncDays; const l=c.lastSyncAt?new Date(c.lastSyncAt).toLocaleString('it-IT'):'mai'; $('gmailStatus').textContent=`Ultima sync: ${l} — ${c.lastSyncCount} email`; }
      else $('gmailStatus').textContent='Nessuna configurazione.';
    } catch (e) { $('gmailStatus').textContent=`Errore: ${e.message}`; }
  }
  async function saveGmailConfig() {
    const email = $('gEmail').value.trim(), pass = $('gPass').value.replace(/\s/g,'');
    if (!email) { $('gmailError').textContent='Email obbligatoria'; return; }
    if (pass.length<8) { $('gmailError').textContent='App password non valida'; return; }
    $('gmailError').textContent=''; $('gmailSave').disabled=true;
    try { const d = await api('/api/gmail/config', { method:'POST', body: JSON.stringify({ email, appPassword: pass, folder: $('gFolder').value.trim()||'INBOX', filterFrom: $('gFrom').value.trim(), filterSubject: $('gSubject').value.trim()||'circolare', syncDays: parseInt($('gDays').value,10)||30 }) });
      const l=d.config.lastSyncAt?new Date(d.config.lastSyncAt).toLocaleString('it-IT'):'mai';
      $('gmailStatus').textContent=`Salvata. Ultima sync: ${l} (${d.config.lastSyncCount}).`; $('gPass').value=''; toast('Config Gmail salvata');
    } catch (e) { $('gmailError').textContent=e.message; } finally { $('gmailSave').disabled=false; }
  }
  async function syncGmailNow() {
    $('gmailError').textContent=''; $('gmailSync').disabled=true; $('gmailStatus').textContent='Sincronizzazione…';
    try { const d = await api('/api/gmail/sync', { method:'POST', body:'{}' });
      $('gmailStatus').textContent=`Completata: ${d.imported} importate, ${d.skipped} saltate.` + (d.errors?.length ? ` Errori: ${d.errors.length}.` : '');
      toast(`${d.imported} email da Gmail`); await loadEvents();
    } catch (e) { $('gmailError').textContent=e.message; $('gmailStatus').textContent=''; } finally { $('gmailSync').disabled=false; }
  }

  // Export/import
  $('exportBtn').onclick = async () => { if (!requireAuth()) return; try { const arr = await api(`${API}/export`); const blob = new Blob([JSON.stringify(arr,null,2)], { type:'application/json' }); const a = el('a', { href: URL.createObjectURL(blob), download: `circolari-${toISO(new Date())}.json` }); document.body.append(a); a.click(); a.remove(); toast('Backup scaricato'); } catch (e) { toast(`Errore: ${e.message}`); } };
  $('importBtn').onclick = () => { if (!requireAuth()) return; $('importFile').click(); };
  $('importFile').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const arr = JSON.parse(await f.text()); if (!Array.isArray(arr)) throw 0; const d = await api(`${API}/import`, { method:'POST', body: JSON.stringify(arr) }); toast(`${d.imported} importati`); await loadEvents(); } catch (err) { toast(err?.message||'File non valido'); } e.target.value=''; };

  // ---------- Crea evento da documento (AI parsing) ----------
  async function parseDocumentAndCreate(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;

    toast('Analisi documento in corso...');
    state.editingId = null;
    $('dlgTitle').textContent = 'Analisi documento...';
    $('fTitle').value = ''; $('fTitle').placeholder = 'Analisi in corso...';
    $('fNum').value = ''; $('fCategory').value = 'circolare';
    $('fStart').value = toISO(today); $('fEnd').value = '';
    $('fAudience').value = 'tutti'; $('fLink').value = '';
    $('fDesc').value = 'Analisi del documento in corso, attendere...'; $('fSign').checked = true;
    $('fFiles').value = '';
    renderDialogAttachments(null);
    $('saveBtn').disabled = true;
    dlg.showModal();

    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/parse-document', { method: 'POST', body: fd, credentials: 'same-origin' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Errore ${res.status}`);

      $('dlgTitle').textContent = 'Evento da documento (verifica e salva)';
      $('fTitle').value = data.title || '';
      $('fTitle').placeholder = 'Es. Convocazione Collegio Docenti';
      $('fNum').value = data.num || '';
      $('fCategory').value = data.cat || 'circolare';
      $('fStart').value = data.start || toISO(today);
      $('fEnd').value = data.end || '';
      $('fAudience').value = data.audience || 'tutti';
      let desc = data.desc || '';
      if (data.timeInfo && desc && !desc.includes(data.timeInfo)) desc = `Orario: ${data.timeInfo}\n${desc}`;
      $('fDesc').value = desc;
      $('fSign').checked = data.needsSign !== false;

      // Imposta il file nel campo allegati per il caricamento al salvataggio
      try { const dt = new DataTransfer(); dt.items.add(file); $('fFiles').files = dt.files; } catch {}

      $('saveBtn').disabled = false;
      toast('Documento analizzato! Verifica i campi e salva.');
      $('fTitle').focus();
    } catch (err) {
      toast(`Errore analisi: ${err.message}`);
      dlg.close();
    } finally {
      $('saveBtn').disabled = false;
    }
  }

  function init() {
    Object.entries(CATS).forEach(([k,c]) => { $('fCat').append(el('option', { value:k }, c.label)); $('fCategory').append(el('option', { value:k }, c.label)); });
    $('prev').onclick = () => { state.cursor = new Date(state.cursor.getFullYear(), state.cursor.getMonth()-1, 1); renderCalendar(); };
    $('next').onclick = () => { state.cursor = new Date(state.cursor.getFullYear(), state.cursor.getMonth()+1, 1); renderCalendar(); };
    $('today').onclick = () => { state.cursor = new Date(today.getFullYear(), today.getMonth(), 1); state.selected = toISO(today); render(); };
    $('newBtn').onclick = () => openDialog(null, state.selected);
    $('addDay').onclick = () => openDialog(null, state.selected);
    $('gmailBtn').onclick = openGmail;
    $('gmailCancel').onclick = () => gmailDlg.close();
    $('gmailSave').onclick = saveGmailConfig;
    $('gmailSync').onclick = syncGmailNow;
    $('readerClose').onclick = () => $('readerDlg').close();
    $('parseDocBtn').onclick = () => { if (requireAuth()) $('parseDocFile').click(); };
    $('parseDocFile').onchange = parseDocumentAndCreate;
    ['q','fCat','fAud','fUnsigned'].forEach(id => $(id).addEventListener('input', render));
    renderCalendar();
    Promise.all([loadMe(), loadEvents()]).then(render);
  }
  init();
})();
