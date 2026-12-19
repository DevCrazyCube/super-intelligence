/* Checks for pictures in a session's box on the computer (addImages in ui/app.js), on the example world:
     SI_SHOTS_OUT=/tmp/paste-shots sh scripts/shots/take.sh scripts/shots/paste.js
   Prints SI_TEST> {...} with every check; "fail" lists the ones that didn't pass. A screenshot pasted into the box
   shows at once and is saved under ~/.agents/si/pastes; Send waits for that and keeps your words; the message points
   the agent at the file. The paperclip here still opens Files (on the phone it opens the phone's picker:
   phone-tour.js). */
(async () => {
  const w = ms => new Promise(r => setTimeout(r, ms));
  const until = async (f, ms = 8000) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await w(100)) if (f()) return true; return !!f() };
  const out = { fail: [] }; const ok = (k, v, seen) => { out[k] = v ? true : (seen === undefined ? false : seen); if (!v) out.fail.push(k) };
  await until(() => SS.rorb1, 30000);
  const s = SS.rorb1; go('session-' + s.id); await w(1200);
  const box = () => document.querySelector('.pane.on .comp .ci');

  // a 64×48 picture, as a screenshot on the clipboard
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 48;
  const g = cv.getContext('2d'); g.fillStyle = '#7c6cf0'; g.fillRect(0, 0, 64, 48); g.fillStyle = '#ff7eaa'; g.fillRect(16, 12, 32, 24);
  const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
  const dt = new DataTransfer(); dt.items.add(new File([blob], 'image.png', { type: 'image/png' }));
  box().focus(); box().value = 'Look at this';
  box().dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  // at once, before the computer has it: in the box, faded; Send waits and keeps the words
  ok('paste-shows-at-once', s.att.length === 1 && s.att[0].up === 1 && !!document.querySelector('.pane.on .comp .att .im.up img'), s.att);
  document.querySelector('.pane.on .comp [data-a=send]').click();
  ok('send-waits-for-it', s.att.length === 1 && box().value === 'Look at this' && !s.msgs.some(m => m.r === 'u' && /Look at this/.test(m.x || '')));
  ok('saved', await until(() => s.att[0] && !s.att[0].up && /\/\.agents\/si\/pastes\/\d{8}-\d{6}-[0-9a-f]{6}\.png$/.test(s.att[0].p)), s.att);
  const p = s.att[0] && s.att[0].p;
  const back = p ? await APP.readImage(p) : null;
  ok('saved-as-pasted', back && back.type === 'image/png' && back.bytes && back.bytes.length === blob.size, back && { type: back.type, n: back.bytes && back.bytes.length, want: blob.size });
  ok('not-faded-now', !document.querySelector('.pane.on .comp .att .im.up') && !!document.querySelector('.pane.on .comp .att .im img'));
  document.querySelector('.pane.on .comp [data-a=send]').click();
  ok('sent-with-it', await until(() => s.msgs.some(m => m.r === 'u' && (m.x || '').startsWith('Look at this') && (m.x || '').includes('@' + p)), 30000) && s.att.length === 0,
    { msgs: s.msgs.filter(m => m.r === 'u').map(m => m.x).slice(-2), pend: s.pend, att: s.att, box: box() && box().value });
  // only images come back that way
  const no = await APP.readImage('/etc/passwd');
  ok('read-image-only-images', !!(no && no.error), no);

  // the paperclip opens Files to pick from, as before
  document.querySelector('.pane.on .comp [data-a=attach]').click(); await w(900);
  ok('paperclip-opens-files', location.hash === '#files' && fm.pick && fm.pick.sid === s.id && typeof PICK === 'object' && PICK === null, { hash: location.hash, pick: fm.pick });
  fm.pick = null; go('session-' + s.id); await w(400);
  return JSON.stringify(out);
})()
