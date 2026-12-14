// Implied-value model for pre-token protocols, derived only from the snapshot.
//
// implied = TVL x category multiple x momentum x seasoning
//  - category multiple: how the market has historically priced a token against
//    TVL in that sector (DEX/Lending tokens trade richer than bridges/yield).
//  - momentum: 7d TVL change, clamped, so a protocol gathering deposits this
//    week is worth more than one bleeding them.
//  - seasoning: months listed with no token yet; a long tokenless run at scale
//    is exactly the profile that eventually launches (capped, diminishing).
// Protocols that already record a token are kept on the board for context but
// discounted hard and flagged, so the pre-token names own the top ranks.

export interface Protocol {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; gecko_id: string | null; symbol: string | null;
}
export interface Snapshot { as_of: string; floor_usd: number; protocols: Protocol[]; watchlist: string[] }

const MULTIPLES: Record<string, number> = {
  'Dexes': 0.85, 'Lending': 0.7, 'Liquid Staking': 0.35, 'Restaking': 0.55,
  'Yield': 0.4, 'Derivatives': 0.9, 'Options': 0.8, 'Perpetuals': 0.95,
  'Bridge': 0.15, 'CDP': 0.6, 'RWA': 0.5, 'Prediction Market': 1.1,
  'Gaming': 0.45, 'NFT Marketplace': 0.4, 'Payments': 0.65, 'Privacy': 0.7,
  'Oracle': 0.75, 'Insurance': 0.4, 'Launchpad': 0.8, 'Social': 0.6,
  'CEX': 0.04, 'Risk Curators': 0.45, 'Indexes': 0.3, 'Staking Pool': 0.25,
};
const DEFAULT_MULTIPLE = 0.5; // unknown categories price mid-pack

export function hasToken(p: Protocol): boolean {
  return p.gecko_id !== null || p.symbol !== null;
}

export function impliedValue(p: Protocol, asOf: string): number {
  const multiple = MULTIPLES[p.category ?? ''] ?? DEFAULT_MULTIPLE;
  const change = Math.max(-0.35, Math.min(0.6, (p.change_7d ?? 0) / 100)); // snapshot stores percent
  const momentum = 1 + change * 1.4;
  let months = 0;
  if (p.listed_at) {
    const ms = Date.parse(asOf) - Date.parse(p.listed_at);
    months = Math.max(0, ms / (30.44 * 86400_000));
  }
  const seasoning = 1 + Math.min(0.9, Math.log1p(months) * 0.28);
  const chainBonus = 1 + Math.min(0.25, Math.max(0, p.chains.length - 1) * 0.04);
  let value = p.tvl_usd * multiple * momentum * seasoning * chainBonus;
  if (hasToken(p)) value *= 0.08; // already launched: context, not opportunity
  if (/staked|wrapped|bridged/i.test(p.name)) value *= 0.25; // derivative of another protocol
  return Math.max(1000, Math.round(value));
}

const FARM_BY_CATEGORY: Record<string, string[]> = {
  'Dexes': ['Swap small size weekly on the main pairs; volume history is the usual points input (about $5-20 in fees and gas per week).',
            'Provide liquidity to a blue-chip pool for at least 30 days; keep the position through snapshots.'],
  'Lending': ['Deposit a stablecoin or ETH and borrow a small amount against it; both sides of the book usually count (keep health factor above 2).',
              'Maintain the position 60+ days and top up after any points announcement.'],
  'Liquid Staking': ['Stake ETH through the protocol and hold the receipt token in your own wallet, not on an exchange.',
                     'Use the receipt token once in a partner protocol to register ecosystem activity.'],
  'Restaking': ['Restake into the protocol and delegate to an operator; leave it delegated for a full quarter.',
                'Avoid frequent undelegation, which resets most loyalty multipliers.'],
  'Derivatives': ['Trade modest size weekly and keep cumulative volume growing; fees are the cost, roughly 0.05% of volume.',
                  'Hold a small open position across month-end snapshots.'],
  'Perpetuals': ['Trade modest size weekly and keep cumulative volume growing; fees are the cost, roughly 0.05% of volume.',
                 'Provide liquidity to the vault if one exists; vault shares are a common second multiplier.'],
};
const GENERIC_FARM = [
  'Use the core product with real size at least once a week; consistency beats one large deposit.',
  'Keep funds in your own wallet on the protocol for 60+ days so snapshots see a seasoned user.',
];

export function farmSteps(p: Protocol): string[] {
  const steps = [...(FARM_BY_CATEGORY[p.category ?? ''] ?? GENERIC_FARM)];
  const chain = p.chains[0] ?? 'its main chain';
  steps.push(`Start on ${chain}: bridge a test amount first, confirm the official app domain from the protocol's own docs, then size up.`);
  steps.push('Use one dedicated wallet for farming so activity is attributable, and keep a simple log of dates and amounts.');
  steps.push('Budget: expect $20-100 total in gas and fees over a season; stop if a token is announced with a snapshot already taken.');
  return steps.slice(0, 6);
}

export function buildBoard(snapshot: Snapshot) {
  const watch = new Set(snapshot.watchlist);
  const rows = snapshot.protocols.map(p => ({
    slug: p.slug,
    name: p.name,
    rank: 0,
    implied_value_usd: impliedValue(p, snapshot.as_of),
    tvl_usd: p.tvl_usd,
    change_7d: p.change_7d,
    category: p.category,
    chains: p.chains,
    has_token: hasToken(p),
    watchlist: watch.has(p.slug),
    listed_at: p.listed_at,
    farm_steps: farmSteps(p),
  }));
  rows.sort((a, b) => b.implied_value_usd - a.implied_value_usd || a.slug.localeCompare(b.slug));
  rows.forEach((r, i) => { r.rank = i + 1; });
  return rows;
}

export function parseSnapshot(text: string): Snapshot {
  const raw = JSON.parse(text);
  return { as_of: raw.as_of, floor_usd: raw.floor_usd, protocols: raw.protocols, watchlist: raw.watchlist };
}

export function boardIssue(rows: ReturnType<typeof buildBoard>, snapshot: Snapshot): string | null {
  if (rows.length < 100 || rows.length > 4000) return `rows ${rows.length} outside 100..4000`;
  const slugs = new Set(rows.map(r => r.slug));
  for (const slug of snapshot.watchlist) if (!slugs.has(slug)) return `watchlist slug missing: ${slug}`;
  for (let i = 1; i < rows.length; i++) {
    if (rows[i].implied_value_usd > rows[i - 1].implied_value_usd) return 'values rise with rank';
    if (rows[i].rank !== i + 1) return 'ranks not 1..N';
  }
  for (const r of rows) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `farm steps count ${r.slug}`;
    for (const s of r.farm_steps) if (s.trim().length < 20 || s.trim().length > 600) return `farm step length ${r.slug}`;
  }
  return null;
}
