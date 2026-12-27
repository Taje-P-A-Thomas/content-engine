// Sample mode for the Content Engine: answers in place of the Claude API when no API key is set.
// respond(body) gets the exact request the app would send to messages.create() and returns
// { json } for content packs and calendars (structured outputs) or { text } for rewrites.
// See lib/claude.js (useDemo).
//
// - The three sample briefs (barbershop, solar, jerk centre) in their own voice get hand-written posts.
// - Any other brief, or a sample brief in a different voice, gets copy built from the brief's details
//   (offer, price, timing, audience, location, contact) with voice- and industry-specific wording,
//   sized to each platform's limit.
// - Rewrites (shorter / more fun / new version) edit the text and stay within the platform limit.

// Industry wording (CAT, read in sample-mode/brief.js), the hand-written pieces for the sample briefs
// in their own voice (PRESETS) and their calendar themes and posts (CAL_THEMES, CAL_OVERRIDES) are
// data in sample-mode/answers.json.
const { PRESETS, CAL_THEMES, CAL_OVERRIDES } = require('./sample-mode/answers.json');
const { cap, lc, trimTo, userText } = require('./sample-mode/text');
const { rewrite } = require('./sample-mode/rewrites');
const { hashtags, factsOf, parseBrief, platformsRequested } = require('./sample-mode/brief');

/** @typedef {import('./sample-mode/brief').Facts} Facts */
/**
 * How a voice opens, signs off and asks for action, and how many emoji it uses.
 * @typedef {{ hi: (f: Facts) => string, emo: number, excl: boolean, cta: (f: Facts) => string, sign: string }} Voice
 */
/**
 * A sample brief's hand-written pieces, by platform.
 * @typedef {{ angle: string, pieces: Record<string, Partial<ContentPiece> & { body: string }> }} Preset
 */

/** @type {Record<string, number>} */
const LIMITS = {
  instagram: 2200,
  facebook: 2000,
  tiktok: 2200,
  linkedin: 3000,
  x: 280,
  whatsapp: 700,
  email: 2500,
  google_ads: 90,
};
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// ---------- Voice ----------
/** @type {Record<string, Voice>} */
const VOICE = {
  friendly: {
    hi: (f) => `Good news, ${f.city}!`,
    emo: 1,
    excl: true,
    cta: (f) => `${f.contact} and we'll sort you out.`,
    sign: 'See you soon!',
  },
  professional: {
    hi: (f) => `For ${f.audience}:`,
    emo: 0,
    excl: false,
    cta: (f) => `${f.contact} to get started.`,
    sign: 'We look forward to working with you.',
  },
  bold: {
    hi: () => 'Stop scrolling.',
    emo: 1,
    excl: true,
    cta: (f) => `${f.contactShort.toUpperCase()}. Don't wait.`,
    sign: 'No excuses.',
  },
  playful: {
    hi: () => 'Warning: this post may cause sudden cravings for a good deal.',
    emo: 3,
    excl: true,
    cta: (f) => `${f.contact}, we promise we're fun.`,
    sign: 'Catch you later!',
  },
  luxury: {
    hi: () => 'Some things are worth doing properly.',
    emo: 0,
    excl: false,
    cta: (f) => `${f.contact} to reserve yours.`,
    sign: 'With care,',
  },
  'caribbean warm': {
    hi: (f) => `Wah gwaan, ${f.city}!`,
    emo: 2,
    excl: true,
    cta: (f) => `${f.contact} and come through.`,
    sign: 'Bless up!',
  },
};
/** @param {string} v */
const voiceOf = (v) => VOICE[v] || VOICE.friendly;
/** The voice's i-th emoji for the industry, with a space before it, or "". @param {Facts} f @param {number} [i] */
const emo = (f, i = 0) => (voiceOf(f.voice).emo > i ? ` ${f.c.emoji[i % f.c.emoji.length]}` : '');
/** "!" or "." for the voice. @param {Facts} f */
const bang = (f) => (voiceOf(f.voice).excl ? '!' : '.');
/** @param {unknown} s */
const titleCase = (s) => String(s).replace(/\b([a-z])/g, (m, c, i, str) => (str[i - 1] === '-' ? c : c.toUpperCase()));

/** The n-th opening line in the brief's voice. @param {Facts} f @param {number} [n] */
function hook(f, n = 0) {
  const what = lc(f.headline);
  /** @type {Record<string, string[]>} */
  const hooks = {
    friendly: [
      `${f.label ? `${f.label}: ${what}` : cap(what)}${f.when && !what.includes(f.when) ? `, ${f.when}` : ''}${bang(f)}`,
      `Looking for ${f.c.noun === 'offer' ? 'a good deal' : `a great ${f.c.noun}`} in ${f.city}? We've got you.`,
      `Tired of ${f.c.pain}? Here's something better.`,
    ],
    professional: [
      `${cap(what)}${f.when && !what.includes(f.when) ? `, available ${f.when}` : ''}.`,
      `${f.business}: ${lc(f.headline)}.`,
      `Still dealing with ${f.c.pain}? There is a better option.`,
    ],
    bold: [
      `${cap(what).toUpperCase()}.`,
      `Tired of ${f.c.pain}? Fix it.`,
      `${f.city}, this is the one you've been waiting for.`,
    ],
    playful: [
      `Plot twist: ${what}${f.when ? `, ${f.when}` : ''}${emo(f, 1)}`,
      `Your ${f.c.noun === 'offer' ? 'wallet' : f.c.noun} called. It wants ${f.business}.`,
      `Roses are red, deals are rare: ${what}, so get here${emo(f)}`,
    ],
    luxury: [
      `${cap(what)}. Thoughtfully done.`,
      `An elevated ${f.c.noun}, at ${f.business}.`,
      `Unhurried. Precise. ${f.business}.`,
    ],
    'caribbean warm': [
      `${voiceOf('caribbean warm').hi(f)} ${cap(what)}${f.when && !what.includes(f.when) ? `, ${f.when}` : ''}${emo(f)}`,
      `Yuh know seh ${f.business} have something nice fi yuh? ${cap(what)}${emo(f)}`,
      `Big up all ${f.audience}! This one is for you${emo(f, 1)}`,
    ],
  };
  const list = hooks[f.voice] || hooks.friendly;
  return list[n % list.length];
}

/** @param {Facts} f */
function benefitLine(f) {
  return (
    /** @type {Record<string, string>} */ ({
      professional: `It's a simple way to ${f.c.benefit}.`,
      bold: `${cap(f.c.benefit)}. Simple.`,
      playful: `Side effects include: the urge to ${f.c.benefit}${emo(f, 2)}`,
      luxury: `Designed for those who expect to ${f.c.benefit}.`,
      'caribbean warm': `Come ${f.c.benefit}, no stress.${emo(f, 1)}`,
    })[f.voice] || `Come ${f.c.benefit}.${emo(f)}`
  );
}

/** @param {Facts} f */
function detailsLine(f) {
  /** @type {string[]} */
  const bits = [];
  if (f.price && !f.headline.includes(f.price)) bits.push(f.price);
  if (f.when && !f.headline.includes(f.when)) bits.push(f.when);
  bits.push(...f.extras.filter((e) => !(f.when && e.includes(f.when))));
  return bits.length ? `${bits.map(cap).join(' · ')}` : '';
}

/**
 * A piece for one platform, written from the brief.
 * @param {Facts} f
 * @param {string} platform
 * @returns {Omit<ContentPiece, 'platform'>}
 */
function genPiece(f, platform) {
  const v = voiceOf(f.voice);
  const tags = hashtags(f, platform);
  const details = detailsLine(f);
  const img = f.c.img;
  switch (platform) {
    case 'instagram':
      return {
        title: '',
        body: /** @type {(string | false | undefined)[]} */ ([
          hook(f),
          '',
          `${benefitLine(f)}`,
          details && `${voiceOf(f.voice).emo ? '📍 ' : ''}${details}`,
          `Made for ${f.audience}.`,
          '',
          `👉 ${v.cta(f)}`,
          v.sign,
        ])
          .filter((x) => x !== false && x !== undefined)
          .join('\n')
          .replace(/\n{3,}/g, '\n\n')
          .replace(/^👉 /m, v.emo ? '👉 ' : ''),
        cta: f.contact,
        image_idea: `${img}. Overlay: "${f.headline.length <= 60 ? f.headline : f.label || trimTo(f.headline, 50)}"${f.price ? ` with ${f.price} in big type` : ''}.`,
        hashtags: tags,
      };
    case 'facebook':
      return {
        title: '',
        body: [
          hook(f, 1),
          '',
          `${f.business} in ${f.city} is ${f.label ? `running a ${lc(f.label)}` : 'bringing you something special'}: ${lc(f.detail)}.`,
          '',
          `This one is for ${f.audience}. ${benefitLine(f)}`,
          '',
          `${v.cta(f)} Tag someone who needs to see this${bang(f)}`,
        ].join('\n'),
        cta: f.contact,
        image_idea: `Carousel: 1) the offer card with ${f.price || 'the headline'}, 2) ${f.c.bts}, 3) a happy customer (with permission).`,
        hashtags: tags,
      };
    case 'tiktok':
      return {
        title: trimTo(`${hook(f, 2)} ${f.price ? f.price : ''}`.trim(), 120),
        body: [
          `HOOK (0-2s): "${hook(f, 2)}"`,
          `[On-screen: ${f.headline.length <= 50 ? f.headline : f.label || trimTo(f.headline, 50)}]`,
          `BEAT 1: Quick shot of ${f.c.bts}.`,
          `BEAT 2: "${cap(lc(f.detail))}."${f.price ? ` [On-screen: ${f.price}]` : ''}`,
          `BEAT 3: "${benefitLine(f)}"`,
          f.when
            ? `BEAT 4: [On-screen: ${cap(f.when)}] Show the team waving.`
            : `BEAT 4: Reaction shot of a happy customer.`,
          `CTA: "${v.cta(f)}" [On-screen: ${f.contactShort}]`,
        ].join('\n'),
        cta: f.contact,
        image_idea: `Vertical video, fast cuts on the beat. Open on ${f.c.img.toLowerCase()}.`,
        hashtags: tags,
      };
    case 'linkedin':
      return {
        title: '',
        body: [
          `${f.goal ? `Our goal this season at ${f.business}: ${lc(f.goal.replace(/\.$/, ''))}.` : `A quick update from ${f.business}.`}`,
          '',
          `So we're ${f.label ? `launching our ${lc(f.label)}` : 'offering'}: ${lc(f.detail)}.`,
          '',
          `Why? Because ${f.audience} told us the same thing: they're tired of ${f.c.pain}. Small businesses win by listening, then making it easy to say yes.`,
          '',
          `If that sounds like you (or your team), ${lc(f.contact)}.`,
        ].join('\n'),
        cta: f.contact,
        image_idea: `A clean photo of the team at ${f.business} with the offer as a simple text card.`,
        hashtags: tags,
      };
    case 'x': {
      let body = `${hook(f)} ${details && !hook(f).includes(details) ? `${details}. ` : ''}${f.contactShort}${bang(f)}`;
      const tagStr = tags.join(' ');
      while (body.length + (tagStr ? tagStr.length + 2 : 0) > 280 && body.length > 60)
        body = trimTo(body, body.length - 20);
      return {
        title: '',
        body,
        cta: f.contactShort,
        image_idea: `Single bold image: ${f.price || trimTo(f.headline, 30)} on brand colours.`,
        hashtags: body.length + tagStr.length + 2 > 280 ? [] : tags,
      };
    }
    case 'whatsapp':
      return {
        title: '',
        body: trimTo(
          [
            `${f.voice === 'caribbean warm' ? 'Hi fam' : f.voice === 'professional' || f.voice === 'luxury' ? 'Hello' : 'Hi'}${emo(f)}`,
            '',
            `*${trimTo(f.label || f.headline, 60)}* at ${f.business}`,
            `${cap(lc(f.detail))}.`,
            '',
            `${benefitLine(f)}`,
            '',
            `${v.cta(f)}`,
          ].join('\n'),
          690,
        ),
        cta: f.contact,
        image_idea: 'Square offer card that reads well as a WhatsApp image, with the price and how to book.',
        hashtags: [],
      };
    case 'email': {
      const subjects = [
        `${f.label ? `${f.label}: ` : ''}${lc(f.headline)}`,
        f.headline,
        f.label && `${f.business}: ${f.label}`,
        `New at ${f.business}`,
      ].filter(Boolean);
      const title = subjects.find((s) => s.length <= 60) || trimTo(f.headline, 58);
      return {
        title,
        body: [
          `Hi [FIRST NAME],`,
          '',
          `${hook(f, 1)}`,
          '',
          `${f.label ? `Our ${lc(f.label)} is here` : `We have something new at ${f.business}`}: ${lc(f.detail)}.${f.when && !f.detail.includes(f.when) ? ` It runs ${f.when}.` : ''}`,
          '',
          `${benefitLine(f)}`,
          '',
          `${v.cta(f)}`,
          '',
          `${v.sign === 'With care,' ? 'With care,' : 'Warmly,'}`,
          `The ${f.business} team`,
        ].join('\n'),
        cta: f.contact,
        image_idea: `Header image: ${f.c.img.toLowerCase()}, with a single "${f.contactShort}" button below.`,
        hashtags: [],
      };
    }
    case 'google_ads': {
      const titles = [
        f.headline,
        f.label && f.price && `${titleCase(f.label)} ${f.price}`,
        f.label && titleCase(f.label),
        f.business,
        `${titleCase(f.c.noun)}s in ${f.city}`,
      ].filter(Boolean);
      const title = titles.find((t) => t.length <= 30 && t.length > 3) || trimTo(f.business, 30);
      const descs = [
        `${cap(lc(f.headline))}${f.when && !f.headline.includes(f.when) ? ` ${f.when}` : ''}. ${f.contactShort} today.`,
        `${cap(lc(f.headline))}. ${f.contactShort} today.`,
        `${f.business} in ${f.city}. ${f.contactShort} today.`,
      ];
      return {
        title,
        body: descs.find((d) => d.length <= 90) || trimTo(descs[1], 90),
        cta: f.contactShort,
        image_idea: 'Search ad (text only). Pair with sitelinks for prices, location and booking.',
        hashtags: [],
      };
    }
    default:
      return { title: '', body: hook(f), cta: f.contact, image_idea: img, hashtags: [] };
  }
}

/** The hand-written pieces for a sample brief in its own voice, or null. @param {Facts} f */
function presetFor(f) {
  return /** @type {Record<string, Preset>} */ (PRESETS)[`${f.business}|${f.voice}`] || null;
}

/** @param {Facts} f */
function angleFor(f) {
  const a =
    /** @type {Record<string, string>} */ ({
      professional: `Make the decision easy: show ${f.audience} exactly what ${lc(f.headline)} gives them and how to take the next step.`,
      bold: `Own the moment: ${lc(f.headline)} is the no-brainer ${f.audience} have been waiting for.`,
      playful: `Have fun with it: ${lc(f.headline)} as the treat ${f.audience} didn't know they needed.`,
      luxury: `Quiet confidence: position ${lc(f.headline)} as a considered, premium choice.`,
      'caribbean warm': `Talk to ${f.audience} like a neighbour: ${lc(f.headline)}, with real local warmth.`,
    })[f.voice] || `Keep it friendly and clear: ${lc(f.headline)} as the easy win for ${f.audience}.`;
  return a.replace(/\.\.$/, '.');
}

/** A content pack for the brief in the request. @param {ClaudeRequest} body */
function pack(body) {
  const text = userText(body);
  const f = factsOf(parseBrief(text));
  const platforms = platformsRequested(text);
  const preset = presetFor(f);
  const pieces = platforms.map((p) => {
    const piece = preset?.pieces[p] ? { ...preset.pieces[p] } : genPiece(f, p);
    return {
      platform: p,
      title: piece.title || '',
      body: piece.body,
      hashtags: piece.hashtags || [],
      cta: piece.cta || f.contact,
      image_idea: piece.image_idea || f.c.img,
    };
  });
  return { angle: preset ? preset.angle : angleFor(f), pieces };
}

// ---------- 7-day calendar ----------
/** @type {Record<string, string[]>} */
const TIMES = {
  instagram: ['7:30 PM', '12:30 PM', '8:00 PM'],
  facebook: ['1:00 PM', '7:00 PM'],
  tiktok: ['8:30 PM', '6:00 PM'],
  linkedin: ['8:00 AM', '12:00 PM'],
  x: ['12:00 PM', '5:30 PM'],
  whatsapp: ['10:00 AM', '4:00 PM'],
  email: ['9:00 AM'],
  google_ads: ['All day'],
};
/** @type {Record<string, string[]>} */
const FORMATS = {
  instagram: ['carousel', 'reel', 'story', 'single image'],
  facebook: ['photo post', 'video', 'event post'],
  tiktok: ['short video', 'duet / trend', 'behind-the-scenes video'],
  linkedin: ['text post', 'photo post'],
  x: ['text post', 'image post'],
  whatsapp: ['broadcast', 'status update'],
  email: ['newsletter'],
  google_ads: ['search ad refresh'],
};

/** A 7-day calendar for the brief in the request. @param {ClaudeRequest} body */
function calendar(body) {
  const text = userText(body);
  const f = factsOf(parseBrief(text));
  const use = ((text.match(/Use only these platforms: ([^\n.]+)/) || [])[1] || 'instagram, facebook, tiktok')
    .split(/,\s*/)
    .filter((p) => LIMITS[p]);
  const platforms = use.length ? use : ['instagram'];
  const v = voiceOf(f.voice);
  const t = f.c.tips;
  const plan = [
    { hook: hook(f, 0), caption: `${cap(lc(f.detail))}.\n${benefitLine(f)}`, cta: v.cta(f), angle: 'launch' },
    {
      hook: `How we do it at ${f.business}`,
      caption: `A look behind the scenes: ${f.c.bts}. This is the care that goes into every ${f.c.noun}.`,
      cta: 'Follow for more behind the scenes',
      angle: 'bts',
    },
    {
      hook: `Tip: ${t[0]}`,
      caption: `${t[0]}. ${t[1]}. Save this for later${bang(f)}`,
      cta: 'Save and share with a friend',
      angle: 'value',
    },
    {
      hook: `What our customers say`,
      caption: `"[CUSTOMER QUOTE]" - [CUSTOMER NAME]\nReal people, real results. Thank you for trusting ${f.business}${bang(f)}`,
      cta: 'Share your experience in the comments',
      angle: 'proof',
    },
    {
      hook: f.when ? `Reminder: ${lc(f.headline)}, ${f.when}` : `Don't miss this: ${lc(f.headline)}`,
      caption: `${cap(lc(f.detail))}.${f.price && !f.detail.includes(f.price) ? ` Just ${f.price}.` : ''} ${t[2]}${bang(f)}`,
      cta: f.contact,
      angle: 'reminder',
    },
    {
      hook: f.voice === 'caribbean warm' ? `Weekend vibes from ${f.city}${emo(f)}` : `This weekend at ${f.business}`,
      caption: `Tag someone in ${f.city} who should know about ${lc(f.headline)}. One lucky commenter gets a shout-out on our page${bang(f)}`,
      cta: 'Tag a friend below',
      angle: 'community',
    },
    {
      hook: `Week wrap: thank you, ${f.city}`,
      caption: `What a week! If you missed it: ${lc(f.headline)}. Plan ahead for next week, ${lc(v.cta(f))}`,
      cta: v.cta(f),
      angle: 'recap',
    },
  ];
  const days = plan.map((p, i) => {
    const platform = platforms[i % platforms.length];
    const formats = FORMATS[platform];
    const times = TIMES[platform];
    let caption = p.caption;
    if (platform === 'x' && caption.length > 240) caption = trimTo(caption, 240);
    if (platform === 'google_ads') caption = trimTo(`${cap(lc(f.headline))}. ${f.contactShort} today.`, 90);
    return {
      day: DAYS[i],
      platform,
      format: formats[(i + (p.angle === 'bts' ? 1 : 0)) % formats.length],
      hook: p.hook,
      caption,
      cta: p.cta,
      best_time: times[i % times.length],
    };
  });
  // Hand-tuned weeks for the sample briefs.
  const preset = presetFor(f);
  const overrides = /** @type {Record<string, Partial<CalendarDay>[]>} */ (CAL_OVERRIDES)[f.business];
  if (preset && overrides)
    overrides.forEach((o, i) => {
      Object.assign(days[i], o);
    });
  const theme = preset
    ? /** @type {Record<string, string>} */ (CAL_THEMES)[f.business]
    : `${cap(f.label || f.headline)}: one week that moves ${f.audience} from "I saw it" to "${f.contactShort === 'DM us' ? 'I sent a message' : 'I booked'}".`;
  return { theme, days };
}

module.exports = {
  /** @param {ClaudeRequest} body */
  respond(body) {
    const schema = /** @type {{ properties?: { days?: unknown } } | undefined} */ (body?.output_config?.format?.schema);
    if (body?.output_config?.format?.type === 'json_schema') {
      if (schema?.properties?.days) return { json: calendar(body) };
      return { json: pack(body) };
    }
    return { text: rewrite(body) };
  },
};
