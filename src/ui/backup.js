// Backup & restore UI: copy a save code, save/share it as a file, or restore from a code or file.
import { h } from './dom.js';
import { modal, confirmBox, toast } from './common.js';
import { sfx } from './sound.js';
import { save, replaceSave, markBackedUp } from '../save.js';
import { encodeSave, decodeSave, describeSave } from '../saveio.js';

const fileName = () => `lanternfall-save-${new Date().toISOString().slice(0, 10)}.txt`;

export function lastBackupText() {
  if (!save.lastBackup) return 'Not yet backed up';
  const d = Math.floor((Date.now() - save.lastBackup) / 864e5);
  return `Last backed up ${d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`}`;
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  // older iOS: select a hidden textarea and copy
  const ta = h('textarea', { readonly: '', style: 'position:fixed;left:-9999px;top:0;opacity:0' });
  ta.value = text;
  document.body.append(ta);
  ta.select(); ta.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch {}
  ta.remove();
  return ok;
}

/** Copy the save code to the clipboard (shows the code to copy by hand if the browser refuses). */
export async function copySaveCode(onDone) {
  const code = encodeSave(save);
  if (await copyText(code)) {
    markBackedUp(); sfx('coin');
    toast('Save code copied. Paste it somewhere safe — a note, a message to yourself, or an email.', 4200);
    onDone && onDone();
    return;
  }
  // fall back: show it selectable
  const ta = h('textarea', { class: 'bk-code', readonly: '' }); ta.value = code;
  const m = modal(h('div', { class: 'confirm parchment panel' }, h('h3', { class: 't-deco' }, 'Your Save Code'), h('p', {}, 'Press and hold to select it all, then copy.'), ta,
    h('div', { class: 'row-btns' }, h('button', { class: 'btn small primary', onclick: () => { markBackedUp(); m.close(); onDone && onDone(); } }, 'Done'))));
  setTimeout(() => { ta.focus(); ta.select(); }, 300);
}

/** Save the code as a file: the share sheet on phones (Save to Files, AirDrop, Messages…), a download elsewhere. */
export async function shareSaveFile(onDone) {
  const code = encodeSave(save);
  const file = new File([code + '\n'], fileName(), { type: 'text/plain' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Lanternfall save' });
      markBackedUp(); sfx('coin'); toast('Chronicle saved.'); onDone && onDone();
      return;
    }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const url = URL.createObjectURL(file);
  const a = h('a', { href: url, download: file.name, style: 'display:none' });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  markBackedUp(); sfx('coin'); toast(`Saved as ${file.name}.`, 3200); onDone && onDone();
}

/** Restore from a pasted code or a chosen file; reloads the game on success. */
export function restoreSave() {
  sfx('tap');
  const ta = h('textarea', { class: 'bk-code', placeholder: 'Paste your save code here (it begins with LF1-)', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' });
  const err = h('div', { class: 'bk-err' });
  const fileIn = h('input', { type: 'file', accept: '.txt,text/plain', style: 'display:none' });
  let m;
  const attempt = async (text) => {
    const r = decodeSave(text);
    if (!r.ok) { sfx('deny'); err.textContent = r.error; return; }
    err.textContent = '';
    const replacing = save.started ? ' Your current chronicle on this phone will be replaced.' : '';
    if (!(await confirmBox('Restore this chronicle?', `${describeSave(r.data)}.${replacing}`, 'Restore', 'Cancel'))) return;
    m.close();
    replaceSave(r.data);
    sfx('legendaryGlow');
    toast('Chronicle restored.');
    setTimeout(() => location.reload(), 700);
  };
  fileIn.addEventListener('change', async () => { const f = fileIn.files && fileIn.files[0]; if (f) attempt(await f.text()); fileIn.value = ''; });
  m = modal(h('div', { class: 'confirm parchment panel' },
    h('h3', { class: 't-deco' }, 'Restore a Save'),
    h('p', {}, 'Paste a save code, or open a save file you kept.'),
    ta, err, fileIn,
    h('div', { class: 'row-btns' },
      h('button', { class: 'btn small', onclick: () => { sfx('tap'); fileIn.click(); } }, 'Open file'),
      h('button', { class: 'btn small primary', onclick: () => attempt(ta.value) }, 'Restore'))));
}
