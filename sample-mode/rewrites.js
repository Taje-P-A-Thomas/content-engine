// Sample-mode rewrites for the Content Engine (shorter / more fun / new version / more formal).
// Each edit keeps the text within the platform's character limit (read from the system prompt).
const { lc, trimTo, userText } = require('./text');

// ---------- Rewrites ----------
/** The platform's character limit named in the system prompt (else 3000). @param {unknown} system */
function limitFrom(system) {
  const m = String(system).match(/stay under (\d+) characters/);
  return m ? Number(m[1]) : 3000;
}

const EMOJIS = ['🔥', '😄', '🎉', '✨', '🙌', '😋', '💥', '🤩'];

const CTA_RE =
  /whats ?app|\bbook\b|\bcall\b|\border\b|\bdm\b|\blink\b|\breply\b|\bvisit\b|\bshop\b|\bcome through\b|\bwalk-ins?\b/i;

/** @param {string} t @returns {string[]} */
const splitSentences = (t) =>
  t.split(/(?<=[.!?…](?:\s*\p{Extended_Pictographic}\uFE0F?)*)\s+(?=[^\s\p{Extended_Pictographic}])/u).filter(Boolean);

/** @param {string} t */
const hasEmoji = (t) => /\p{Extended_Pictographic}/u.test(t);

/** @param {string} l */
const isGreeting = (l) =>
  /^(hi|hello|hey|wah gwaan|good (morning|afternoon|evening))\b[^.!?\n]{0,25}[!.,]?\s*\p{Extended_Pictographic}*\s*$/iu.test(
    l.trim(),
  );

/** @param {string} text @param {number} limit */
function shorterText(text, limit) {
  const target = Math.min(limit, Math.max(50, Math.round(text.length * 0.6)));
  const lines = text.split('\n').filter((l) => l.trim());
  if (lines.length <= 2) {
    // One-liners (X posts, ads): keep the opening sentence and the call to action.
    const ss = splitSentences(text.replace(/\n+/g, ' '));
    const cta = ss
      .slice(1)
      .filter((x) => CTA_RE.test(x))
      .slice(-1)[0];
    let lead = ss[0].replace(/\s*\([^)]*\)/g, '');
    // A long opening sentence loses its trailing clause.
    if (lead.length > 120 && lead.includes(', ')) lead = `${lead.slice(0, lead.lastIndexOf(', '))}.`;
    const out = [lead, cta].filter(Boolean).join(' ');
    return (out.length > limit ? trimTo(out, limit) : out).trim();
  }
  const first = lines.findIndex((l) => !isGreeting(l));
  const keep = lines.filter(
    (l, i) =>
      i <= first || /(JMD|\$)\s?\d|\d+%|\bfree\b|\[[A-Z /]+\]|today|only|^HOOK|^CTA|^\*/i.test(l) || CTA_RE.test(l),
  );
  let kept = keep.map((l) =>
    l.replace(/\s*\((?![^)]*\[)(?!\d+-\d+s\))[^)]*\)/g, '').replace(/,? (which|so that|because) [^.!?]*([.!?])/g, '$2'),
  );
  // Over the target: drop detail lines from the middle, but keep the hook and the call to action.
  for (let i = kept.length - 2; i > first && kept.join('\n').length > target; i -= 1) {
    if (!CTA_RE.test(kept[i]) && !/^(HOOK|CTA)/.test(kept[i]) && !/(JMD|\$)\s?\d/.test(kept[i])) kept.splice(i, 1);
  }
  // Long sentences lose their second half.
  kept = kept.map((l) => (l.length > 140 ? splitSentences(l)[0] : l));
  const out = kept.join('\n');
  return (out.length > limit ? trimTo(out, limit) : out).trim();
}

const ASIDES = ['Yes, really.', 'No cap.', 'Trust us on this one.', 'You know you want to.'];

/** @param {string} text @param {number} limit */
function funText(text, limit) {
  let out = text
    .replace(/\bWe are pleased to (announce|offer)\b/gi, "Guess what?! We're")
    .replace(/\bis offering\b/gi, 'is serving up')
    .replace(/\bavailable\b/gi, 'up for grabs')
    .replace(/\bBook now\b/g, "Grab your spot before it's gone")
    .replace(/\bno obligation\b/gi, 'zero pressure, promise')
    .replace(/\bcontact us\b/gi, 'slide into our DMs');
  const lines = out.split('\n');
  const first = lines.findIndex((l) => l.trim() && !isGreeting(l));
  if (first >= 0) {
    const ss = splitSentences(lines[first]);
    ss[0] = ss[0].replace(/[.]$/, '!');
    if (!hasEmoji(ss[0])) ss[0] = `${ss[0]} ${EMOJIS[ss[0].length % EMOJIS.length]}`;
    const aside = ASIDES[text.length % ASIDES.length];
    if (!out.includes(aside) && out.length + aside.length + 4 < limit) ss.splice(1, 0, aside);
    lines[first] = ss.join(' ');
  }
  const last = lines.length - 1 - [...lines].reverse().findIndex((l) => l.trim());
  if (last > first && !hasEmoji(lines[last]))
    lines[last] = `${lines[last].replace(/\.$/, '!')} ${EMOJIS[(lines[last].length + 3) % EMOJIS.length]}`;
  out = lines.join('\n');
  return out.length > limit ? trimTo(out, limit) : out;
}

/**
 * The same copy with a new hook.
 * @param {string} text
 * @param {number} limit
 * @param {string} platform  "x", "google_ads" or ""
 */
function newVersion(text, limit, platform) {
  const price = (text.match(/(?:JMD|J\$|\$)\s?\d{1,3}(?:,\d{3})*(?:\.\d+)?/) || [])[0];
  const hooks =
    platform === 'google_ads'
      ? ['New:', 'Limited time:', 'Local favourite:']
      : [
          price ? `Real talk: ${price} for this is a steal.` : "Real talk: you're going to want this.",
          'Okay, we need to talk about this...',
          'You asked, we listened.',
          'Save this post. Future you will thank you.',
        ];
  const pick = hooks[(text.length + (price ? 1 : 0)) % hooks.length];
  const lines = text.split('\n');
  if (lines.filter((l) => l.trim()).length <= 2) {
    // One-liners: swap the opening sentence for a new hook, keep the rest.
    const ss = splitSentences(text.replace(/\n+/g, ' '));
    if (platform === 'google_ads') {
      const cta =
        ss
          .slice(1)
          .filter((x) => CTA_RE.test(x))
          .slice(-1)[0] || '';
      let out = `${pick} ${lc(ss[0])}${cta ? ` ${cta}` : ''}`;
      if (out.length > limit) out = `${pick} ${lc(ss[0])}`;
      return out.length > limit ? trimTo(out, limit) : out;
    }
    let rest = ss.length > 1 ? ss.slice(1) : ss;
    let out = `${pick} ${rest.join(' ')}`;
    while (out.length > limit && rest.length > 1) {
      rest = [rest[0], ...rest.slice(2)];
      out = `${pick} ${rest.join(' ')}`;
    }
    if (out.length > limit) out = `${pick} ${trimTo(rest.join(' '), limit - pick.length - 1)}`;
    return out.trim();
  }
  const hookIdx = lines.findIndex((l) => l.trim() && !isGreeting(l));
  const kept = lines.filter((l, i) => i !== hookIdx);
  const greet = isGreeting(kept[0] || '') ? `${kept.shift()}\n` : '';
  const out = `${greet}${pick}\n${kept.join('\n')}`.replace(/\n{3,}/g, '\n\n');
  return out.length > limit ? trimTo(out, limit) : out;
}

/**
 * The text changed as asked (shorter, more fun, a new version, more formal), within the limit.
 * @param {ClaudeRequest} body  the /api/rewrite request server.js sends
 */
function rewrite(body) {
  const text = userText(body);
  const src = ((text.match(/^Text:\n([\s\S]*?)\n\nInstruction:/) || [])[1] || '').trim();
  const instruction = ((text.match(/\n\nInstruction: ([\s\S]*)$/) || [])[1] || '').toLowerCase();
  const limit = limitFrom(body.system || '');
  const platform = (String(body.system || '').match(/It is a ([^;]+);/) || [])[1] || '';
  const pf = /twitter|\bx\b/i.test(platform) ? 'x' : /google/i.test(platform) ? 'google_ads' : '';
  if (!src) return 'Write something first, then ask for a rewrite.';
  if (/short|punch|concise|trim/.test(instruction)) return shorterText(src, limit);
  if (/fun|playful|humou?r|cheeky/.test(instruction)) return funText(src, limit);
  if (/different|new version|new hook|another|rewrite/.test(instruction)) return newVersion(src, limit, pf);
  if (/formal|professional/.test(instruction))
    return src
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]\uFE0F?/gu, '')
      .replace(/!+/g, '.')
      .replace(/ {2,}/g, ' ')
      .trim();
  return src.length > limit ? trimTo(src, limit) : src;
}

module.exports = {
  limitFrom,
  EMOJIS,
  CTA_RE,
  splitSentences,
  hasEmoji,
  isGreeting,
  shorterText,
  ASIDES,
  funText,
  newVersion,
  rewrite,
};
