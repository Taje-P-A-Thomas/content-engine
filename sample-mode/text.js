// Text helpers for the Content Engine's sample mode (demo.js): reading the request and trimming copy.
// ---------- Reading the request ----------
/** The text of the newest message. @param {ClaudeRequest} body */
function userText(body) {
  const msgs = Array.isArray(body?.messages) ? body.messages : [];
  const last = msgs[msgs.length - 1];
  if (!last) return '';
  return typeof last.content === 'string'
    ? last.content
    : (last.content || []).flatMap((b) => (b?.type === 'text' ? [b.text] : [])).join('\n');
}

/** @param {string} s */
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const PROPER =
  /^(JMD|JPS|CXC|CSEC|CAPE|January|February|March|April|May|June|July|August|September|October|November|December|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Christmas|Easter|Jamaica|Kingston|WhatsApp|Instagram|Facebook|TikTok|I\b)/;

/** Lower-case the first letter, unless the word is a name. @param {string} s */
const lc = (s) => (/^[A-Z][a-z]/.test(s) && !PROPER.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

/** Cut text to `max` characters at a sentence or word break. @param {string} text @param {number} max */
function trimTo(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const at = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('\n'));
  return (at > max * 0.5 ? cut.slice(0, at + 1) : cut.replace(/\s+\S*$/, '')).trim();
}

module.exports = { userText, PROPER, cap, lc, trimTo };
