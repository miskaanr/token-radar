// The token radar's model (radar-2): one sealed snapshot in, one ranked pre-token board out.
//
// Coverage & ranking:
//   - Every slug in snapshot.watchlist is included as the floor (never a ceiling).
//   - Up to EARLY_ROWS (260) additional rankable pre-token protocols below snapshot.floor_usd are
//     added by TVL descending (excluding CEX and versioned pools like "V2" / "2.0").
//   - Live-token protocols (mcap_usd, gecko_id, or symbol present) are kept apart in `live` (top
//     LIVE_ROWS = 24 by market cap) and never mixed into the ranked pre-token board.
//   - No protocol name is ever special-cased; every row is scored by the same formula from snapshot
//     figures alone.
//   - Concentration cap: after ranking, no row's implied value may exceed
//     concentration_cap_pct (5%) of the board's pre-cap total, so one giant
//     protocol cannot dominate the board (revision after the first test run,
//     when the top row took 11.5% of the total).
//
// radar-2 implied valuation formula:
//   dampenedTvl  = tvl_usd / (1 + TVL_LOG_DAMP * log10(1 + tvl_usd / TVL_ANCHOR_USD))
//   base         = dampenedTvl * BASE_MULTIPLE
//   growthPct    = clamp(change_7d ?? 0, GROWTH_FLOOR (-50), GROWTH_CAP (+80))
//   growthMult   = 1 + (growthPct / 100) * GROWTH_WEIGHT
//   ageForModel  = age_days ?? UNKNOWN_AGE_DAYS (365)
//   maturityMult = MATURITY_FLOOR + MATURITY_RANGE * (1 - exp(-ageForModel / MATURITY_SCALE_DAYS))
//   chainMult    = 1 + CHAIN_WEIGHT * min(1, ln(1 + max(0, chainCount - 1)) / ln(CHAIN_CAP))
//   categoryMult = categoryFactor(category)  // 1.10 proven core, 1.04 adjacent, 1.00 standard, 0.92 novel, 0.90 unknown
//   implied      = max(1, round(base * growthMult * maturityMult * chainMult * categoryMult))

/** A protocol record as carried in the sealed DefiLlama snapshot. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The sealed snapshot input document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** Category quality tiers used by the radar-2 model. */
export interface CategoryFactors {
  proven_core: number;
  proven_adjacent: number;
  standard_defi: number;
  novel_experimental: number;
  unknown: number;
}

/** All tunable constants for the radar-2 valuation model, exposed to the dashboard. */
export interface ModelConstants {
  base_multiple: number;
  tvl_anchor_usd: number;
  tvl_log_damp: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_scale_days: number;
  unknown_age_days: number;
  chain_weight: number;
  chain_cap: number;
  /** No single row may exceed this percent of the board's total implied value (concentration cap). */
  concentration_cap_pct: number;
  category_factors: CategoryFactors;
}

/** Canonical radar-2 constants. */
export const MODEL: ModelConstants = {
  base_multiple: 0.35,
  tvl_anchor_usd: 10_000_000,
  tvl_log_damp: 1.2,
  growth_weight: 0.45,
  growth_floor: -50,
  growth_cap: 80,
  maturity_floor: 0.65,
  maturity_range: 0.35,
  maturity_scale_days: 400,
  unknown_age_days: 365,
  chain_weight: 0.12,
  chain_cap: 10,
  concentration_cap_pct: 5,
  category_factors: {
    proven_core: 1.1,
    proven_adjacent: 1.04,
    standard_defi: 1.0,
    novel_experimental: 0.92,
    unknown: 0.9,
  },
};

/** Model version label displayed in the dashboard and outputs. */
export const MODEL_VERSION = 'radar-2';

/** Maximum early pre-token protocols below the watchlist floor included on the board. */
export const EARLY_ROWS = 260;

/** Maximum live-token protocols included in the separated Live view, ranked by market cap. */
export const LIVE_ROWS = 24;

/** Structured farm step before serializing into board.json strings. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** Model component breakdown attached to each scored board row. */
export interface ModelBreakdown {
  base_multiple: number;
  dampened_tvl_usd: number;
  base_value_usd: number;
  growth_pct: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  chain_multiplier: number;
  category_multiplier: number;
  category_tier: keyof CategoryFactors;
  age_days: number | null;
}

/** One ranked row written to /output/board.json. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  on_watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  model: ModelBreakdown;
  farm_steps: string[];
}

/** Compact row serialized into /output/data.js for the static dashboard. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  on_watchlist: boolean;
  implied_value_usd: number;
  dampened_tvl_usd: number;
  base_value_usd: number;
  growth_pct: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  chain_multiplier: number;
  category_multiplier: number;
  category_tier: keyof CategoryFactors;
  farm_steps: string[];
}

/** Live-token protocol entry separated from the pre-token board. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  symbol: string | null;
}

/** Full dataset exported to /output/data.js for the dashboard. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Error raised when snapshot.json fails structural validation. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

const PROVEN_CORE_CATEGORIES = new Set(['Lending', 'Dexs', 'Derivatives', 'CDP']);
const PROVEN_ADJACENT_CATEGORIES = new Set([
  'Uncollateralized Lending',
  'Collateral Markets',
  'CDP Manager',
  'Interest Rate Derivatives',
  'Prediction Market',
  'RWA',
  'Payments',
]);
const STANDARD_DEFI_CATEGORIES = new Set([
  'Yield',
  'Yield Aggregator',
  'Liquidity Manager',
  'Bridge',
  'Canonical Bridge',
  'Cross Chain Bridge',
  'Liquid Staking',
  'Chain',
  'Insurance',
  'Staking Pool',
]);
const NOVEL_CATEGORIES = new Set([
  'Risk Curators',
  'Onchain Capital Allocator',
  'Basis Trading',
  'Restaking',
  'Liquid Restaking',
  'Restaked BTC',
  'Anchor BTC',
  'Decentralized BTC',
  'Farm',
  'Leveraged Farming',
  'Dual-Token Stablecoin',
  'Stablecoin Wrapper',
  'CeDeFi',
  'OTC Marketplace',
  'Governance Incentives',
  'Crypto Card Issuer',
  'Indexes',
]);

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const cmpSlug = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Whole day count from `listedAt` to `asOf`, clamped at zero; null when absent or invalid. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Classify a DefiLlama category string into its radar-2 quality tier and multiplier. */
export function categoryRiskFactor(
  category: string | null,
  factors: CategoryFactors = MODEL.category_factors,
): { tier: keyof CategoryFactors; multiplier: number } {
  if (category === null || category.trim() === '') {
    return { tier: 'unknown', multiplier: factors.unknown };
  }
  if (PROVEN_CORE_CATEGORIES.has(category)) return { tier: 'proven_core', multiplier: factors.proven_core };
  if (PROVEN_ADJACENT_CATEGORIES.has(category)) return { tier: 'proven_adjacent', multiplier: factors.proven_adjacent };
  if (STANDARD_DEFI_CATEGORIES.has(category)) return { tier: 'standard_defi', multiplier: factors.standard_defi };
  if (NOVEL_CATEGORIES.has(category)) return { tier: 'novel_experimental', multiplier: factors.novel_experimental };
  return { tier: 'unknown', multiplier: factors.unknown };
}

/** Score a single protocol under the radar-2 valuation model. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants = MODEL,
): {
  implied: number;
  dampenedTvl: number;
  baseValue: number;
  growthPct: number;
  growthMult: number;
  maturityMult: number;
  chainMult: number;
  categoryMult: number;
  categoryTier: keyof CategoryFactors;
  age: number | null;
} {
  const tvl = Math.max(0, finite(protocol.tvl_usd, 0));
  const dampenedTvl = tvl / (1 + model.tvl_log_damp * Math.log10(1 + tvl / model.tvl_anchor_usd));
  const baseValue = dampenedTvl * model.base_multiple;

  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;

  const age = ageDays(asOf, protocol.listed_at);
  const ageForModel = Math.max(0, age ?? model.unknown_age_days);
  const maturityMult = model.maturity_floor + model.maturity_range * (1 - Math.exp(-ageForModel / model.maturity_scale_days));

  const extraChains = Math.max(0, protocol.chains.length - 1);
  const chainRatio = model.chain_cap > 1 ? Math.min(1, Math.log1p(extraChains) / Math.log1p(model.chain_cap - 1)) : 0;
  const chainMult = 1 + model.chain_weight * chainRatio;

  const { tier: categoryTier, multiplier: categoryMult } = categoryRiskFactor(protocol.category, model.category_factors);

  const implied = Math.max(1, Math.round(baseValue * growthMult * maturityMult * chainMult * categoryMult));
  return {
    implied,
    dampenedTvl,
    baseValue,
    growthPct,
    growthMult,
    maturityMult,
    chainMult,
    categoryMult,
    categoryTier,
    age,
  };
}

/** True when a protocol's snapshot entry records no token (no mcap, no gecko_id, no symbol). */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** True when a protocol is eligible for the pre-token radar board (excludes CEX and versioned pools). */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** Build the ranked pre-token board: all watchlist rows plus up to EARLY_ROWS below-floor pre-token rows. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const watchlistSet = new Set(snapshot.watchlist);
  const chosen = new Map<string, SnapshotProtocol>();

  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }

  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || cmpSlug(a.slug, b.slug))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => ({
    p,
    val: impliedValue(p, snapshot.as_of, model),
  }));

  scored.sort((a, b) => b.val.implied - a.val.implied || cmpSlug(a.p.slug, b.p.slug));

  // Concentration cap (revision after the first test run): the raw formula let the
  // top protocol take 11.5% of the board's total implied value, so no single row
  // may exceed concentration_cap_pct of the pre-cap total. Capping after sorting
  // preserves the non-increasing rank order (capped rows tie at the cap).
  const total = scored.reduce((sum, { val }) => sum + val.implied, 0);
  const cap = Math.floor((total * model.concentration_cap_pct) / 100);
  for (const { val } of scored) {
    if (val.implied > cap) val.implied = cap;
  }

  return scored.map(({ p, val }, i) => ({
    rank: i + 1,
    slug: p.slug,
    name: p.name,
    category: p.category,
    chains: p.chains,
    tvl_usd: p.tvl_usd,
    change_7d: p.change_7d,
    mcap_usd: p.mcap_usd,
    listed_at: p.listed_at,
    gecko_id: p.gecko_id,
    symbol: p.symbol,
    token_status: 'pre-token',
    on_watchlist: watchlistSet.has(p.slug),
    age_days: val.age,
    implied_value_usd: val.implied,
    model: {
      base_multiple: model.base_multiple,
      dampened_tvl_usd: Math.round(val.dampenedTvl),
      base_value_usd: Math.round(val.baseValue),
      growth_pct: round4(val.growthPct),
      growth_multiplier: round4(val.growthMult),
      maturity_multiplier: round4(val.maturityMult),
      chain_multiplier: round4(val.chainMult),
      category_multiplier: round4(val.categoryMult),
      category_tier: val.categoryTier,
      age_days: val.age,
    },
    farm_steps: farmSteps(p, val.age).map(stepText),
  }));
}

/** Serialize one FarmStep into a 20..600 character gate-compliant instruction string. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`.trim();
  if (s.length > 600) s = `${s.slice(0, 596).trimEnd()}...`;
  if (s.length < 20) s = `${s} Keep a record on the protocol's own page.`;
  return s;
}

function primaryChain(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

function secondaryChain(p: SnapshotProtocol): string | null {
  return p.chains.length > 1 ? p.chains[1]! : null;
}

function capitalForTvl(tvlUsd: number): number {
  if (tvlUsd >= 5_000_000_000) return 250;
  if (tvlUsd >= 1_000_000_000) return 150;
  if (tvlUsd >= 100_000_000) return 100;
  if (tvlUsd >= 20_000_000) return 75;
  return 50;
}

function gasEstimateForChain(chain: string): number {
  const lower = chain.toLowerCase();
  if (lower === 'ethereum') return 8;
  if (lower === 'bitcoin' || lower === 'rootstock') return 6;
  return 2;
}

function holdDaysForAge(age: number | null): number {
  if (age === null) return 35;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

function qualifyingActionFor(p: SnapshotProtocol, capital: number, chain: string, secondChain: string | null): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  const multiNote = secondChain !== null ? ` (or split across ${chain} and ${secondChain})` : '';

  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return `Supply $${capital} of USDC as collateral on ${name} (${chain})${multiNote} and borrow a conservative 25% against it.`;
  }
  if (c.includes('dex') || c.includes('liquidity manager')) {
    return `Provide $${capital} of balanced two-sided liquidity in ${name}'s main pool on ${chain}${multiNote}.`;
  }
  if (c.includes('perpetual') || c.includes('derivative')) {
    return `Deposit $${capital} of USDC margin on ${name} (${chain}) and open a low-leverage hedged position.`;
  }
  if (c.includes('prediction')) {
    return `Fund $${capital} on ${name} (${chain}) and place positions across two active liquid markets.`;
  }
  if (c.includes('bridge')) {
    const dest = secondChain ?? 'a supported destination chain';
    return `Bridge $${capital} of USDC from ${chain} to ${dest} through ${name} and interact on the receiving side.`;
  }
  if (c.includes('staking') || c.includes('restak') || c.includes('btc')) {
    return `Stake or deposit $${capital} of the base asset into ${name} on ${chain}${multiNote} and hold the receipt token.`;
  }
  if (c.includes('curator') || c.includes('allocator')) {
    return `Deposit $${capital} into an audited ${name} vault on ${chain}${multiNote} and retain the vault share tokens.`;
  }
  if (c.includes('basis') || c.includes('yield') || c.includes('farm')) {
    return `Allocate $${capital} of stablecoins or base yield assets into ${name} on ${chain}${multiNote} and leave rewards compounding.`;
  }
  if (c.includes('rwa') || c.includes('stable') || c.includes('payment')) {
    return `Mint or deposit $${capital} into ${name}'s core stable or yield instrument on ${chain}${multiNote}.`;
  }
  if (c.includes('insurance')) {
    return `Underwrite or buy $${capital} of protocol cover on ${name} (${chain}) for an active coverage pool.`;
  }
  return `Deposit $${capital} of USDC into ${name}'s core pool on ${chain}${multiNote} and keep the position active.`;
}

function weeklyActionFor(p: SnapshotProtocol, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return `Once per week, repay or adjust your borrow health factor on ${p.name} (${chain}) and compound any accrued interest.`;
  }
  if (c.includes('dex') || c.includes('liquidity manager')) {
    return `Once per week, route one organic spot swap and collect or rebalance LP fees on ${p.name} (${chain}).`;
  }
  if (c.includes('derivative') || c.includes('prediction')) {
    return `Once per week, execute one measured trade or position adjustment on ${p.name} (${chain}) to build multi-week volume.`;
  }
  if (c.includes('bridge')) {
    return `Once per week, run one modest cross-chain transfer through ${p.name} so activity spans distinct calendar weeks.`;
  }
  return `Once per week, perform one qualifying interaction (compound, top up, or vote) on ${p.name} (${chain}).`;
}

function unwindActionFor(p: SnapshotProtocol, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return `Repay the full borrow balance on ${p.name} (${chain}), withdraw collateral, revoke token approvals, and move funds to cold storage.`;
  }
  if (c.includes('derivative') || c.includes('prediction')) {
    return `Close open positions on ${p.name} (${chain}), settle PnL, withdraw USDC margin, and revoke contract approvals.`;
  }
  return `Exit the ${p.name} position on ${chain}, claim accrued base yield, revoke unnecessary approvals, and sweep capital back to cold storage.`;
}

/**
 * Derive a concrete 7-step farm plan from the protocol's category, chains, TVL, and age.
 * Never reads a hardcoded list of protocol names and never asserts a protocol "has no token".
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = primaryChain(p);
  const secondChain = secondaryChain(p);
  const capital = capitalForTvl(p.tvl_usd);
  const gas = gasEstimateForChain(chain);
  const holdDays = holdDaysForAge(age);
  const chainNote = p.chains.length > 1 ? `${p.chains.length} supported chains (starting on ${chain})` : chain;

  return [
    {
      text: `Create and fund a fresh isolated wallet for ${p.name} on ${chainNote}, keeping its recovery phrase offline.`,
      cost: `~$${gas} gas for initial funding transfer`,
      time: '5 minutes',
    },
    {
      text: qualifyingActionFor(p, capital, chain, secondChain),
      cost: `$${capital} active capital plus ~$${gas * 2} in setup gas`,
      time: '15 minutes',
    },
    {
      text: weeklyActionFor(p, chain),
      cost: `~$${Math.max(1, Math.round(gas / 2))} per week in network gas`,
      time: '10 minutes per week',
    },
    {
      text: `Hold the position across ${holdDays} days while ${p.name} records no token so activity spans multiple snapshots.`,
      cost: `$${capital} locked principal (opportunity cost only)`,
      time: `${holdDays} days`,
    },
    {
      text: `Check ${p.name}'s official points or rewards dashboard before exiting; claim only from the protocol's own published link and never pay to claim.`,
      cost: '$0 to verify (refuse any upfront claim fee)',
      time: '10 minutes',
    },
    {
      text: `Log the wallet address, ${chain} transaction hashes, entry dates, and capital deployed for ${p.name} in a local spreadsheet.`,
      cost: '$0 (local record only)',
      time: '5 minutes',
    },
    {
      text: unwindActionFor(p, chain),
      cost: `~$${gas} gas to unwind and revoke approvals`,
      time: '10 minutes',
    },
  ];
}

/** Select the top LIVE_ROWS live-token protocols by market cap, strictly separated from the ranked board. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd || cmpSlug(a.slug, b.slug))
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      symbol: p.symbol,
    }));
}

/** Compact a scored BoardRow into the dashboard's RadarRow shape. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    on_watchlist: row.on_watchlist,
    implied_value_usd: row.implied_value_usd,
    dampened_tvl_usd: row.model.dampened_tvl_usd,
    base_value_usd: row.model.base_value_usd,
    growth_pct: row.model.growth_pct,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    chain_multiplier: row.model.chain_multiplier,
    category_multiplier: row.model.category_multiplier,
    category_tier: row.model.category_tier,
    farm_steps: row.farm_steps,
  };
}

/** Build both the gate board.json rows and the static dashboard data payload. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const watchlistSet = new Set(snapshot.watchlist);
  const early = board.filter((r) => !watchlistSet.has(r.slug)).length;

  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** Parse and validate snapshot.json, throwing SnapshotError on malformed inputs. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new SnapshotError('snapshot.json is not a JSON object');
  }
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) {
    throw new SnapshotError('snapshot.json has no as_of date');
  }
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) {
    throw new SnapshotError('snapshot.json has no floor_usd');
  }
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) {
    throw new SnapshotError('snapshot.json has no watchlist of slugs');
  }

  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    }
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });

  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Verify all gate invariants for board.json, returning a descriptive error string or null when valid. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) {
    return `board has ${board.length} rows, expected between 100 and 4000`;
  }
  const snapshotSlugs = new Set(snapshot.protocols.map((p) => p.slug));
  const seenSlugs = new Set<string>();
  for (const r of board) {
    if (!snapshotSlugs.has(r.slug)) return `${r.slug} is not in snapshot protocols`;
    if (seenSlugs.has(r.slug)) return `duplicate slug ${r.slug}`;
    seenSlugs.add(r.slug);
  }
  const missing = snapshot.watchlist.filter((s) => !seenSlugs.has(s));
  if (missing.length > 0) {
    return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  }

  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) {
    if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  }
  for (let i = 1; i < board.length; i++) {
    if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) {
      return `row ${i + 1} outranks row ${i} on implied value`;
    }
  }
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }

  for (const r of board) {
    if (r.name.trim().length === 0) return `${r.slug} has an empty name`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 100_000_000_000_000) {
      return `${r.slug} has invalid implied value ${r.implied_value_usd}`;
    }
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const step of steps) {
      const len = step.trim().length;
      if (len < 20 || len > 600) return `${r.slug} has a farm step of ${len} characters`;
    }
  }
  return null;
}

/** Format the dashboard dataset as a deterministic no-network global script assignment. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
