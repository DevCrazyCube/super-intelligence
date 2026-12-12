/* The computer's side of phone.sh: SI's window shows Settings → Phone and pairs the test phone, then stays open while
   the phone (phone-tour.js) uses it, until phone.sh says it's done. It answers with what this window ended up knowing. */
(async () => {
  const w = ms => new Promise(r => setTimeout(r, ms));
  const frames = n => new Promise(r => { const f = () => (--n ? requestAnimationFrame(f) : r()); requestAnimationFrame(f) });
  const quiet = () => document.querySelectorAll('.toast,.bsay').forEach(e => e.remove());
  const shot = async (name, ms = 700) => { await w(ms); quiet(); await frames(4); await w(120); console.log('si:shot ' + name); await w(300) };
  const until = async (ok, ms = 8000) => { for (const t0 = Date.now(); !ok() && Date.now() - t0 < ms;) await w(100); return ok() };
  const toastHas = t => [...document.querySelectorAll('.toast')].some(e => e.textContent.includes(t));
  const out = {};

  await w(3000);
  PREF.theme = 'dark'; applyLook(); go('home'); await w(600);
  go('settings'); await until(() => PH && $('#phs .tg')); $('#phs').scrollIntoView({ block: 'end' }); await shot('desk-settings-phone', 900);

  // pair: the code, and the link phone.sh hands the stand-in phone in place of its camera
  $('#phs [data-a=phpair]').click(); await until(() => $('#phf .qr img'));
  await shot('desk-pair', 600);
  await APP.writeText(APP.home + '/.pairlink', $('#phf [data-a=phcopy]').dataset.v);
  out.paired = !!(await until(() => $('#phb .empty'), 120000)); out.pairedText = $('#phb')?.textContent.trim();
  await shot('desk-paired', 400);
  // the Settings page under the dialog now names the phone
  closeModal(); await w(400); out.rowAfterPair = $('#phs .set')?.textContent.replace(/\s+/g, ' ').trim();
  await shot('desk-settings-paired', 600);

  // Test, in Settings → Phone: SI posts to the stand-in ntfy (phone.sh shows what it got)
  quiet(); openSettings(); await until(() => $('#phs [data-a=phtest]'));
  out.pingsText = $('#phs').textContent.replace(/\s+/g, ' ').match(/Pings.*?ntfy app/)?.[0];
  $('#phs [data-a=phtest]').click(); out.test = await until(() => toastHas('Sent a test ping') || toastHas('ntfy'));
  out.testToast = [...document.querySelectorAll('.toast')].map(e => e.textContent).join(' | ');
  closeModal(); await w(400);

  // the phone uses SI now; wait for phone.sh to say it's done, and keep what this window saw meanwhile. phone-tour.js
  // asks for pings to be turned off and on again, to see the phone hear it
  const seen = new Set(), flipped = new Set();
  const flip = () => { for (const k of ['§pingsoff', '§pingson']) if (toastHas(k) && !flipped.has(k)) { flipped.add(k); APP.phone.set({ pings: k === '§pingson' }) } };
  // phone.sh asks for a second code for the phone app's own code (phone/test/live_test.dart)
  await until(() => { flip(); for (const s of S) seen.add(s.t); return toastHas('§pair2') || toastHas('§done') }, 15 * 60000);
  out.flipped = [...flipped];
  if (toastHas('§pair2')) {
    quiet(); go('settings'); await until(() => $('#phs [data-a=phpair]')); $('#phs [data-a=phpair]').click(); await until(() => $('#phf .qr img'));
    await APP.writeText(APP.home + '/.pairlink2', $('#phf [data-a=phcopy]').dataset.v);
    out.paired2 = !!(await until(() => $('#phb .empty'), 240000)); out.paired2Text = $('#phb')?.textContent.trim(); closeModal();
  }
  await until(() => { for (const s of S) seen.add(s.t); return toastHas('§done') }, 15 * 60000);
  out.titles = [...seen]; out.now = S.map(s => s.t);
  return JSON.stringify(out);
})();
