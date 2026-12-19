/* What an agent's terminal shows where SI types into it, read from tmux's capture of the pane: the question it's
   asking, if any, and its input line, and whether a message of SI's is still sitting there. No Electron, so it's
   checked in plain Node (scripts/shots/chatsend_unit.mjs). */

// Claude Code's and Codex's input line: their prompt mark, then a no-break space. Past messages above it have a
// plain space after the mark. Should the space ever be a plain one, Claude Code's input line is still the one between
// two rules
const INPUT = /^\s*[❯›>]\u00a0/, MARK = /^\s*[❯›>][\u00a0 ]/;
const OPT = /^([❯›>●▶→]\s*)?(\d{1,2})[.)]\s+(.+)$/, RULE = /^[─━═╌┄\-_╭╰]{6,}/;
// a paste of several lines can show as a placeholder instead of the words
const PASTED = /\[Pasted (text|Content)\b[^\]]*\]/i;
const norm = t => String(t || '').replace(/\s+/g, ' ').trim();
const bare = l => l.replace(/^[\s│┃║]+|[\s│┃║]+$/g, '');

/* is the agent waiting on a choice? Only a live menu counts: numbered options at the very bottom of the pane with exactly
   one under the cursor. Matching phrases anywhere misfired on commands that merely showed those words. */
function askOf(txt) {
  const L = String(txt || '').split('\n').map(bare).slice(-48);
  let end = -1;
  for (let i = L.length - 1, seen = 0; i >= 0 && seen < 6; i--) { if (!L[i]) continue; if (OPT.test(L[i])) { end = i; break } seen++ }
  if (end < 0) { // a plain yes/no question on the last line
    const last = L.filter(Boolean).pop() || '';
    return /(\(y\/n\)|\[y\/n\])\s*:?\s*$/i.test(last) ? { q: last.replace(/\s*(\(y\/n\)|\[y\/n\])\s*:?\s*$/i, ''), ctx: '', yn: true, opts: [{ label: 'Yes' }, { label: 'No' }] } : null;
  }
  const opts = []; let i = end, gap = 0;
  for (; i >= 0; i--) {
    const m = L[i].match(OPT);
    if (m) { opts.unshift({ n: +m[2], label: m[3].replace(/\s+/g, ' ').trim(), on: !!m[1] }); gap = 0; continue }
    if (!L[i] || RULE.test(L[i]) || /\?\s*$/.test(L[i]) || ++gap > 2) break; // an option's description line
  }
  if (opts.length < 2 || opts.some((o, k) => o.n !== k + 1) || opts.filter(o => o.on).length !== 1) return null;
  // under a live menu there's at most a key hint; an input line or a new message there means this is old output
  const foot = L.slice(end + 1).filter(Boolean);
  if (foot.length > 3 || foot.some(l => /^[❯›>](\s|$)/.test(l) || /^●/.test(l))) return null;
  let q = '', j = i; for (; j >= 0 && j > i - 10; j--) { if (RULE.test(L[j])) break; if (/\?\s*$/.test(L[j]) || /^(Allow|Approve|Confirm)\b/i.test(L[j])) { q = L[j]; break } }
  if (/^⎿/.test(q)) return null;
  const ctx = q ? L.slice(j + 1, i + 1).filter(Boolean) : [];
  if (q) for (let k = j - 1, up = []; k >= 0 && up.length < 8; k--) { if (RULE.test(L[k]) || /^[❯›>]\s/.test(L[k])) break; if (L[k] || up.length) { up.unshift(L[k]); ctx.unshift(L[k]) } }
  return { q: q || 'Choose an option', ctx: ctx.join('\n').replace(/\n{3,}/g, '\n\n').trim(), opts: opts.map(({ label, on }) => ({ label, on })) };
}

// where the input line is: [first, last] lines of the pane, or null when it shows none (a question, a view of its own,
// or the agent isn't up yet). Claude Code draws a rule under it; Codex has a blank line and its key hints
function inputAt(L) {
  let i = -1;
  for (let k = L.length - 1; k >= Math.max(0, L.length - 40); k--) if (INPUT.test(L[k].replace(/^[│┃║]/, ''))) { i = k; break }
  if (i < 0) for (let k = L.length - 1; k >= Math.max(1, L.length - 40); k--) {
    if (!MARK.test(bare(L[k])) || !RULE.test(bare(L[k - 1]))) continue;
    if (L.slice(k + 1, k + 60).some(l => RULE.test(bare(l)))) { i = k; break }
  }
  if (i < 0) return null;
  let rule = -1; for (let k = i + 1; k < L.length && k < i + 60; k++) if (RULE.test(bare(L[k]))) { rule = k; break }
  let e = i;
  if (rule >= 0) e = rule - 1;
  else while (e + 1 < L.length && bare(L[e + 1])) e++;
  return [i, e];
}
// what the input line holds, its lines joined; null when there's no input line
function inputOf(txt) {
  const L = String(txt || '').replace(/\s+$/, '').split('\n'), at = inputAt(L);
  if (!at) return null;
  const out = L.slice(at[0], at[1] + 1).map((l, k) => (k ? bare(l) : l.replace(/^[\s│┃║]*[❯›>][\u00a0 ]/, '').replace(/[\s│┃║]+$/, '')));
  return out.join('\n').trim();
}
// does the input line still hold this message? Exactly, or (a draft before it, a long one) ending with its last words
// or starting with its first; several lines may show as a paste placeholder. Words of its own in an empty input line
// (a suggestion) don't count
function holds(inp, text, exact) {
  if (inp == null) return false;
  const a = norm(inp), t = norm(text);
  if (!a || !t) return false;
  if (exact) return a === t;
  if (/\n/.test(String(text).trim()) && PASTED.test(a)) return true;
  return a === t || a.endsWith(t.slice(-24)) || (t.length > 24 && a.startsWith(t.slice(0, 24)));
}
// the message is on the screen outside the input line: Codex lists what it queued there, Claude Code too
function onScreen(txt, text) {
  const L = String(txt || '').replace(/\s+$/, '').split('\n'), at = inputAt(L);
  const rest = norm((at ? [...L.slice(0, at[0]), ...L.slice(at[1] + 1)] : L).join('\n'));
  const head = norm(String(text).trim().split('\n')[0]).slice(0, 40);
  return !!head && rest.includes(head);
}

module.exports = { askOf, inputOf, holds, onScreen, norm };
