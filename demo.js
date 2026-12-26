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
const TAG_COUNT = { instagram: 6, facebook: 2, tiktok: 4, linkedin: 3, x: 2, whatsapp: 0, email: 0, google_ads: 0 };
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// ---------- Reading the request ----------
function userText(body) {
  const msgs = Array.isArray(body?.messages) ? body.messages : [];
  const last = msgs[msgs.length - 1];
  if (!last) return '';
  return typeof last.content === 'string'
    ? last.content
    : (last.content || [])
        .filter((b) => b?.type === 'text')
        .map((b) => b.text)
        .join('\n');
}

function parseBrief(text) {
  const get = (label) => ((text.match(new RegExp(`^${label}: (.*)$`, 'm')) || [])[1] || '').trim();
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

function platformsRequested(text) {
  return [...text.matchAll(/^- (instagram|facebook|tiktok|linkedin|x|whatsapp|email|google_ads):/gm)].map((m) => m[1]);
}

// ---------- Facts drawn from a brief ----------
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

const CAT = {
  grooming: {
    emoji: ['✂️', '💈', '🔥'],
    noun: 'cut',
    place: 'chair',
    pain: 'waiting all day for a trim',
    benefit: 'leave looking sharp and feeling confident',
    tips: [
      'Book a weekday afternoon to skip the Saturday rush',
      'A fresh line-up every 2 weeks keeps the cut looking new',
      'Bring a photo of the style you want, it makes all the difference',
    ],
    bts: 'a time-lapse of a full cut, from first clip to the final mirror check',
    tags: ['#Barbershop', '#FreshCut', '#JamaicaBarber'],
    img: "Close-up of a crisp fade being finished, then the client's big smile in the mirror",
  },
  food: {
    emoji: ['🔥', '🍗', '😋'],
    noun: 'plate',
    place: 'counter',
    pain: 'another boring lunch',
    benefit: 'get real flavour without the long wait',
    tips: [
      'Order ahead on WhatsApp and skip the lunch line',
      'Pair it with something cold to balance the heat',
      "Ask about extra sauce, it's the best part",
    ],
    bts: 'the grill at full smoke, seasoning going on, the first cut of the day',
    tags: ['#JamaicanFood', '#LunchTime', '#FoodieJA'],
    img: 'Slow-motion shot of the food being plated straight off the grill, steam rising',
  },
  energy: {
    emoji: ['☀️', '🔋', '💡'],
    noun: 'system',
    place: 'home',
    pain: 'high JPS bills and outages',
    benefit: 'cut your power bill and keep the lights on when the grid goes down',
    tips: [
      'Check your last 3 light bills to see your real monthly usage',
      'A battery backup keeps fridges, fans and Wi-Fi running in an outage',
      'Roof direction and shade make a big difference, an assessment checks both',
    ],
    bts: 'the team on a rooftop install, panels going up row by row',
    tags: ['#SolarJamaica', '#CleanEnergy', '#BeatTheBill'],
    img: 'Drone shot of a rooftop with fresh solar panels, sun glinting, then a homeowner flicking on lights during an outage',
  },
  fitness: {
    emoji: ['💪', '🔥', '🏋️'],
    noun: 'session',
    place: 'gym floor',
    pain: 'starting and stopping again',
    benefit: 'build real strength with people who keep you accountable',
    tips: [
      'Three short sessions a week beats one long one',
      'Drink water before you feel thirsty',
      'Track one number, like push-ups, and watch it climb',
    ],
    bts: 'a 6 a.m. class warming up, music loud, coach calling the reps',
    tags: ['#FitnessJA', '#WorkoutMotivation', '#StrongerTogether'],
    img: 'Energetic group class mid-workout, coach high-fiving a member',
  },
  home: {
    emoji: ['🏠', '🔧', '✅'],
    noun: 'job',
    place: 'home',
    pain: 'a problem that keeps coming back',
    benefit: 'get it done right the first time',
    tips: [
      'Book before small problems turn into big repairs',
      'Ask for a written quote before work starts',
      'Regular servicing saves money over the year',
    ],
    bts: 'before-and-after of a recent job, start to finish',
    tags: ['#HomeServicesJA', '#JobDoneRight', '#Kingston'],
    img: 'Split-screen before and after of a finished job',
  },
  retail: {
    emoji: ['🛍️', '✨', '🔥'],
    noun: 'piece',
    place: 'store',
    pain: 'searching everywhere for the right piece',
    benefit: "find something you'll love wearing",
    tips: [
      'Shop early in the week for the best sizes',
      'Build an outfit around one statement piece',
      "Ask us about pieces that aren't on the rails yet",
    ],
    bts: 'unboxing the new arrivals and styling them on the rail',
    tags: ['#ShopLocalJA', '#NewArrivals', '#JamaicanStyle'],
    img: 'Flat-lay of the featured pieces on a bright backdrop, then a quick try-on',
  },
  hospitality: {
    emoji: ['🌴', '☀️', '🌊'],
    noun: 'stay',
    place: 'spot',
    pain: "a getaway that doesn't live up to the photos",
    benefit: 'switch off and actually relax',
    tips: [
      'Mid-week stays are quieter and often better value',
      'Ask about local spots only the staff know',
      'Pack light: everything you need is here',
    ],
    bts: 'the room being prepared for the next guests, fresh linens and flowers',
    tags: ['#VisitJamaica', '#Staycation', '#IslandLife'],
    img: 'Golden-hour shot of the view from the room, slow pan to a drink on the balcony',
  },
  education: {
    emoji: ['📚', '✏️', '🎓'],
    noun: 'class',
    place: 'classroom',
    pain: 'falling behind before exams',
    benefit: 'go into exams prepared and confident',
    tips: [
      'Twenty minutes of past papers a day adds up fast',
      'Teach a topic to someone else to really learn it',
      'Start revision six weeks out, not six days',
    ],
    bts: 'a tutor walking through a tricky past-paper question on the board',
    tags: ['#CXC', '#StudyTips', '#EducationJA'],
    img: 'Student at a desk with past papers, then a big smile holding a results slip',
  },
  health: {
    emoji: ['🩺', '💙', '✅'],
    noun: 'visit',
    place: 'clinic',
    pain: 'putting off a check-up',
    benefit: 'get answers and peace of mind',
    tips: [
      'Book routine check-ups at the same time every year',
      'Write down your questions before your visit',
      'Bring a list of any medication you take',
    ],
    bts: 'the team setting up for the day and a warm welcome at the front desk',
    tags: ['#HealthJA', '#Wellness', '#CheckUp'],
    img: 'Friendly staff welcoming a patient at a bright, clean reception',
  },
  general: {
    emoji: ['✨', '🔥', '👉'],
    noun: 'offer',
    place: 'shop',
    pain: 'settling for less',
    benefit: 'get more for your money',
    tips: [
      "Ask us anything, we're happy to help",
      'Follow for weekly updates and offers',
      'Share this with someone who needs it',
    ],
    bts: 'the team getting ready for the day',
    tags: ['#SupportLocal', '#JamaicaBusiness', '#ShopLocal'],
    img: 'Bright photo of the product or team with the offer on screen',
  },
};

const camel = (s) =>
  String(s)
    .replace(/&/g, ' And ')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join('');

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
    {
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
    }[cat];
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
    c: CAT[cat],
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

function hashtags(f, platform) {
  const n = TAG_COUNT[platform] || 0;
  if (!n) return [];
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

// ---------- Voice ----------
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
const voiceOf = (v) => VOICE[v] || VOICE.friendly;
const emo = (f, i = 0) => (voiceOf(f.voice).emo > i ? ` ${f.c.emoji[i % f.c.emoji.length]}` : '');
const bang = (f) => (voiceOf(f.voice).excl ? '!' : '.');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const PROPER =
  /^(JMD|JPS|CXC|CSEC|CAPE|January|February|March|April|May|June|July|August|September|October|November|December|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Christmas|Easter|Jamaica|Kingston|WhatsApp|Instagram|Facebook|TikTok|I\b)/;
const lc = (s) => (/^[A-Z][a-z]/.test(s) && !PROPER.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const titleCase = (s) => String(s).replace(/\b([a-z])/g, (m, c, i, str) => (str[i - 1] === '-' ? c : c.toUpperCase()));

function hook(f, n = 0) {
  const what = lc(f.headline);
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

function benefitLine(f) {
  return (
    {
      professional: `It's a simple way to ${f.c.benefit}.`,
      bold: `${cap(f.c.benefit)}. Simple.`,
      playful: `Side effects include: the urge to ${f.c.benefit}${emo(f, 2)}`,
      luxury: `Designed for those who expect to ${f.c.benefit}.`,
      'caribbean warm': `Come ${f.c.benefit}, no stress.${emo(f, 1)}`,
    }[f.voice] || `Come ${f.c.benefit}.${emo(f)}`
  );
}

function detailsLine(f) {
  const bits = [];
  if (f.price && !f.headline.includes(f.price)) bits.push(f.price);
  if (f.when && !f.headline.includes(f.when)) bits.push(f.when);
  bits.push(...f.extras.filter((e) => !(f.when && e.includes(f.when))));
  return bits.length ? `${bits.map(cap).join(' · ')}` : '';
}

// ---------- Platform pieces (generated) ----------
function trimTo(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const at = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('\n'));
  return (at > max * 0.5 ? cut.slice(0, at + 1) : cut.replace(/\s+\S*$/, '')).trim();
}

function genPiece(f, platform) {
  const v = voiceOf(f.voice);
  const tags = hashtags(f, platform);
  const details = detailsLine(f);
  const img = f.c.img;
  switch (platform) {
    case 'instagram':
      return {
        title: '',
        body: [
          hook(f),
          '',
          `${benefitLine(f)}`,
          details && `${voiceOf(f.voice).emo ? '📍 ' : ''}${details}`,
          `Made for ${f.audience}.`,
          '',
          `👉 ${v.cta(f)}`,
          v.sign,
        ]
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

// ---------- Hand-written pieces for the sample briefs (in their own voice) ----------
const PRESETS = {
  'Crown & Blade Barbershop|caribbean warm': {
    angle:
      'Back-to-school confidence starts in the barber chair: a fresh JMD 1,200 trim on a quiet weekday afternoon, so parents skip the Saturday rush.',
    pieces: {
      instagram: {
        title: '',
        body: 'Wah gwaan, Kingston parents! 👋 Back-to-school season reach, and every youth deserve to walk through that school gate looking SHARP ✂️\n\nAll August, kids cuts are just JMD 1,200, every weekday. Come through in the afternoon when the shop is nice and quiet: no long Saturday wait, no stress.\n\n💈 Walk-ins welcome\n📍 Crown & Blade Barbershop, Kingston\n📲 Book on WhatsApp: [WHATSAPP NUMBER]\n\nFresh trim, big confidence. Make we get dem ready! 🔥',
        hashtags: ['#CrownAndBlade', '#BackToSchool', '#KingstonBarber', '#KidsCuts', '#FreshCut', '#JamaicaBarber'],
        cta: 'Book on WhatsApp or walk in any weekday afternoon',
        image_idea:
          'Before-and-after of a young client getting a clean fade, ending with him holding up his new school bag and grinning at the mirror. Text: "Kids cuts JMD 1,200, weekdays in August".',
      },
      facebook: {
        title: '',
        body: "Parents, we see you juggling books, uniforms and shoes this August 🙌🏾 Let us handle the trim.\n\nCrown & Blade's back-to-school special: kids cuts for JMD 1,200, every weekday in August. Weekday afternoons are our quietest time, so you're in and out before homework time.\n\nWalk-ins welcome, or book your spot on WhatsApp: [WHATSAPP NUMBER].\n\nTag a parent who needs this! 👇🏾",
        hashtags: ['#CrownAndBlade', '#BackToSchool'],
        cta: 'Book on WhatsApp or tag a parent',
        image_idea:
          'Carousel: 1) offer card "Kids cuts JMD 1,200 · Weekdays in August", 2) a barber lining up a young client, 3) three fresh cuts side by side.',
      },
      tiktok: {
        title: 'Back-to-school trim for JMD 1,200? Say less ✂️ #BackToSchool',
        body: 'HOOK (0-2s): Kid walks in with an overgrown \'fro. [On-screen: "First day of school is in 2 weeks..."]\nBEAT 1: Barber spins the chair round, clippers buzzing. [On-screen: "Kids cuts JMD 1,200"]\nBEAT 2: Quick time-lapse of the fade coming together. [On-screen: "Every weekday in August"]\nBEAT 3: Mirror reveal, kid nods slow, parent gives a thumbs up. [On-screen: "No Saturday wait"]\nBEAT 4: Barber points at camera: "Weekday afternoon, walk-ins welcome."\nCTA: "Book pon WhatsApp, link in bio!" [On-screen: Crown & Blade, Kingston]',
        hashtags: ['#BackToSchool', '#BarberTok', '#KingstonJA', '#FreshCut'],
        cta: 'Book on WhatsApp, link in bio',
        image_idea: 'Vertical time-lapse of a fade with a big mirror-reveal moment; trending dancehall audio.',
      },
      linkedin: {
        title: '',
        body: "Small business lesson from our shop floor this summer.\n\nEvery Saturday our chairs are full and the waiting area is packed. Every weekday afternoon? Quiet.\n\nSo instead of turning people away on weekends, we're giving parents a reason to come midweek: kids cuts for JMD 1,200, every weekday in August, walk-ins welcome.\n\nParents skip the queue, the kids are school-ready, and our barbers stay busy all week. Everybody wins.\n\nIf you run a service business, look at your quietest hours. There's usually an offer hiding in there.\n\nCrown & Blade Barbershop, Kingston. Bookings on WhatsApp.",
        hashtags: ['#SmallBusinessJA', '#Entrepreneurship', '#Kingston'],
        cta: 'Book on WhatsApp',
        image_idea: 'A clean shot of the shop interior on a calm weekday afternoon, one barber mid-cut.',
      },
      x: {
        title: '',
        body: 'Back-to-school trims sorted ✂️ Kids cuts JMD 1,200, every weekday in August at Crown & Blade. Skip the Saturday rush, come through in the afternoon. Walk-ins welcome, or book on WhatsApp.',
        hashtags: ['#BackToSchool', '#Kingston'],
        cta: 'Book on WhatsApp',
        image_idea: 'Square graphic: "Kids cuts JMD 1,200 · weekdays in August" over a fresh fade photo.',
      },
      whatsapp: {
        title: '',
        body: "Hi fam 👋🏾\n\n*Back-to-school special at Crown & Blade* ✂️\nKids cuts just *JMD 1,200*, every weekday in August.\n\nCome through in the afternoon: the shop is quiet, so no long wait. Walk-ins welcome!\n\nReply here with a day and time and we'll hold the chair for you 💈",
        hashtags: [],
        cta: 'Reply with a day and time',
        image_idea: 'Square offer card with the price, dates and a WhatsApp icon.',
      },
      email: {
        title: 'Back-to-school cuts: JMD 1,200, weekdays in August',
        body: "Hi [FIRST NAME],\n\nBack-to-school season reach, and we know the list is long: books, uniforms, shoes... Let us take care of the trim.\n\nAll August, kids cuts at Crown & Blade are just JMD 1,200, every weekday. Weekday afternoons are our quietest time, so you won't spend your Saturday in the queue.\n\nWalk-ins are welcome, or book your spot on WhatsApp at [WHATSAPP NUMBER].\n\nSee you in the chair!\nThe Crown & Blade team, Kingston",
        hashtags: [],
        cta: 'Book on WhatsApp',
        image_idea:
          'Header photo of a smiling kid with a fresh cut and a school backpack; one "Book on WhatsApp" button.',
      },
      google_ads: {
        title: 'Kids Cuts JMD 1,200 Kingston',
        body: 'Back-to-school kids cuts every weekday in August. Walk-ins welcome. Book on WhatsApp.',
        hashtags: [],
        cta: 'Book on WhatsApp',
        image_idea: 'Text ad. Add a call/WhatsApp extension and a location extension for the shop.',
      },
    },
  },
  'Blue Mahoe Solar|professional': {
    angle:
      'Take back control from JPS: a free, no-obligation home assessment shows Mandeville homeowners exactly how much solar and battery backup could save them, and what it would cost.',
    pieces: {
      instagram: {
        title: '',
        body: "Your light bill shouldn't be the most stressful envelope in the house.\n\nThis month, Blue Mahoe Solar is offering free home solar assessments and battery backup quotes for homeowners in Mandeville.\n\nIn one visit, we'll:\n☀️ Review your recent JPS bills and real usage\n🔋 Check your roof, shade and the best battery setup for outages\n📄 Give you a clear, written quote, with no obligation\n\nBook your free assessment: [PHONE / BOOKING LINK]",
        hashtags: ['#BlueMahoeSolar', '#SolarJamaica', '#Mandeville', '#BatteryBackup', '#CleanEnergy'],
        cta: 'Book your free assessment',
        image_idea:
          'Drone shot of a Mandeville rooftop with panels installed, then a family kitchen with the lights on while the street is dark.',
      },
      facebook: {
        title: '',
        body: "Another outage, another high bill? You're not alone, Mandeville.\n\nThis month, Blue Mahoe Solar is offering free home solar assessments and battery backup quotes. One of our technicians will review your usage, check your roof and recommend a system sized for your home, with a written quote you can take your time with.\n\nThere's no cost and no obligation.\n\nBook your free assessment: [PHONE / BOOKING LINK]",
        hashtags: ['#SolarJamaica', '#Mandeville'],
        cta: 'Book your free assessment',
        image_idea:
          'Carousel: 1) "Free assessment this month" card, 2) technician on a roof with a tablet, 3) sample savings breakdown with [AMOUNT] placeholders.',
      },
      tiktok: {
        title: 'What a free solar assessment actually looks like ☀️',
        body: 'HOOK (0-2s): Hand holding a JPS bill. [On-screen: "If this bill stresses you out..."]\nBEAT 1: Technician arrives, shakes hands at the gate. [On-screen: "Free home solar assessment"]\nBEAT 2: Quick shots: checking the roof, measuring shade, reviewing the bill. [On-screen: "Roof · usage · backup needs"]\nBEAT 3: Tablet showing a quote screen with figures blurred. [On-screen: "Written quote, no obligation"]\nBEAT 4: Outage on the street, lights still on inside. [On-screen: "Battery backup = lights on"]\nCTA: "Book your free assessment this month." [On-screen: Blue Mahoe Solar · Mandeville]',
        hashtags: ['#SolarJamaica', '#Mandeville', '#EnergyTok', '#BatteryBackup'],
        cta: 'Book your free assessment',
        image_idea: 'Vertical documentary-style walkthrough of a real assessment visit, calm voiceover.',
      },
      linkedin: {
        title: '',
        body: "Electricity is one of the biggest monthly costs for Jamaican households, and outages add a cost of their own: spoiled food, lost work, sleepless nights.\n\nAt Blue Mahoe Solar we've found most homeowners don't need a sales pitch. They need clear numbers.\n\nSo this month we're offering free home solar assessments and battery backup quotes in Mandeville. We review actual usage, assess the roof and shading, and provide a written proposal the homeowner can evaluate at their own pace.\n\nIf you or someone you know has been considering solar, now is a practical time to get the facts.\n\nBook an assessment: [PHONE / BOOKING LINK]",
        hashtags: ['#RenewableEnergy', '#Jamaica', '#Solar'],
        cta: 'Book an assessment',
        image_idea: 'Professional photo of the installation team in front of a completed residential system.',
      },
      x: {
        title: '',
        body: 'Tired of high JPS bills and outages? Blue Mahoe Solar is offering free home solar assessments and battery backup quotes in Mandeville this month. No obligation. Book now: [LINK]',
        hashtags: ['#SolarJamaica', '#Mandeville'],
        cta: 'Book now',
        image_idea: 'Clean graphic: "Free solar assessment · This month · Mandeville".',
      },
      whatsapp: {
        title: '',
        body: "Hello 👋\n\n*Free home solar assessment this month*\nBlue Mahoe Solar will review your JPS bills, check your roof and quote a battery backup for outages, at no cost and no obligation.\n\nReply *ASSESS* with your area in Mandeville and a convenient day, and we'll confirm your visit.",
        hashtags: [],
        cta: 'Reply ASSESS to book',
        image_idea: 'Square card with a sun icon, "Free assessment" and "This month only".',
      },
      email: {
        title: 'Your free solar assessment (this month only)',
        body: "Hi [FIRST NAME],\n\nIf high electricity bills and outages are a regular part of life at home, there's a practical way to find out what solar could do for you.\n\nThis month, Blue Mahoe Solar is offering free home solar assessments and battery backup quotes in Mandeville. One visit covers:\n- A review of your recent JPS bills and usage\n- A roof and shading check\n- A battery backup recommendation for outages\n- A written quote, with no obligation\n\nBook your assessment at [PHONE / BOOKING LINK].\n\nKind regards,\nThe Blue Mahoe Solar team",
        hashtags: [],
        cta: 'Book your assessment',
        image_idea: 'Header: rooftop panels against a blue Mandeville sky, single "Book my free assessment" button.',
      },
      google_ads: {
        title: 'Free Solar Assessment',
        body: 'Cut high JPS bills. Free home assessment and battery backup quote in Mandeville.',
        hashtags: [],
        cta: 'Book now',
        image_idea: 'Text ad with call extension and a sitelink to "How solar savings work".',
      },
    },
  },
  'Pepper Pot Jerk Centre|playful': {
    angle:
      '"Friday finally has a flavour": a JMD 1,450 jerk pork and festival combo that turns the end-of-week lunch break into the highlight of the week.',
    pieces: {
      instagram: {
        title: '',
        body: "Friday just got a whole lot spicier 🔥🐷\n\nNEW at Pepper Pot: jerk pork + festival combo for just JMD 1,450. Smoky, sweet, a little bit dangerous... and only on Fridays 😮‍💨\n\nOffice crew, students, anyone who survived the week: you've earned this.\n\n📍 New Kingston\n🛵 Can't leave your desk? Order delivery on our WhatsApp line: [WHATSAPP NUMBER]\n\nSet your Friday alarm now ⏰",
        hashtags: ['#PepperPotJerk', '#JerkPork', '#NewKingston', '#FridayLunch', '#JamaicanFood', '#FoodieJA'],
        cta: 'Order on WhatsApp or stop by on Friday',
        image_idea:
          'Slow-motion of jerk pork being chopped on the board, festival dropping onto the plate, steam and smoke. Text: "Fridays only · JMD 1,450".',
      },
      facebook: {
        title: '',
        body: 'Quick question: what\'s better than Friday? 🤔\n\nFriday with a jerk pork and festival combo. 😋\n\nOur NEW combo is here, JMD 1,450, Fridays only, right in New Kingston. Bring the work crew, bring your study group, or let us bring it to you: order delivery through our WhatsApp line [WHATSAPP NUMBER].\n\nTag the friend who always says "wah we a eat fi lunch?" 👇',
        hashtags: ['#PepperPotJerk', '#NewKingston'],
        cta: 'Order on WhatsApp / tag a friend',
        image_idea:
          'Carousel: 1) hero shot of the combo, 2) pork on the grill with smoke, 3) happy office group digging in (with permission).',
      },
      tiktok: {
        title: "POV: it's finally Friday and you smell jerk 🔥 #FridayLunch",
        body: 'HOOK (0-2s): Person at a desk, sniffs the air, slowly turns to camera. [On-screen: "POV: it\'s Friday and you smell jerk pork"]\nBEAT 1: Smash cut to the grill, pork sizzling. [On-screen: "NEW jerk pork + festival combo"]\nBEAT 2: Chop chop chop on the board, festival hits the plate. [On-screen: "JMD 1,450"]\nBEAT 3: First bite, dramatic slow-mo eye close. [On-screen: "Fridays only 😮‍💨"]\nBEAT 4: Delivery rider zooms off. [On-screen: "Can\'t leave work? We deliver"]\nCTA: "Order on WhatsApp, link in bio!" [On-screen: Pepper Pot · New Kingston]',
        hashtags: ['#FoodTok', '#JerkPork', '#NewKingston', '#FridayLunch'],
        cta: 'Order on WhatsApp, link in bio',
        image_idea: 'Vertical, fast-cut, comedic POV with a trending sound; finish on the full plate.',
      },
      linkedin: {
        title: '',
        body: "Team morale idea for Friday that costs less than you'd think: lunch.\n\nPepper Pot Jerk Centre in New Kingston just launched a jerk pork and festival combo for JMD 1,450, available on Fridays.\n\nWe deliver to offices through our WhatsApp line, so you can order for the whole team without anyone leaving their desk.\n\nSmall gesture, big Friday energy. Message us for group orders: [WHATSAPP NUMBER].",
        hashtags: ['#NewKingston', '#TeamCulture', '#SupportLocal'],
        cta: 'Message us for group orders',
        image_idea: 'Office table spread with combo boxes and a team mid-laugh.',
      },
      x: {
        title: '',
        body: 'NEW at Pepper Pot: jerk pork + festival combo, JMD 1,450 🔥 Fridays only in New Kingston. Stuck at your desk? We deliver, order on WhatsApp. Friday, sorted.',
        hashtags: ['#JerkPork', '#NewKingston'],
        cta: 'Order on WhatsApp',
        image_idea: 'Close-up of the combo with "Fridays only" stamp.',
      },
      whatsapp: {
        title: '',
        body: "Hey hey! 👋🔥\n\n*NEW: Jerk pork + festival combo*\nJust *JMD 1,450*, Fridays only at Pepper Pot, New Kingston.\n\nStuck at work? We deliver 🛵\nReply *COMBO* with how many and your office address, and we'll get it to you hot.",
        hashtags: [],
        cta: 'Reply COMBO to order',
        image_idea: 'Square mouth-watering photo of the combo with the price in the corner.',
      },
      email: {
        title: 'Fridays just got spicier: JMD 1,450 jerk combo',
        body: "Hi [FIRST NAME],\n\nWe made Friday better. You're welcome. 😄\n\nOur NEW jerk pork and festival combo is here: smoky jerk pork, sweet golden festival, all for JMD 1,450. The catch? It's only on Fridays.\n\nPop by our New Kingston counter at lunch, or skip the walk and order delivery on our WhatsApp line: [WHATSAPP NUMBER].\n\nSee you Friday!\nThe Pepper Pot crew",
        hashtags: [],
        cta: 'Order on WhatsApp',
        image_idea: 'Header GIF of the pork being chopped, then a big "Order on WhatsApp" button.',
      },
      google_ads: {
        title: 'Jerk Pork Combo JMD 1,450',
        body: 'New jerk pork and festival combo, Fridays only in New Kingston. Order delivery now.',
        hashtags: [],
        cta: 'Order now',
        image_idea: 'Text ad with a WhatsApp/call extension and location extension.',
      },
    },
  },
};

function presetFor(f) {
  return PRESETS[`${f.business}|${f.voice}`] || null;
}

function angleFor(f) {
  const a =
    {
      professional: `Make the decision easy: show ${f.audience} exactly what ${lc(f.headline)} gives them and how to take the next step.`,
      bold: `Own the moment: ${lc(f.headline)} is the no-brainer ${f.audience} have been waiting for.`,
      playful: `Have fun with it: ${lc(f.headline)} as the treat ${f.audience} didn't know they needed.`,
      luxury: `Quiet confidence: position ${lc(f.headline)} as a considered, premium choice.`,
      'caribbean warm': `Talk to ${f.audience} like a neighbour: ${lc(f.headline)}, with real local warmth.`,
    }[f.voice] || `Keep it friendly and clear: ${lc(f.headline)} as the easy win for ${f.audience}.`;
  return a.replace(/\.\.$/, '.');
}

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
  if (preset && CAL_OVERRIDES[f.business])
    CAL_OVERRIDES[f.business].forEach((o, i) => {
      Object.assign(days[i], o);
    });
  const theme = preset
    ? CAL_THEMES[f.business]
    : `${cap(f.label || f.headline)}: one week that moves ${f.audience} from "I saw it" to "${f.contactShort === 'DM us' ? 'I sent a message' : 'I booked'}".`;
  return { theme, days };
}

const CAL_THEMES = {
  'Crown & Blade Barbershop':
    'Back-to-school ready: a week of fresh cuts, parent-friendly tips and reasons to skip the Saturday queue.',
  'Blue Mahoe Solar':
    'From bill shock to clear numbers: a week that walks Mandeville homeowners through the free solar assessment.',
  'Pepper Pot Jerk Centre':
    'Countdown to Friday: build the hype all week for the new JMD 1,450 jerk pork and festival combo.',
};
const CAL_OVERRIDES = {
  'Crown & Blade Barbershop': [
    {
      hook: 'Back-to-school special is ON! ✂️',
      caption: 'Kids cuts JMD 1,200, every weekday in August. Weekday afternoons = no long wait. Walk-ins welcome! 💈',
    },
    {
      hook: 'From shaggy to school-ready in 20 minutes',
      caption:
        'Watch one of our barbers turn summer hair into a crisp, school-approved cut. Which style yuh youth want? 👇🏾',
    },
    {
      hook: '3 ways to keep a cut fresh till mid-term',
      caption: '1) Line-up every 2 weeks 2) Soft brush, every morning 3) Durag at night. Save this, parents! 📌',
    },
    {
      hook: 'Parents rate the experience',
      caption: '"[PARENT QUOTE]" - [PARENT NAME]. Thank you for trusting us with the youths! 🙏🏾',
    },
    {
      hook: 'Friday reminder: beat the Saturday rush',
      caption:
        'Weekday afternoons are still open this week. Kids cuts JMD 1,200, book on WhatsApp: [WHATSAPP NUMBER] 📲',
    },
  ],
  'Pepper Pot Jerk Centre': [
    {
      hook: 'Something NEW is coming Friday 👀🔥',
      caption: 'We cooked up a jerk pork and festival combo. JMD 1,450. Fridays only. Mark your calendar 📅',
    },
    {
      hook: 'Meet the pork 🐷🔥',
      caption: 'Seasoned overnight, smoked slow, chopped to order. This is why Friday tastes different.',
    },
    {
      hook: 'Festival: sweet, crispy, perfect',
      caption: 'The best partner jerk pork ever had. Hot tip: order ahead on WhatsApp and skip the lunch line 😏',
    },
    {
      hook: 'Office crews, we see you',
      caption: 'Group lunch on Friday? Message us your order on WhatsApp and we deliver across New Kingston 🛵',
    },
    {
      hook: "IT'S FRIDAY! Combo day 🔥",
      caption:
        'Jerk pork + festival, JMD 1,450. Counter or delivery, your choice. Order on WhatsApp: [WHATSAPP NUMBER]',
    },
  ],
  'Blue Mahoe Solar': [
    {
      hook: 'Free solar assessments are open this month',
      caption:
        'Blue Mahoe Solar will review your JPS bills, check your roof and quote a battery backup, at no cost or obligation.',
    },
    {
      hook: 'What happens during an assessment?',
      caption:
        'Bill review, roof and shading check, battery backup sizing, written quote. About one visit, no pressure.',
    },
    {
      hook: 'Why your roof direction matters',
      caption:
        'Panels facing the right way, with little shade, produce noticeably more power. Our assessment checks both.',
    },
    {
      hook: 'Lights on during the last outage',
      caption: '"[CUSTOMER QUOTE]" - [CUSTOMER NAME], Mandeville. Battery backup keeps the essentials running.',
    },
    {
      hook: 'Assessment slots are filling for this month',
      caption: 'Book your free home solar assessment and battery backup quote: [PHONE / BOOKING LINK].',
    },
  ],
};

// ---------- Rewrites ----------
function limitFrom(system) {
  const m = String(system).match(/stay under (\d+) characters/);
  return m ? Number(m[1]) : 3000;
}
const EMOJIS = ['🔥', '😄', '🎉', '✨', '🙌', '😋', '💥', '🤩'];
const CTA_RE =
  /whats ?app|\bbook\b|\bcall\b|\border\b|\bdm\b|\blink\b|\breply\b|\bvisit\b|\bshop\b|\bcome through\b|\bwalk-ins?\b/i;
const splitSentences = (t) =>
  t.split(/(?<=[.!?…](?:\s*\p{Extended_Pictographic}\uFE0F?)*)\s+(?=[^\s\p{Extended_Pictographic}])/u).filter(Boolean);
const hasEmoji = (t) => /\p{Extended_Pictographic}/u.test(t);
const isGreeting = (l) =>
  /^(hi|hello|hey|wah gwaan|good (morning|afternoon|evening))\b[^.!?\n]{0,25}[!.,]?\s*\p{Extended_Pictographic}*\s*$/iu.test(
    l.trim(),
  );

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
  respond(body) {
    const schema = body?.output_config?.format?.schema;
    if (body?.output_config?.format?.type === 'json_schema') {
      if (schema?.properties?.days) return { json: calendar(body) };
      return { json: pack(body) };
    }
    return { text: rewrite(body) };
  },
};
