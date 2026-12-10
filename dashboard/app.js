(function () {
  'use strict';

  var radar = window.RADAR;
  if (!radar || !Array.isArray(radar.rows)) {
    var mainEl = document.getElementById('main-content');
    if (mainEl) {
      mainEl.innerHTML = '<div class="model-card"><h2>Snapshot data not loaded</h2><p>Expected window.RADAR from ../data.js. Run main.ts first to populate out/data.js and out/dashboard/.</p></div>';
    }
    return;
  }

  var state = {
    view: 'board',
    sortKey: 'rank',
    sortDir: 'asc',
    search: '',
    category: '',
    chain: '',
    cohort: 'all',
    selectedSlug: null,
    filteredRows: radar.rows.slice(),
  };

  var TIER_LABELS = {
    proven_core: 'Proven Core',
    proven_adjacent: 'Proven Adjacent',
    standard_defi: 'Standard DeFi',
    novel_experimental: 'Novel / Experimental',
    unknown: 'Unclassified',
  };

  var STEP_TITLES = [
    'Wallet Setup',
    'Qualifying Action',
    'Weekly Cadence',
    'Hold Window',
    'Points & Claim Check',
    'Activity Log',
    'Exit & Unwind',
  ];

  function esc(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtUsd(n) {
    if (n == null || !isFinite(n)) return '--';
    var abs = Math.abs(n);
    var sign = n < 0 ? '-' : '';
    if (abs >= 1e9) return sign + '$' + (abs / 1e9).toFixed(2) + 'B';
    if (abs >= 1e6) return sign + '$' + (abs / 1e6).toFixed(2) + 'M';
    if (abs >= 1e3) return sign + '$' + (abs / 1e3).toFixed(1) + 'K';
    return sign + '$' + Math.round(abs).toLocaleString('en-US');
  }

  function fmtExactUsd(n) {
    if (n == null || !isFinite(n)) return '--';
    return '$' + Math.round(n).toLocaleString('en-US');
  }

  function fmtPct(n) {
    if (n == null || !isFinite(n)) return { text: 'n/a', cls: 'delta-flat' };
    var prefix = n > 0 ? '+' : '';
    var cls = n > 0 ? 'delta-pos' : n < 0 ? 'delta-neg' : 'delta-flat';
    return { text: prefix + n.toFixed(2) + '%', cls: cls };
  }

  function fmtMult(n) {
    if (n == null || !isFinite(n)) return '--';
    return Number(n).toFixed(4) + 'x';
  }

  // Re-implementation of farmSteps logic from lib/model.ts using each row's fields.
  function primaryChain(row) {
    return row.chains && row.chains.length > 0 ? row.chains[0] : 'its main chain';
  }

  function secondaryChain(row) {
    return row.chains && row.chains.length > 1 ? row.chains[1] : null;
  }

  function capitalForTvl(tvlUsd) {
    if (tvlUsd >= 5000000000) return 250;
    if (tvlUsd >= 1000000000) return 150;
    if (tvlUsd >= 100000000) return 100;
    if (tvlUsd >= 20000000) return 75;
    return 50;
  }

  function gasEstimateForChain(chain) {
    var lower = chain.toLowerCase();
    if (lower === 'ethereum') return 8;
    if (lower === 'bitcoin' || lower === 'rootstock') return 6;
    return 2;
  }

  function holdDaysForAge(age) {
    if (age == null) return 35;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }

  function qualifyingActionFor(row, capital, chain, secondChain) {
    var c = (row.category || '').toLowerCase();
    var name = row.name;
    var multiNote = secondChain !== null ? ' (or split across ' + chain + ' and ' + secondChain + ')' : '';

    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) {
      return 'Supply $' + capital + ' of USDC as collateral on ' + name + ' (' + chain + ')' + multiNote + ' and borrow a conservative 25% against it.';
    }
    if (c.indexOf('dex') >= 0 || c.indexOf('liquidity manager') >= 0) {
      return 'Provide $' + capital + " of balanced two-sided liquidity in " + name + "'s main pool on " + chain + multiNote + '.';
    }
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) {
      return 'Deposit $' + capital + ' of USDC margin on ' + name + ' (' + chain + ') and open a low-leverage hedged position.';
    }
    if (c.indexOf('prediction') >= 0) {
      return 'Fund $' + capital + ' on ' + name + ' (' + chain + ') and place positions across two active liquid markets.';
    }
    if (c.indexOf('bridge') >= 0) {
      var dest = secondChain !== null ? secondChain : 'a supported destination chain';
      return 'Bridge $' + capital + ' of USDC from ' + chain + ' to ' + dest + ' through ' + name + ' and interact on the receiving side.';
    }
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0 || c.indexOf('btc') >= 0) {
      return 'Stake or deposit $' + capital + ' of the base asset into ' + name + ' on ' + chain + multiNote + ' and hold the receipt token.';
    }
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) {
      return 'Deposit $' + capital + ' into an audited ' + name + ' vault on ' + chain + multiNote + ' and retain the vault share tokens.';
    }
    if (c.indexOf('basis') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('farm') >= 0) {
      return 'Allocate $' + capital + ' of stablecoins or base yield assets into ' + name + ' on ' + chain + multiNote + ' and leave rewards compounding.';
    }
    if (c.indexOf('rwa') >= 0 || c.indexOf('stable') >= 0 || c.indexOf('payment') >= 0) {
      return 'Mint or deposit $' + capital + " into " + name + "'s core stable or yield instrument on " + chain + multiNote + '.';
    }
    if (c.indexOf('insurance') >= 0) {
      return 'Underwrite or buy $' + capital + ' of protocol cover on ' + name + ' (' + chain + ') for an active coverage pool.';
    }
    return 'Deposit $' + capital + " of USDC into " + name + "'s core pool on " + chain + multiNote + ' and keep the position active.';
  }

  function weeklyActionFor(row, chain) {
    var c = (row.category || '').toLowerCase();
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) {
      return 'Once per week, repay or adjust your borrow health factor on ' + row.name + ' (' + chain + ') and compound any accrued interest.';
    }
    if (c.indexOf('dex') >= 0 || c.indexOf('liquidity manager') >= 0) {
      return 'Once per week, route one organic spot swap and collect or rebalance LP fees on ' + row.name + ' (' + chain + ').';
    }
    if (c.indexOf('derivative') >= 0 || c.indexOf('prediction') >= 0) {
      return 'Once per week, execute one measured trade or position adjustment on ' + row.name + ' (' + chain + ') to build multi-week volume.';
    }
    if (c.indexOf('bridge') >= 0) {
      return 'Once per week, run one modest cross-chain transfer through ' + row.name + ' so activity spans distinct calendar weeks.';
    }
    return 'Once per week, perform one qualifying interaction (compound, top up, or vote) on ' + row.name + ' (' + chain + ').';
  }

  function unwindActionFor(row, chain) {
    var c = (row.category || '').toLowerCase();
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) {
      return 'Repay the full borrow balance on ' + row.name + ' (' + chain + '), withdraw collateral, revoke token approvals, and move funds to cold storage.';
    }
    if (c.indexOf('derivative') >= 0 || c.indexOf('prediction') >= 0) {
      return 'Close open positions on ' + row.name + ' (' + chain + '), settle PnL, withdraw USDC margin, and revoke contract approvals.';
    }
    return 'Exit the ' + row.name + ' position on ' + chain + ', claim accrued base yield, revoke unnecessary approvals, and sweep capital back to cold storage.';
  }

  function generateFarmSteps(row) {
    var chain = primaryChain(row);
    var secondChain = secondaryChain(row);
    var capital = capitalForTvl(row.tvl_usd);
    var gas = gasEstimateForChain(chain);
    var holdDays = holdDaysForAge(row.age_days);
    var chainCount = row.chains ? row.chains.length : 0;
    var chainNote = chainCount > 1 ? chainCount + ' supported chains (starting on ' + chain + ')' : chain;

    return [
      {
        text: 'Create and fund a fresh isolated wallet for ' + row.name + ' on ' + chainNote + ', keeping its recovery phrase offline.',
        cost: '~$' + gas + ' gas for initial funding transfer',
        time: '5 minutes',
      },
      {
        text: qualifyingActionFor(row, capital, chain, secondChain),
        cost: '$' + capital + ' active capital plus ~$' + (gas * 2) + ' in setup gas',
        time: '15 minutes',
      },
      {
        text: weeklyActionFor(row, chain),
        cost: '~$' + Math.max(1, Math.round(gas / 2)) + ' per week in network gas',
        time: '10 minutes per week',
      },
      {
        text: 'Hold the position across ' + holdDays + ' days while ' + row.name + ' records no token so activity spans multiple snapshots.',
        cost: '$' + capital + ' locked principal (opportunity cost only)',
        time: holdDays + ' days',
      },
      {
        text: 'Check ' + row.name + "'s official points or rewards dashboard before exiting; claim only from the protocol's own published link and never pay to claim.",
        cost: '$0 to verify (refuse any upfront claim fee)',
        time: '10 minutes',
      },
      {
        text: 'Log the wallet address, ' + chain + ' transaction hashes, entry dates, and capital deployed for ' + row.name + ' in a local spreadsheet.',
        cost: '$0 (local record only)',
        time: '5 minutes',
      },
      {
        text: unwindActionFor(row, chain),
        cost: '~$' + gas + ' gas to unwind and revoke approvals',
        time: '10 minutes',
      },
    ];
  }

  function populateHeaderAndKpis() {
    document.getElementById('model-version-pill').textContent = radar.model_version || 'radar-2';
    document.getElementById('snapshot-meta').textContent =
      'Snapshot as of ' + radar.as_of + ' · Watchlist floor ' + fmtUsd(radar.floor_usd) + ' · Pre-token discovery board';

    document.getElementById('tab-board-count').textContent = String(radar.board_size);
    document.getElementById('tab-live-count').textContent = String(radar.live_size);

    var watchOnBoard = radar.rows.filter(function (r) { return r.on_watchlist; }).length;
    var totalTvl = radar.rows.reduce(function (acc, r) { return acc + (r.tvl_usd || 0); }, 0);
    var topRow = radar.rows[0];

    document.getElementById('kpi-board-size').textContent = String(radar.board_size);
    document.getElementById('kpi-board-note').textContent =
      watchOnBoard + ' watchlist + ' + radar.early_size + ' early protocols';
    document.getElementById('kpi-watchlist').textContent = watchOnBoard + ' / ' + radar.watchlist_size;
    document.getElementById('kpi-watchlist-note').textContent =
      '100% of snapshot watchlist (>= ' + fmtUsd(radar.floor_usd) + ')';
    document.getElementById('kpi-top-implied').textContent = topRow ? fmtUsd(topRow.implied_value_usd) : '--';
    document.getElementById('kpi-top-name').textContent = topRow ? 'Rank #1: ' + topRow.name : 'Rank #1 estimate';
    document.getElementById('kpi-total-tvl').textContent = fmtUsd(totalTvl);
    document.getElementById('kpi-early-note').textContent =
      radar.live_size + ' live-token protocols kept separate';
    renderSpotlight();
  }

  // Top-5 spotlight (revision after the first test run): ranks 1-5 with implied
  // value and share of the board total, so the concentration cap is visible.
  function renderSpotlight() {
    var list = document.getElementById('spotlight-list');
    if (!list) return;
    var total = radar.rows.reduce(function (acc, r) { return acc + (r.implied_value_usd || 0); }, 0);
    var top = radar.rows.slice(0, 5);
    list.innerHTML = '';
    top.forEach(function (r) {
      var share = total > 0 ? (100 * (r.implied_value_usd || 0) / total) : 0;
      var li = document.createElement('li');
      li.className = 'spotlight-item';
      var rank = document.createElement('span');
      rank.className = 'spotlight-rank';
      rank.textContent = '#' + r.rank;
      var name = document.createElement('span');
      name.className = 'spotlight-name';
      name.textContent = r.name + (r.on_watchlist ? ' · Watchlist' : '');
      var value = document.createElement('span');
      value.className = 'spotlight-value';
      value.textContent = fmtUsd(r.implied_value_usd) + ' (' + share.toFixed(1) + '%)';
      li.appendChild(rank);
      li.appendChild(name);
      li.appendChild(value);
      li.addEventListener('click', function () { openDetail(r.slug); });
      list.appendChild(li);
    });
  }

  function populateFilters() {
    var catSet = Object.create(null);
    var chainSet = Object.create(null);
    var hasUncat = false;

    radar.rows.forEach(function (r) {
      if (r.category) catSet[r.category] = true;
      else hasUncat = true;
      (r.chains || []).forEach(function (ch) { chainSet[ch] = true; });
    });

    var catSel = document.getElementById('filter-category');
    Object.keys(catSet).sort().forEach(function (cat) {
      var opt = document.createElement('option');
      opt.value = cat;
      opt.textContent = cat;
      catSel.appendChild(opt);
    });
    if (hasUncat) {
      var uncatOpt = document.createElement('option');
      uncatOpt.value = '__none__';
      uncatOpt.textContent = 'Uncategorized';
      catSel.appendChild(uncatOpt);
    }

    var chainSel = document.getElementById('filter-chain');
    Object.keys(chainSet).sort().forEach(function (ch) {
      var opt = document.createElement('option');
      opt.value = ch;
      opt.textContent = ch;
      chainSel.appendChild(opt);
    });
  }

  function compareRows(a, b, key, dir) {
    var mult = dir === 'asc' ? 1 : -1;
    var va, vb;

    if (key === 'name') {
      va = a.name.toLowerCase();
      vb = b.name.toLowerCase();
      return va < vb ? -mult : va > vb ? mult : a.rank - b.rank;
    }
    if (key === 'category') {
      va = (a.category || 'zzz').toLowerCase();
      vb = (b.category || 'zzz').toLowerCase();
      return va < vb ? -mult : va > vb ? mult : a.rank - b.rank;
    }
    if (key === 'chains') {
      var diff = (a.chains.length - b.chains.length) * mult;
      if (diff !== 0) return diff;
      va = primaryChain(a).toLowerCase();
      vb = primaryChain(b).toLowerCase();
      return va < vb ? -mult : va > vb ? mult : a.rank - b.rank;
    }
    if (key === 'change_7d') {
      var an = a.change_7d == null;
      var bn = b.change_7d == null;
      if (an && bn) return a.rank - b.rank;
      if (an) return 1;
      if (bn) return -1;
      return (a.change_7d - b.change_7d) * mult || (a.rank - b.rank);
    }
    va = a[key];
    vb = b[key];
    return (va - vb) * mult || (a.rank - b.rank);
  }

  function applyFilterAndSort() {
    var q = state.search.trim().toLowerCase();
    var rows = radar.rows.filter(function (r) {
      if (state.cohort === 'watchlist' && !r.on_watchlist) return false;
      if (state.cohort === 'early' && r.on_watchlist) return false;
      if (state.category === '__none__' && r.category !== null) return false;
      if (state.category && state.category !== '__none__' && r.category !== state.category) return false;
      if (state.chain && (r.chains || []).indexOf(state.chain) === -1) return false;
      if (q) {
        var hay = (r.name + ' ' + r.slug + ' ' + (r.category || '') + ' ' + (r.chains || []).join(' ')).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    rows.sort(function (a, b) {
      return compareRows(a, b, state.sortKey, state.sortDir);
    });

    state.filteredRows = rows;
    renderBoardTable();
  }

  function renderBoardTable() {
    var tbody = document.getElementById('board-tbody');
    var emptyEl = document.getElementById('board-empty');
    var countEl = document.getElementById('board-count');
    var rows = state.filteredRows;

    var watchCount = rows.filter(function (r) { return r.on_watchlist; }).length;
    var earlyCount = rows.length - watchCount;
    countEl.textContent =
      'Showing ' + rows.length + ' of ' + radar.rows.length + ' pre-token protocols (' +
      watchCount + ' watchlist, ' + earlyCount + ' early)';

    document.querySelectorAll('#board-table .sort-btn').forEach(function (btn) {
      var k = btn.getAttribute('data-sort');
      var ind = btn.querySelector('.sort-ind');
      var active = k === state.sortKey;
      btn.classList.toggle('is-sorted', active);
      btn.parentElement.setAttribute('aria-sort', active ? (state.sortDir === 'asc' ? 'ascending' : 'descending') : 'none');
      ind.textContent = active ? (state.sortDir === 'asc' ? '\u25B2' : '\u25BC') : '';
    });

    if (rows.length === 0) {
      tbody.innerHTML = '';
      emptyEl.hidden = false;
      return;
    }
    emptyEl.hidden = true;

    var html = rows.map(function (r) {
      var pct = fmtPct(r.change_7d);
      var tierLabel = TIER_LABELS[r.category_tier] || 'Standard';
      var badge = r.on_watchlist
        ? '<span class="pill pill-watch">Watchlist</span>'
        : '<span class="pill pill-early">Early</span>';
      var ageLabel = r.age_days == null ? 'age n/a' : r.age_days + 'd tracked';
      var firstChain = r.chains && r.chains.length > 0 ? r.chains[0] : 'Multi';
      var extraChains = r.chains && r.chains.length > 1 ? '<span class="chain-more">+' + (r.chains.length - 1) + '</span>' : '';
      var ratio = r.tvl_usd > 0 ? (r.implied_value_usd / r.tvl_usd).toFixed(2) + 'x TVL' : '';

      return (
        '<tr class="board-row" tabindex="0" data-slug="' + esc(r.slug) + '">' +
          '<td class="col-rank"><span class="rank-num">#' + r.rank + '</span></td>' +
          '<td class="col-name">' +
            '<div class="proto-cell">' +
              '<div class="proto-top"><span class="proto-name">' + esc(r.name) + '</span>' + badge + '</div>' +
              '<div class="proto-sub">' + esc(r.slug) + ' &middot; ' + esc(ageLabel) + '</div>' +
            '</div>' +
          '</td>' +
          '<td class="col-cat">' +
            '<div class="cat-cell">' +
              '<span class="cat-name">' + esc(r.category || 'Uncategorized') + '</span>' +
              '<span class="cat-tier">' + esc(tierLabel) + ' (' + r.category_multiplier.toFixed(2) + 'x)</span>' +
            '</div>' +
          '</td>' +
          '<td class="col-chains" title="' + esc((r.chains || []).join(', ')) + '">' +
            '<div class="chain-wrap"><span class="chain-tag">' + esc(firstChain) + '</span>' + extraChains + '</div>' +
          '</td>' +
          '<td class="col-num num-mono">' + fmtUsd(r.tvl_usd) + '</td>' +
          '<td class="col-num num-mono"><span class="' + pct.cls + '">' + pct.text + '</span></td>' +
          '<td class="col-num">' +
            '<div class="implied-main">' + fmtUsd(r.implied_value_usd) + '</div>' +
            '<div class="implied-sub">' + esc(ratio) + '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join('');

    tbody.innerHTML = html;
  }

  function renderLiveTable() {
    var live = radar.live || [];
    var totalMcap = live.reduce(function (a, r) { return a + (r.mcap_usd || 0); }, 0);
    var totalTvl = live.reduce(function (a, r) { return a + (r.tvl_usd || 0); }, 0);

    document.getElementById('live-summary').innerHTML =
      '<div><span>Tracked Live</span><strong>' + live.length + '</strong></div>' +
      '<div><span>Combined MCap</span><strong>' + fmtUsd(totalMcap) + '</strong></div>' +
      '<div><span>Combined TVL</span><strong>' + fmtUsd(totalTvl) + '</strong></div>';

    var tbody = document.getElementById('live-tbody');
    tbody.innerHTML = live.map(function (r, idx) {
      var pct = fmtPct(r.change_7d);
      var firstChain = r.chains && r.chains.length > 0 ? r.chains[0] : 'Multi';
      var extra = r.chains && r.chains.length > 1 ? '<span class="chain-more">+' + (r.chains.length - 1) + '</span>' : '';
      var ratio = r.tvl_usd > 0 && r.mcap_usd != null ? (r.mcap_usd / r.tvl_usd).toFixed(2) + 'x' : '--';
      return (
        '<tr>' +
          '<td class="col-rank"><span class="rank-num">' + (idx + 1) + '</span></td>' +
          '<td class="col-name"><div class="proto-cell"><span class="proto-name">' + esc(r.name) + '</span><span class="proto-sub">' + esc(r.slug) + '</span></div></td>' +
          '<td><span class="symbol-badge">' + esc(r.symbol || 'LIVE') + '</span></td>' +
          '<td>' + esc(r.category || 'Uncategorized') + '</td>' +
          '<td title="' + esc((r.chains || []).join(', ')) + '"><div class="chain-wrap"><span class="chain-tag">' + esc(firstChain) + '</span>' + extra + '</div></td>' +
          '<td class="col-num num-mono">' + fmtUsd(r.tvl_usd) + '</td>' +
          '<td class="col-num num-mono"><span class="' + pct.cls + '">' + pct.text + '</span></td>' +
          '<td class="col-num implied-main">' + fmtUsd(r.mcap_usd) + '</td>' +
          '<td class="col-num num-mono">' + ratio + '</td>' +
        '</tr>'
      );
    }).join('');
  }

  function renderModelExplainer() {
    var m = radar.model;
    var cf = m.category_factors;
    var container = document.getElementById('model-explainer');

    container.innerHTML =
      '<article class="model-card span-12">' +
        '<h2>' + esc(radar.model_version) + ' Valuation Formula &amp; Methodology</h2>' +
        '<p>Every pre-token protocol is scored deterministically from DefiLlama snapshot metrics alone &mdash; never from a hardcoded list of protocol names. Implied value estimates hypothetical token capitalization if current fundamentals persisted, using log-dampened TVL so multi-billion protocols do not scale linearly above mid-market peers.</p>' +
        '<div class="formula-box">' +
          'dampenedTvl  = tvl_usd / (1 + TVL_LOG_DAMP * log10(1 + tvl_usd / TVL_ANCHOR_USD))<br>' +
          'baseValue    = dampenedTvl * BASE_MULTIPLE<br>' +
          'growthPct    = clamp(change_7d ?? 0, GROWTH_FLOOR, GROWTH_CAP)<br>' +
          'growthMult   = 1 + (growthPct / 100) * GROWTH_WEIGHT<br>' +
          'ageForModel  = age_days ?? UNKNOWN_AGE_DAYS<br>' +
          'maturityMult = MATURITY_FLOOR + MATURITY_RANGE * (1 - exp(-ageForModel / MATURITY_SCALE_DAYS))<br>' +
          'chainMult    = 1 + CHAIN_WEIGHT * min(1, ln(1 + max(0, chains.length - 1)) / ln(CHAIN_CAP))<br>' +
          'categoryMult = category_factors[tier(category)]<br>' +
          'impliedValue = max(1, round(baseValue * growthMult * maturityMult * chainMult * categoryMult))' +
        '</div>' +
      '</article>' +

      '<article class="model-card span-7">' +
        '<h3>Model Constants (' + esc(radar.model_version) + ')</h3>' +
        '<table class="kv-table">' +
          '<tr><td>BASE_MULTIPLE (on dampened TVL)</td><td>' + m.base_multiple + '</td></tr>' +
          '<tr><td>TVL_ANCHOR_USD (log dampening anchor)</td><td>' + fmtExactUsd(m.tvl_anchor_usd) + '</td></tr>' +
          '<tr><td>TVL_LOG_DAMP (diminishing returns slope)</td><td>' + m.tvl_log_damp + '</td></tr>' +
          '<tr><td>GROWTH_WEIGHT (7d change sensitivity)</td><td>' + m.growth_weight + '</td></tr>' +
          '<tr><td>GROWTH_FLOOR / GROWTH_CAP (asymmetric clamp)</td><td>' + m.growth_floor + '% to +' + m.growth_cap + '%</td></tr>' +
          '<tr><td>MATURITY_FLOOR / MATURITY_RANGE</td><td>' + m.maturity_floor + ' + ' + m.maturity_range + '</td></tr>' +
          '<tr><td>MATURITY_SCALE_DAYS (exponential saturation)</td><td>' + m.maturity_scale_days + ' days</td></tr>' +
          '<tr><td>UNKNOWN_AGE_DAYS (when listed_at is null)</td><td>' + m.unknown_age_days + ' days</td></tr>' +
          '<tr><td>CHAIN_WEIGHT / CHAIN_CAP (multi-chain bonus)</td><td>+' + (m.chain_weight * 100).toFixed(0) + '% max at ' + m.chain_cap + ' chains</td></tr>' +
        '</table>' +
      '</article>' +

      '<article class="model-card span-5">' +
        '<h3>Category Quality Multipliers</h3>' +
        '<table class="kv-table">' +
          '<tr><td>Proven Core (Lending, Dexs, Derivatives, CDP)</td><td>' + cf.proven_core.toFixed(2) + 'x</td></tr>' +
          '<tr><td>Proven Adjacent (RWA, Payments, Prediction, Collateral)</td><td>' + cf.proven_adjacent.toFixed(2) + 'x</td></tr>' +
          '<tr><td>Standard DeFi (Yield, Bridge, Liquid Staking, Chain)</td><td>' + cf.standard_defi.toFixed(2) + 'x</td></tr>' +
          '<tr><td>Novel / Experimental (Curators, Restaking, Basis, Farm)</td><td>' + cf.novel_experimental.toFixed(2) + 'x</td></tr>' +
          '<tr><td>Unknown / Uncategorized</td><td>' + cf.unknown.toFixed(2) + 'x</td></tr>' +
        '</table>' +
        '<h3 style="margin-top:16px">Board Scope &amp; Honesty Rules</h3>' +
        '<ul class="method-list">' +
          '<li><strong>Watchlist is a floor, not a ceiling:</strong> all ' + radar.watchlist_size + ' watchlist slugs (&ge; ' + fmtUsd(radar.floor_usd) + ' TVL) plus ' + radar.early_size + ' early below-floor pre-token protocols.</li>' +
          '<li><strong>Records no token:</strong> DefiLlama records no <code>mcap_usd</code>, <code>gecko_id</code>, or <code>symbol</code>; CEX and versioned pools (V2, 2.0) are excluded.</li>' +
          '<li><strong>Live tokens separated:</strong> top ' + radar.live_size + ' token-bearing protocols appear strictly in the Live Tokens view.</li>' +
        '</ul>' +
      '</article>';
  }

  function openDetail(slug) {
    var row = radar.rows.find(function (r) { return r.slug === slug; });
    if (!row) return;
    state.selectedSlug = slug;

    var badgesEl = document.getElementById('detail-badges');
    var statusBadge = row.on_watchlist
      ? '<span class="pill pill-watch">Watchlist (&ge; ' + fmtUsd(radar.floor_usd) + ')</span>'
      : '<span class="pill pill-early">Early Discovery (&lt; ' + fmtUsd(radar.floor_usd) + ')</span>';
    badgesEl.innerHTML =
      '<span class="pill pill-version">Rank #' + row.rank + '</span>' +
      statusBadge +
      '<span class="pill pill-tier">' + esc(row.category || 'Uncategorized') + ' &middot; ' + esc(TIER_LABELS[row.category_tier] || 'Standard') + '</span>';

    document.getElementById('detail-title').textContent = row.name;
    var ageText = row.age_days == null
      ? 'listed_at unknown (' + radar.model.unknown_age_days + 'd model fallback)'
      : 'listed ' + row.listed_at + ' (' + row.age_days + ' days tracked)';
    document.getElementById('detail-sub').textContent = row.slug + ' · ' + ageText + ' · records no token';

    var rawGrowth = row.change_7d == null ? 'n/a (0% used)' : (row.change_7d > 0 ? '+' : '') + row.change_7d.toFixed(2) + '%';
    var clampedNote = row.change_7d != null && row.change_7d !== row.growth_pct ? 'clamped to ' + row.growth_pct.toFixed(1) + '%' : 'within [' + radar.model.growth_floor + '%, +' + radar.model.growth_cap + '%]';
    var ratio = row.tvl_usd > 0 ? (row.implied_value_usd / row.tvl_usd).toFixed(3) + 'x' : '--';
    var chainsHtml = (row.chains || []).map(function (c) { return '<span class="chain-tag">' + esc(c) + '</span>'; }).join('');
    var steps = generateFarmSteps(row);

    var stepsHtml = steps.map(function (s, idx) {
      return (
        '<li class="step-card">' +
          '<div class="step-head">' +
            '<span class="step-num">Step ' + (idx + 1) + ' &middot; ' + esc(STEP_TITLES[idx]) + '</span>' +
            '<div class="step-meta">' +
              '<span class="step-pill">Cost: ' + esc(s.cost) + '</span>' +
              '<span class="step-pill">Time: ' + esc(s.time) + '</span>' +
            '</div>' +
          '</div>' +
          '<p class="step-text">' + esc(s.text) + '</p>' +
        '</li>'
      );
    }).join('');

    document.getElementById('detail-body').innerHTML =
      '<div>' +
        '<h3 class="detail-panel-title">Model Breakdown (' + esc(radar.model_version) + ')</h3>' +
        '<div class="headline-box">' +
          '<div class="lbl">Implied Pre-Token Value</div>' +
          '<div class="val">' + fmtExactUsd(row.implied_value_usd) + '</div>' +
          '<div class="sub">Raw TVL ' + fmtExactUsd(row.tvl_usd) + ' &middot; Implied / TVL ' + ratio + '</div>' +
        '</div>' +
        '<div class="factor-grid">' +
          '<div class="factor-item">' +
            '<div class="f-lbl">Base Value (Dampened TVL &times; ' + radar.model.base_multiple + ')</div>' +
            '<div class="f-val">' + fmtUsd(row.base_value_usd) + '</div>' +
            '<div class="f-sub">Dampened TVL: ' + fmtUsd(row.dampened_tvl_usd) + '</div>' +
          '</div>' +
          '<div class="factor-item">' +
            '<div class="f-lbl">Growth Multiplier (7d)</div>' +
            '<div class="f-val">' + fmtMult(row.growth_multiplier) + '</div>' +
            '<div class="f-sub">7d: ' + esc(rawGrowth) + ' (' + esc(clampedNote) + ')</div>' +
          '</div>' +
          '<div class="factor-item">' +
            '<div class="f-lbl">Maturity Multiplier</div>' +
            '<div class="f-val">' + fmtMult(row.maturity_multiplier) + '</div>' +
            '<div class="f-sub">' + (row.age_days == null ? 'Fallback ' + radar.model.unknown_age_days + 'd' : row.age_days + ' days live') + '</div>' +
          '</div>' +
          '<div class="factor-item">' +
            '<div class="f-lbl">Chain &amp; Category Factors</div>' +
            '<div class="f-val">' + fmtMult(row.chain_multiplier) + ' &times; ' + row.category_multiplier.toFixed(2) + 'x</div>' +
            '<div class="f-sub">' + row.chains.length + ' chain(s) &middot; ' + esc(TIER_LABELS[row.category_tier] || 'Standard') + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="eq-strip">' +
          fmtUsd(row.base_value_usd) + ' base &times; ' +
          row.growth_multiplier.toFixed(4) + ' growth &times; ' +
          row.maturity_multiplier.toFixed(4) + ' maturity &times; ' +
          row.chain_multiplier.toFixed(4) + ' chain &times; ' +
          row.category_multiplier.toFixed(2) + ' cat = <strong>' + fmtExactUsd(row.implied_value_usd) + '</strong>' +
        '</div>' +
        '<h3 class="detail-panel-title">Supported Chains (' + row.chains.length + ')</h3>' +
        '<div class="chains-box">' + chainsHtml + '</div>' +
      '</div>' +
      '<div>' +
        '<h3 class="detail-panel-title">7-Step Farm Plan</h3>' +
        '<ol class="steps-list">' + stepsHtml + '</ol>' +
        '<p class="steps-note">Plan derived dynamically from category, primary chain, TVL tier, and listed age. Protocol records no token in the snapshot; always verify links on official channels.</p>' +
      '</div>';

    var idx = state.filteredRows.findIndex(function (r) { return r.slug === slug; });
    document.getElementById('detail-prev').disabled = idx <= 0;
    document.getElementById('detail-next').disabled = idx < 0 || idx >= state.filteredRows.length - 1;

    var backdrop = document.getElementById('detail-backdrop');
    backdrop.hidden = false;
    document.getElementById('detail-close').focus();
  }

  function closeDetail() {
    state.selectedSlug = null;
    document.getElementById('detail-backdrop').hidden = true;
  }

  function stepDetail(delta) {
    if (!state.selectedSlug) return;
    var idx = state.filteredRows.findIndex(function (r) { return r.slug === state.selectedSlug; });
    var next = state.filteredRows[idx + delta];
    if (next) openDetail(next.slug);
  }

  function setView(viewName) {
    state.view = viewName;
    document.getElementById('view-board').hidden = viewName !== 'board';
    document.getElementById('view-live').hidden = viewName !== 'live';
    document.getElementById('view-model').hidden = viewName !== 'model';

    document.querySelectorAll('.nav-tab').forEach(function (tab) {
      var active = tab.getAttribute('data-view') === viewName;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function resetFilters() {
    state.search = '';
    state.category = '';
    state.chain = '';
    state.cohort = 'all';
    document.getElementById('filter-search').value = '';
    document.getElementById('filter-category').value = '';
    document.getElementById('filter-chain').value = '';
    document.querySelectorAll('.seg-btn').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-cohort') === 'all');
    });
    applyFilterAndSort();
  }

  function bindEvents() {
    document.querySelectorAll('.nav-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        setView(tab.getAttribute('data-view'));
      });
    });

    document.getElementById('filter-search').addEventListener('input', function (e) {
      state.search = e.target.value;
      applyFilterAndSort();
    });

    document.getElementById('filter-category').addEventListener('change', function (e) {
      state.category = e.target.value;
      applyFilterAndSort();
    });

    document.getElementById('filter-chain').addEventListener('change', function (e) {
      state.chain = e.target.value;
      applyFilterAndSort();
    });

    document.querySelectorAll('.seg-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.cohort = btn.getAttribute('data-cohort');
        document.querySelectorAll('.seg-btn').forEach(function (b) {
          b.classList.toggle('is-active', b === btn);
        });
        applyFilterAndSort();
      });
    });

    document.getElementById('filter-reset').addEventListener('click', resetFilters);
    document.getElementById('empty-reset').addEventListener('click', resetFilters);

    document.querySelectorAll('#board-table .sort-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var key = btn.getAttribute('data-sort');
        if (state.sortKey === key) {
          state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          state.sortKey = key;
          state.sortDir = key === 'rank' || key === 'name' || key === 'category' ? 'asc' : 'desc';
        }
        applyFilterAndSort();
      });
    });

    var tbody = document.getElementById('board-tbody');
    tbody.addEventListener('click', function (e) {
      var tr = e.target.closest('tr[data-slug]');
      if (tr) openDetail(tr.getAttribute('data-slug'));
    });
    tbody.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        var tr = e.target.closest('tr[data-slug]');
        if (tr) {
          e.preventDefault();
          openDetail(tr.getAttribute('data-slug'));
        }
      }
    });

    document.getElementById('detail-close').addEventListener('click', closeDetail);
    document.getElementById('detail-prev').addEventListener('click', function () { stepDetail(-1); });
    document.getElementById('detail-next').addEventListener('click', function () { stepDetail(1); });
    document.getElementById('detail-backdrop').addEventListener('click', function (e) {
      if (e.target.id === 'detail-backdrop') closeDetail();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && state.selectedSlug !== null) closeDetail();
    });
  }

  populateHeaderAndKpis();
  populateFilters();
  renderLiveTable();
  renderModelExplainer();
  bindEvents();
  applyFilterAndSort();
})();
