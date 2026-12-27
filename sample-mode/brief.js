// Reading a Content Engine brief in sample mode: the fields typed into the form, the platforms
// asked for, the industry it belongs to and the facts (offer, price, timing, contact) found in it.
const { CAT } = require('./answers.json');
const { cap, lc } = require('./text');

/** @typedef {(typeof CAT)[keyof typeof CAT]} Category */
/** @typedef {ReturnType<typeof factsOf>} Facts */

/** How many hashtags each platform gets. @type {Record<string, number>} */
const TAG_COUNT = { instagram: 6, facebook: 2, tiktok: 4, linkedin: 3, x: 2, whatsapp: 0, email: 0, google_ads: 0 };

/** The brief's fields from the prompt server.js writes (briefText). @param {string} text */
function parseBrief(text) {
  /** @param {string} label */
  const get = (label) => ((text.match(new RegExp(`^${label}: (.*)$`, 'm')) || [])[1] || '').trim();
  /** @param {string} v @param {string} none  what the prompt says when the field was left empty */
  const clean = (v, none) => (!v || v === none ? '' : v);
  return {
    business: get('Business') || 'Your business',
    offer: get('Promoting'),
    audience: clean(get('Audience'), 'not specified, infer a sensible one'),
    goal: clean(get('Goal'), 'drive enquiries and sales'),
    voice: get('Brand voice') || 'friendly',
    location: get('Location') || 'Jamaica',
    extra: clean(get('Extra notes'), 'none'),
  };
}

/** @param {string} text */
function platformsRequested(text) {
  return [...text.matchAll(/^- (instagram|facebook|tiktok|linkedin|x|whatsapp|email|google_ads):/gm)].map((m) => m[1]);
}

// ---------- Facts drawn from a brief ----------
/** @type {Array<[string, RegExp]>} */
const CATS = [
  ['grooming', /barber|haircut|\bcuts?\b|fade|salon|hair|braid|nail|beauty|spa|lash|brow|makeup/i],
  [
    'food',
    /jerk|food|restaurant|lunch|dinner|breakfast|combo|kitchen|caf[eé]|bakery|pizza|chicken|patty|patties|menu|grill|juice|smoothie|catering|festival|bbq/i,
  ],
  ['energy', /solar|energy|battery|batteries|inverter|\bjps\b|power|electric/i],
  ['fitness', /gym|fitness|workout|training|yoga|pilates|bootcamp|coach/i],
  ['home', /clean|plumb|repair|construction|roof|paint|landscap|pest|ac (repair|service)|air.?condition|handyman/i],
  ['retail', /boutique|clothing|fashion|shoe|store|shop|sale|collection|jewel|accessor/i],
  ['hospitality', /tour|hotel|villa|guesthouse|airbnb|resort|stay|getaway/i],
  ['education', /school|class|tutor|lesson|course|cxc|csec|cape|exam|training program/i],
  ['health', /clinic|dental|dentist|doctor|pharmacy|physio|therapy|wellness|medical/i],
];

/** "Crown & Blade" -> "CrownAndBlade". @param {unknown} s */
const camel = (s) =>
  String(s)
    .replace(/&/g, ' And ')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join('');

/**
 * The facts sample mode writes from: the brief plus the offer, price, timing, industry and contact in it.
 * @param {ReturnType<typeof parseBrief>} b
 */
function factsOf(b) {
  const offer = b.offer.trim();
  const price = (offer.match(/(?:JMD|J\$|US\$|USD|\$)\s?\d[\d,]*(?:\.\d+)?/i) || [])[0] || '';
  const [labelRaw, ...restParts] = offer.split(/:\s+/);
  const label = restParts.length ? labelRaw.trim() : '';
  const detail = (restParts.length ? restParts.join(': ') : offer).trim();
  const headline = detail.split(/,\s+|\s+-\s+|;\s+/)[0].trim();
  const extras = detail
    .split(/,\s+/)
    .slice(1)
    .map((s) => s.trim())
    .filter(Boolean);
  const when =
    (offer.match(
      /\b(this (?:month|week|weekend)|today only|every (?:weekday|weekend|day|monday|tuesday|wednesday|thursday|friday|saturday|sunday)[^,.]*|(?:mondays|tuesdays|wednesdays|thursdays|fridays|saturdays|sundays)(?: only)?|weekdays|weekends|(?:all|in|this|until|through) (?:january|february|march|april|may|june|july|august|september|october|november|december)|until [^,.]+)/i,
    ) || [])[0] || '';
  const text = `${b.business} ${offer} ${b.extra}`;
  const cat = (CATS.find(([, re]) => re.test(`${b.business} ${offer}`)) || ['general'])[0];
  const wa = /whats ?app/i.test(text);
  const phone = (b.extra.match(/(?:\+?1[\s-]?)?\(?876\)?[\s-]?\d{3}[\s-]?\d{4}|\b\d{3}[\s-]\d{4}\b/) || [])[0] || '';
  const userTags = b.extra.match(/#[A-Za-z0-9_]+/g) || [];
  const city = b.location.split(',')[0].trim() || 'Jamaica';
  const audience =
    lc(b.audience) ||
    /** @type {Record<string, string>} */ ({
      grooming: `busy people in ${city}`,
      food: `hungry people around ${city}`,
      energy: `homeowners in ${city}`,
      fitness: `people in ${city} who are ready to get fit`,
      home: `homeowners in ${city}`,
      retail: `shoppers in ${city}`,
      hospitality: 'locals and visitors looking for a break',
      education: 'students and parents',
      health: `families in ${city}`,
      general: `people in ${city}`,
    })[cat];
  const contact = wa
    ? `WhatsApp us${phone ? ` at ${phone}` : ' at [WHATSAPP NUMBER]'}`
    : phone
      ? `Call ${phone}`
      : /book|appointment|consult|assessment/i.test(text)
        ? 'Book at [BOOKING LINK]'
        : 'Send us a DM';
  const contactShort = wa
    ? 'WhatsApp us'
    : phone
      ? `Call ${phone}`
      : /book|appointment|consult|assessment/i.test(text)
        ? 'Book now'
        : 'DM us';
  return {
    ...b,
    offerText: offer,
    price,
    label,
    detail,
    headline: cap(headline),
    extras,
    when,
    cat,
    c: /** @type {Record<string, Category>} */ (CAT)[cat],
    wa,
    phone,
    userTags,
    city,
    audience,
    contact,
    contactShort,
    free: /\bfree\b/i.test(offer),
  };
}

/** @param {Facts} f @param {string} platform */
function hashtags(f, platform) {
  const n = TAG_COUNT[platform] || 0;
  if (!n) return [];
  /** @type {string[]} */
  const words = [];
  if (f.label) words.push(`#${camel(f.label).replace(/Special$/, '')}`);
  const pool = [
    ...f.userTags,
    `#${camel(f.business).replace(/(Barbershop|Limited|Ltd|Company)$/, '')}`,
    ...words,
    `#${camel(f.city)}`,
    ...f.c.tags,
    '#SupportLocal',
  ];
  return [...new Set(pool.filter((t) => t.length > 2 && t.length < 30))].slice(0, n);
}

module.exports = { TAG_COUNT, parseBrief, platformsRequested, CATS, camel, factsOf, hashtags };
