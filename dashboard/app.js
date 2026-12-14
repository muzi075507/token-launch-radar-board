// Token Launch Radar dashboard: renders window.RADAR (written by main.ts from
// the same board as board.json), with search, category filter, pre-token and
// watchlist toggles, sorting, and a per-protocol farm-plan detail view.
const data = window.RADAR;
const rows = data.rows;
const $ = id => document.getElementById(id);
const money = v => v >= 1e9 ? '$' + (v / 1e9).toFixed(2) + 'B'
  : v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M'
  : '$' + Math.round(v / 1e3) + 'K';
const pct = v => v === null || v === undefined ? '—'
  : (v >= 0 ? '+' : '') + v.toFixed(1) + '%'; // snapshot stores percent

const preToken = rows.filter(r => !r.has_token);
$('subtitle').textContent =
  `Pre-token protocols ranked by implied launch value · snapshot ${data.as_of}`;
$('stats').innerHTML = [
  [rows.length, 'protocols tracked'],
  [preToken.length, 'pre-token'],
  [rows.filter(r => r.watchlist).length, 'on watchlist'],
  [money(preToken.reduce((s, r) => s + r.implied_value_usd, 0)), 'implied value, pre-token'],
].map(([v, l]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('');

const cats = [...new Set(rows.map(r => r.category).filter(Boolean))].sort();
$('cat').innerHTML = '<option value="">All categories</option>' +
  cats.map(c => `<option>${c}</option>`).join('');

let selected = null;
function visible() {
  const q = $('q').value.trim().toLowerCase();
  const cat = $('cat').value;
  let list = rows.filter(r =>
    (!$('preOnly').checked || !r.has_token) &&
    (!$('watchOnly').checked || r.watchlist) &&
    (!cat || r.category === cat) &&
    (!q || (r.name + ' ' + (r.category || '') + ' ' + r.chains.join(' ')).toLowerCase().includes(q)));
  const sort = $('sort').value;
  if (sort === 'tvl') list = [...list].sort((a, b) => b.tvl_usd - a.tvl_usd);
  if (sort === 'change') list = [...list].sort((a, b) => (b.change_7d ?? -9) - (a.change_7d ?? -9));
  return list.slice(0, 120);
}

function render() {
  const list = visible();
  $('empty').hidden = list.length > 0;
  document.querySelector('#board tbody').innerHTML = list.map(r => `
    <tr data-slug="${r.slug}" class="${selected === r.slug ? 'selected' : ''}">
      <td class="rank">${r.rank}</td>
      <td class="name">${r.name}${r.watchlist ? '<span class="watch">★ watchlist</span>' : ''}</td>
      <td>${r.category ?? '—'}</td>
      <td class="num"><strong>${money(r.implied_value_usd)}</strong></td>
      <td class="num">${money(r.tvl_usd)}</td>
      <td class="num ${r.change_7d >= 0 ? 'up' : 'down'}">${pct(r.change_7d)}</td>
      <td>${r.chains.slice(0, 3).join(', ')}${r.chains.length > 3 ? ' +' + (r.chains.length - 3) : ''}</td>
      <td>${r.has_token ? '<span class="badge launched">token live</span>' : '<span class="badge">pre-token</span>'}</td>
    </tr>`).join('');
  for (const tr of document.querySelectorAll('#board tbody tr')) {
    tr.onclick = () => { selected = tr.dataset.slug; render(); showDetail(); };
  }
}

function showDetail() {
  const r = rows.find(x => x.slug === selected);
  if (!r) return;
  $('detail').innerHTML = `
    <h2>#${r.rank} ${r.name}</h2>
    <div class="meta">${r.category ?? 'Uncategorised'} · ${r.chains.join(', ')}</div>
    <div class="kv">
      <span>Implied launch value</span><b>${money(r.implied_value_usd)}</b>
      <span>TVL</span><b>${money(r.tvl_usd)}</b>
      <span>7-day TVL change</span><b class="${r.change_7d >= 0 ? 'up' : 'down'}">${pct(r.change_7d)}</b>
      <span>Listed since</span><b>${r.listed_at ?? 'unknown'}</b>
      <span>Token status</span><b>${r.has_token ? 'already launched' : 'none recorded'}</b>
      <span>Watchlist</span><b>${r.watchlist ? 'yes' : 'no'}</b>
    </div>
    <strong>Farm plan</strong>
    <ol>${r.farm_steps.map(s => `<li>${s}</li>`).join('')}</ol>
    <p class="hint">Steps are a starting plan with expected cost and time, not a guarantee of any airdrop.</p>`;
}

for (const id of ['q', 'cat', 'preOnly', 'watchOnly', 'sort']) {
  $(id).addEventListener('input', render);
}
// Screenshot staging: ?shot=detail|filtered pre-applies a view.
const shot = new URLSearchParams(location.search).get('shot');
if (shot === 'filtered') { $('cat').value = 'Lending'; $('watchOnly').checked = false; }
render();
if (shot === 'detail' || !shot) {
  selected = (shot === 'detail' ? rows.filter(r => r.watchlist)[1] : rows.find(r => !r.has_token))?.slug;
  render(); showDetail();
}
