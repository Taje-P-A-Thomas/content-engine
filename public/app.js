const form = /** @type {HTMLFormElement} */ (document.getElementById('brief'));
const results = document.getElementById('results');
const statusEl = document.getElementById('formStatus');
const genBtn = /** @type {HTMLButtonElement} */ (document.getElementById('genBtn'));
const calBtn = /** @type {HTMLButtonElement} */ (document.getElementById('calBtn'));
/**
 * Looks up an element by id. Returns `any` on purpose: the page uses many kinds of element
 * (inputs, buttons, panels), each checked where it is used.
 * @param {string} id
 * @returns {any}
 */
const $ = (id) => document.getElementById(id);
let platformsMeta = {};
let busy = false;
const placeholderHtml = results.innerHTML;

const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const PRESETS = {
  barber: {
    business: 'Crown & Blade Barbershop',
    offer: 'Back-to-school special: kids cuts JMD 1,200 every weekday in August, walk-ins welcome',
    audience: 'Parents in Kingston with school-age boys',
    goal: 'Fill weekday afternoon chairs',
    voice: 'caribbean warm',
    location: 'Kingston, Jamaica',
    contact: 'WhatsApp +1 876 555 0142',
    extra: 'Book on WhatsApp',
  },
  solar: {
    business: 'Blue Mahoe Solar',
    offer: 'Free home solar assessment and battery backup quote this month',
    audience: 'Homeowners tired of high JPS bills and outages',
    goal: 'Get consultation bookings',
    voice: 'professional',
    location: 'Mandeville, Jamaica',
    contact: '+1 876 555 0187',
    extra: '',
  },
  food: {
    business: 'Pepper Pot Jerk Centre',
    offer: 'New jerk pork and festival combo, JMD 1,450, Fridays only',
    audience: 'Office workers and students in New Kingston',
    goal: 'Lunch-time foot traffic and delivery orders',
    voice: 'playful',
    location: 'New Kingston, Jamaica',
    contact: 'WhatsApp +1 876 555 0163',
    extra: 'Delivery through our WhatsApp line',
  },
};

function brief() {
  return {
    business: $('business').value,
    offer: $('offer').value,
    audience: $('audience').value,
    goal: $('goal').value,
    voice: $('voice').value,
    location: $('location').value,
    contact: $('contact').value,
    extra: $('extra').value,
  };
}
const chosenPlatforms = () =>
  [...document.querySelectorAll('#platforms input:checked')].map((/** @type {HTMLInputElement} */ i) => i.value);

async function post(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}
function setBusy(on, text = '') {
  busy = on;
  genBtn.disabled = on;
  calBtn.disabled = on;
  if (!on && results.querySelector('.loading-stack')) results.innerHTML = placeholderHtml;
  if (on)
    results.innerHTML =
      '<div class="loading-stack"><div class="card skeleton" style="height:56px"></div><div class="card skeleton" style="height:220px"></div><div class="card skeleton" style="height:220px"></div></div>';
  statusEl.innerHTML = on ? `<span class="spinner dark"></span> ${esc(text)}` : esc(text);
}

function counter(piece) {
  if (!piece.limit) return '';
  const cls = piece.over_limit ? 'bad' : piece.chars > piece.limit * 0.9 ? 'warn' : 'ok';
  return `<span class="pill ${cls}" data-count>${piece.chars} / ${piece.limit}</span>`;
}

function renderPack(data) {
  results.innerHTML = `
    <div class="angle"><strong>Big idea:</strong> ${esc(data.angle)}</div>
    ${data.pieces
      .map(
        (p, i) => `
      <article class="piece card" data-i="${i}" data-platform="${esc(p.platform)}" data-limit="${p.limit || ''}">
        <div class="piece-head"><h3>${esc(p.label)}</h3>${counter(p)}</div>
        ${p.title ? `<div class="title">${esc(p.title)}${p.title_over_limit ? ' <span class="pill bad">title too long</span>' : ''}</div>` : ''}
        <div class="body" contenteditable="true" spellcheck="true">${esc(p.body)}</div>
        ${p.hashtags.length ? `<div class="tags">${p.hashtags.map(esc).join(' ')}</div>` : ''}
        <div class="idea">🎨 ${esc(p.image_idea)}</div>
        <div class="tools">
          <button class="btn small" data-act="copy">Copy</button>
          <button class="btn small secondary" data-act="Make it shorter and punchier">Shorter</button>
          <button class="btn small secondary" data-act="Make it more fun and playful">More fun</button>
          <button class="btn small secondary" data-act="Write a completely different version with a new hook">New version</button>
        </div>
      </article>`,
      )
      .join('')}`;
}

function renderCalendar(data) {
  results.innerHTML = `
    <div class="angle"><strong>This week's theme:</strong> ${esc(data.theme)}</div>
    <div class="card cal"><table>
      <thead><tr><th>Day</th><th>Where</th><th>Hook</th><th>Caption</th><th>CTA</th></tr></thead>
      <tbody>${data.days
        .map(
          (d) => `<tr>
        <td><strong>${esc(d.day)}</strong><div class="muted small">${esc(d.best_time)}</div></td>
        <td>${esc(platformsMeta[d.platform]?.label || d.platform)}<div class="muted small">${esc(d.format)}</div></td>
        <td>${esc(d.hook)}</td><td class="cap">${esc(d.caption)}</td><td>${esc(d.cta)}</td></tr>`,
        )
        .join('')}</tbody>
    </table></div>`;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (busy) return;
  const platforms = chosenPlatforms();
  if (!platforms.length) {
    statusEl.textContent = 'Pick at least one platform.';
    return;
  }
  setBusy(true, 'Writing your content...');
  try {
    renderPack(await post('/api/generate', { brief: brief(), platforms }));
    setBusy(false, 'Done. Click into any post to edit it.');
  } catch (err) {
    setBusy(false, `⚠️ ${err.message}`);
  }
});

calBtn.addEventListener('click', async () => {
  if (busy || !form.reportValidity()) return;
  setBusy(true, 'Planning your week...');
  try {
    renderCalendar(await post('/api/calendar', { brief: brief(), platforms: chosenPlatforms() }));
    setBusy(false, 'Your 7-day plan is ready.');
  } catch (err) {
    setBusy(false, `⚠️ ${err.message}`);
  }
});

results.addEventListener('click', async (e) => {
  const clicked = /** @type {HTMLElement} */ (e.target);
  const act = clicked.dataset?.act;
  if (!act) return;
  const card = /** @type {HTMLElement | null} */ (clicked.closest('.piece'));
  const bodyEl = /** @type {HTMLElement} */ (card.querySelector('.body'));
  if (act === 'copy') {
    const text = [card.querySelector('.title')?.textContent, bodyEl.innerText, card.querySelector('.tags')?.textContent]
      .filter(Boolean)
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      clicked.textContent = 'Copied!';
    } catch {
      clicked.textContent = 'Select & copy';
    }
    setTimeout(() => {
      clicked.textContent = 'Copy';
    }, 1500);
    return;
  }
  const buttons = card.querySelectorAll('button');
  buttons.forEach((b) => {
    b.disabled = true;
  });
  const label = clicked.textContent;
  clicked.innerHTML = '<span class="spinner"></span>';
  try {
    const data = await post('/api/rewrite', {
      text: bodyEl.innerText,
      instruction: act,
      platform: card.dataset.platform,
      contact: $('contact').value,
    });
    bodyEl.textContent = data.text;
    updateCount(card);
  } catch (err) {
    alert(err.message);
  } finally {
    clicked.textContent = label;
    buttons.forEach((b) => {
      b.disabled = false;
    });
  }
});

function updateCount(card) {
  const limit = Number(card.dataset.limit);
  const pill = card.querySelector('[data-count]');
  if (!limit || !pill) return;
  const tags = card.querySelector('.tags')?.textContent || '';
  const n =
    card.dataset.platform === 'google_ads'
      ? card.querySelector('.body').innerText.length
      : (card.querySelector('.body').innerText + (tags ? `\n\n${tags}` : '')).length;
  pill.textContent = `${n} / ${limit}`;
  pill.className = `pill ${n > limit ? 'bad' : n > limit * 0.9 ? 'warn' : 'ok'}`;
}
results.addEventListener('input', (e) => {
  const card = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('.piece'));
  if (card) updateCount(card);
});

document.querySelector('.presets').addEventListener('click', (e) => {
  const p = PRESETS[/** @type {HTMLElement} */ (e.target).dataset?.preset];
  if (!p) return;
  for (const [k, v] of Object.entries(p)) $(k).value = v;
});

(async () => {
  const meta = await (await fetch('/api/meta')).json();
  $('voice').innerHTML = meta.voices
    .map((v) => `<option value="${esc(v)}">${esc(v[0].toUpperCase() + v.slice(1))}</option>`)
    .join('');
  const defaults = ['instagram', 'facebook', 'tiktok', 'whatsapp'];
  meta.platforms.forEach((p) => {
    platformsMeta[p.id] = p;
  });
  $('platforms').innerHTML = meta.platforms
    .map(
      (p) =>
        `<label><input type="checkbox" value="${esc(p.id)}" ${defaults.includes(p.id) ? 'checked' : ''}/> ${esc(p.label)}</label>`,
    )
    .join('');
  const LIMIT_MSG = 'Up to 6 platforms at a time.';
  $('platforms').addEventListener('change', (e) => {
    if (chosenPlatforms().length > 6) {
      e.target.checked = false;
      statusEl.textContent = LIMIT_MSG;
    } else if (statusEl.textContent === LIMIT_MSG) statusEl.textContent = ''; // back within the limit: clear the warning
  });
})();
