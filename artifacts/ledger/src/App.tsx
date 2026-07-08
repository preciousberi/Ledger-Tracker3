import React, { useState, useEffect } from 'react';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const CURRENCIES: Record<string, { symbol: string; perUSD: number }> = {
  USD: { symbol: '$',  perUSD: 1 },
  EUR: { symbol: '€',  perUSD: 0.92 },
  GBP: { symbol: '£',  perUSD: 0.79 },
  JPY: { symbol: '¥',  perUSD: 157 },
  INR: { symbol: '₹',  perUSD: 86 },
  AUD: { symbol: 'A$', perUSD: 1.52 },
  CAD: { symbol: 'C$', perUSD: 1.37 },
};

const CATS = {
  expense: [
    { name: 'Food',          color: 'coral'  },
    { name: 'Transport',     color: 'blue'   },
    { name: 'Housing',       color: 'violet' },
    { name: 'Shopping',      color: 'pink'   },
    { name: 'Entertainment', color: 'gold'   },
    { name: 'Health',        color: 'green'  },
    { name: 'Other',         color: 'gray'   },
  ],
  income: [
    { name: 'Salary',    color: 'teal'  },
    { name: 'Freelance', color: 'blue'  },
    { name: 'Gift',      color: 'pink'  },
    { name: 'Refund',    color: 'gold'  },
    { name: 'Other',     color: 'gray'  },
  ],
} as const;

function catColor(name: string): string {
  const all = [...CATS.expense, ...CATS.income];
  return all.find(c => c.name === name)?.color ?? 'gray';
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Entry {
  id: string;
  type: 'expense' | 'income';
  amount: number;
  currency: string;
  desc: string;
  category: string;
  date: string;       // YYYY-MM-DD
  createdAt: number;  // ms timestamp for stable sort tie-breaking
}

function isValidEntry(e: unknown): e is Entry {
  if (!e || typeof e !== 'object') return false;
  const o = e as Record<string, unknown>;
  return (
    typeof o.id === 'string' &&
    (o.type === 'expense' || o.type === 'income') &&
    typeof o.amount === 'number' && isFinite(o.amount) && o.amount >= 0 &&
    typeof o.desc === 'string' &&
    typeof o.category === 'string' &&
    typeof o.date === 'string'
  );
}

// ---------------------------------------------------------------------------
// Currency helpers
// ---------------------------------------------------------------------------

function toUSD(amount: number, currency: string): number {
  return amount / (CURRENCIES[currency]?.perUSD ?? 1);
}
function fromUSD(amountUSD: number, currency: string): number {
  return amountUSD * (CURRENCIES[currency]?.perUSD ?? 1);
}
function convert(amount: number, from: string, to: string): number {
  return fromUSD(toUSD(amount, from), to);
}
function fmt(n: number, currency: string): string {
  const info = CURRENCIES[currency];
  const symbol = info?.symbol ?? currency;
  const decimals = currency === 'JPY' ? 0 : 2;
  const formatted = Math.abs(n).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return (n < 0 ? '-' : '') + symbol + formatted;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function App() {
  // --- Persisted state ---
  const [entries, setEntries] = useState<Entry[]>(() => {
    try {
      const stored = localStorage.getItem('ledger:entries');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return parsed.filter(isValidEntry).map(e => ({
            ...e,
            // Backfill currency for entries saved before multi-currency was added
            currency: typeof e.currency === 'string' && CURRENCIES[e.currency] ? e.currency : 'USD',
            createdAt: typeof e.createdAt === 'number' ? e.createdAt : 0,
          }));
        }
      }
    } catch (e) {
      console.error('Failed to parse entries from localStorage', e);
    }
    return [];
  });

  const [baseCurrency, setBaseCurrency] = useState<string>(() => {
    const stored = localStorage.getItem('ledger:baseCurrency');
    return stored && CURRENCIES[stored] ? stored : 'USD';
  });

  // --- Form state ---
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [desc, setDesc] = useState('');
  const [category, setCategory] = useState('Food');
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);

  // --- Filter state ---
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');

  // --- Persistence ---
  useEffect(() => {
    localStorage.setItem('ledger:entries', JSON.stringify(entries));
  }, [entries]);

  useEffect(() => {
    localStorage.setItem('ledger:baseCurrency', baseCurrency);
  }, [baseCurrency]);

  // Reset category when type changes
  const currentCats = CATS[type];
  useEffect(() => {
    if (!currentCats.find(c => c.name === category)) {
      setCategory(currentCats[0].name);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  // --- Handlers ---
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedDesc = desc.trim();
    if (!amount || !trimmedDesc) return;
    const parsedAmount = parseFloat(amount);
    if (!isFinite(parsedAmount) || parsedAmount <= 0) return;

    setEntries(prev => [...prev, {
      id: crypto.randomUUID(),
      type, amount: parsedAmount, currency, desc: trimmedDesc, category, date,
      createdAt: Date.now(),
    }]);
    setAmount('');
    setDesc('');
    setDate(new Date().toISOString().split('T')[0]);
  };

  const handleDelete = (id: string) => setEntries(prev => prev.filter(e => e.id !== id));

  // --- Derived values ---
  const totalInUSD  = entries.filter(e => e.type === 'income' ).reduce((s, e) => s + toUSD(e.amount, e.currency), 0);
  const totalOutUSD = entries.filter(e => e.type === 'expense').reduce((s, e) => s + toUSD(e.amount, e.currency), 0);
  const balanceUSD  = totalInUSD - totalOutUSD;

  const searchLower = searchTerm.toLowerCase();
  const filtered = entries.filter(e => {
    if (typeFilter !== 'all' && e.type !== typeFilter) return false;
    if (searchLower && !e.desc.toLowerCase().includes(searchLower) && !e.category.toLowerCase().includes(searchLower)) return false;
    return true;
  });

  const sortedFiltered = [...filtered].sort((a, b) => {
    const d = new Date(b.date).getTime() - new Date(a.date).getTime();
    return d !== 0 ? d : (b.createdAt ?? 0) - (a.createdAt ?? 0);
  });

  // Breakdown (expense only, in base currency)
  const expenseEntries = entries.filter(e => e.type === 'expense');
  const catTotalsUSD: Record<string, number> = {};
  expenseEntries.forEach(e => {
    catTotalsUSD[e.category] = (catTotalsUSD[e.category] ?? 0) + toUSD(e.amount, e.currency);
  });
  const breakdownRows = Object.entries(catTotalsUSD).sort((a, b) => b[1] - a[1]);
  const maxCatUSD = breakdownRows[0]?.[1] ?? 0;

  const formatDate = (ds: string) =>
    new Date(ds + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

  return (
    <div style={{ maxWidth: '960px', margin: '0 auto', padding: '2.5rem 1.5rem 4rem' }}>
      <style>{`
        .tape-label {
          font-size: 12px; letter-spacing: 0.12em; text-transform: uppercase;
          color: var(--color-text-soft); margin: 0 0 6px;
        }
        .tape-balance {
          font-family: var(--app-font-serif); font-weight: 500; font-size: 52px;
          line-height: 1; margin: 0 0 1.1rem; font-variant-numeric: tabular-nums;
          color: var(--color-teal-deep);
        }
        .tape-balance.neg { color: var(--color-rust-deep); }
        .tape-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; flex-wrap: wrap; }
        .base-currency-wrap { display: flex; flex-direction: column; gap: 5px; align-items: flex-end; }
        .base-currency-wrap label { font-size: 11px; color: var(--color-text-soft); text-transform: uppercase; letter-spacing: 0.08em; }
        .rate-note { font-size: 11px; color: var(--color-text-soft); margin: 4px 0 0; max-width: 220px; text-align: right; }
        .tape-stats {
          display: flex; gap: 2rem; border-top: 1px dashed var(--color-line); padding-top: 0.9rem; flex-wrap: wrap;
        }
        .stat { display: flex; flex-direction: column; gap: 2px; }
        .stat-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; color: var(--color-text-soft); }
        .stat-value { font-family: var(--app-font-mono); font-size: 16px; font-weight: 500; color: var(--color-text); }
        .stat-value.in  { color: var(--color-teal-deep); }
        .stat-value.out { color: var(--color-rust-deep); }

        .app-grid {
          display: grid; grid-template-columns: 300px 1fr; gap: 1.5rem; align-items: start;
        }
        @media (max-width: 700px) { .app-grid { grid-template-columns: 1fr; } }
        .app-col { display: flex; flex-direction: column; gap: 1.5rem; }

        .app-card { background: var(--color-paper); border-radius: var(--radius); padding: 1.25rem 1.25rem 1.4rem; }
        .app-card h2 {
          font-family: var(--app-font-serif); font-weight: 500; font-size: 16px;
          margin: 0 0 1rem; color: var(--color-text);
        }

        .app-form { display: flex; flex-direction: column; gap: 0.85rem; }
        .app-field { display: flex; flex-direction: column; gap: 5px; }
        .app-field label { font-size: 12px; color: var(--color-text-soft); }
        .field-row { display: flex; gap: 8px; }
        .field-row .app-field { flex: 1; }
        .app-input, .app-select {
          font-family: var(--app-font-sans); font-size: 14px; padding: 8px 10px;
          border: 1px solid var(--color-line); border-radius: 6px;
          background: #fff; color: var(--color-text); width: 100%;
        }
        .app-input:focus, .app-select:focus {
          outline: 2px solid var(--color-teal); outline-offset: 1px;
        }

        .type-toggle { display: flex; border: 1px solid var(--color-line); border-radius: 6px; overflow: hidden; }
        .type-toggle button {
          flex: 1; padding: 8px 0; border: none; background: #fff; cursor: pointer;
          font-family: var(--app-font-sans); font-size: 13px; font-weight: 500; color: var(--color-text-soft);
        }
        .type-toggle button.active.expense { background: var(--color-rust);  color: #fff; }
        .type-toggle button.active.income  { background: var(--color-teal);  color: #fff; }

        .submit-btn {
          margin-top: 0.3rem; padding: 10px 0; border: none; border-radius: 6px;
          background: var(--color-ink); color: var(--color-paper);
          font-family: var(--app-font-sans); font-size: 14px; font-weight: 600; cursor: pointer;
        }
        .submit-btn:hover { background: var(--color-ink-2); }

        /* Filters */
        .filters { display: flex; gap: 8px; margin-bottom: 1rem; flex-wrap: wrap; align-items: center; }
        .filters .app-input { flex: 1; min-width: 120px; }
        .chip-row { display: flex; gap: 6px; flex-wrap: wrap; }
        .chip {
          font-size: 12px; padding: 5px 12px; border-radius: 20px;
          border: 1px solid var(--color-line); background: #fff;
          cursor: pointer; color: var(--color-text-soft);
          font-family: var(--app-font-sans);
        }
        .chip.active { background: var(--color-ink); color: var(--color-paper); border-color: var(--color-ink); }

        /* Transaction list */
        .tx-list { display: flex; flex-direction: column; }
        .tx-empty { padding: 2rem 0; text-align: center; color: var(--color-text-soft); font-size: 14px; }
        .tx-row {
          display: grid; grid-template-columns: auto 1fr auto auto;
          align-items: center; gap: 10px; padding: 10px 0;
          border-bottom: 1px dotted var(--color-line);
        }
        .tx-row:last-child { border-bottom: none; }
        .tx-date { font-family: var(--app-font-mono); font-size: 11px; color: var(--color-text-soft); white-space: nowrap; }
        .tx-desc-wrap { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
        .tx-desc { font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--color-text); }
        .tx-cat {
          align-self: flex-start; font-size: 10px; text-transform: uppercase;
          letter-spacing: 0.05em; padding: 2px 8px; border-radius: 20px;
          transform: rotate(-1deg); font-weight: 600;
        }
        .tx-amount-wrap { display: flex; flex-direction: column; align-items: flex-end; gap: 1px; }
        .tx-amount { font-family: var(--app-font-mono); font-size: 14px; font-weight: 500; white-space: nowrap; }
        .tx-amount.in  { color: var(--color-teal-deep); }
        .tx-amount.out { color: var(--color-rust-deep); }
        .tx-converted { font-family: var(--app-font-mono); font-size: 10px; color: var(--color-text-soft); }
        .tx-del {
          background: none; border: none; cursor: pointer;
          color: var(--color-text-soft); font-size: 16px; line-height: 1; padding: 4px;
        }
        .tx-del:hover { color: var(--color-rust-deep); }

        /* Breakdown */
        .breakdown-row { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
        .breakdown-label { width: 90px; font-size: 12px; color: var(--color-text-soft); flex-shrink: 0; }
        .breakdown-track { flex: 1; height: 8px; background: var(--color-paper-2); border-radius: 4px; overflow: hidden; }
        .breakdown-fill { height: 100%; border-radius: 4px; }
        .breakdown-amount { width: 70px; text-align: right; font-family: var(--app-font-mono); font-size: 12px; flex-shrink: 0; color: var(--color-text); }
        .breakdown-empty { font-size: 13px; color: var(--color-text-soft); }
      `}</style>

      {/* ── Ledger tape header ── */}
      <div className="ledger-tape">
        <div className="tape-top">
          <div>
            <p className="tape-label">Current balance</p>
            <p className={`tape-balance${balanceUSD < 0 ? ' neg' : ''}`} data-testid="balance">
              {fmt(fromUSD(balanceUSD, baseCurrency), baseCurrency)}
            </p>
          </div>
          <div className="base-currency-wrap">
            <label htmlFor="baseCurrency">Display in</label>
            <select
              id="baseCurrency"
              className="app-select"
              value={baseCurrency}
              onChange={e => setBaseCurrency(e.target.value)}
              style={{ fontFamily: 'var(--app-font-mono)' }}
            >
              {Object.keys(CURRENCIES).map(code => (
                <option key={code} value={code}>{code}</option>
              ))}
            </select>
            <p className="rate-note">Rates are fixed approximations for illustration, not live market rates.</p>
          </div>
        </div>
        <div className="tape-stats">
          <div className="stat">
            <span className="stat-label">Income</span>
            <span className="stat-value in" data-testid="total-income">
              {fmt(fromUSD(totalInUSD, baseCurrency), baseCurrency)}
            </span>
          </div>
          <div className="stat">
            <span className="stat-label">Expenses</span>
            <span className="stat-value out" data-testid="total-expenses">
              {fmt(fromUSD(totalOutUSD, baseCurrency), baseCurrency)}
            </span>
          </div>
          <div className="stat">
            <span className="stat-label">Entries</span>
            <span className="stat-value" data-testid="entry-count">{entries.length}</span>
          </div>
        </div>
      </div>

      {/* ── Two-column grid ── */}
      <div className="app-grid">

        {/* Left column: form + breakdown */}
        <div className="app-col">
          <div className="app-card">
            <h2>Add entry</h2>
            <form className="app-form" onSubmit={handleSubmit}>
              <div className="type-toggle">
                <button
                  type="button"
                  className={type === 'expense' ? 'active expense' : ''}
                  onClick={() => setType('expense')}
                  data-testid="type-expense"
                >Expense</button>
                <button
                  type="button"
                  className={type === 'income' ? 'active income' : ''}
                  onClick={() => setType('income')}
                  data-testid="type-income"
                >Income</button>
              </div>

              <div className="field-row">
                <div className="app-field">
                  <label htmlFor="amount">Amount</label>
                  <input
                    type="number" id="amount" className="app-input"
                    step="0.01" min="0" placeholder="0.00" required
                    value={amount} onChange={e => setAmount(e.target.value)}
                    data-testid="input-amount"
                  />
                </div>
                <div className="app-field" style={{ maxWidth: '110px' }}>
                  <label htmlFor="currency">Currency</label>
                  <select
                    id="currency" className="app-select"
                    value={currency} onChange={e => setCurrency(e.target.value)}
                    data-testid="select-currency"
                  >
                    {Object.keys(CURRENCIES).map(code => (
                      <option key={code} value={code}>{code}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="app-field">
                <label htmlFor="desc">Description</label>
                <input
                  type="text" id="desc" className="app-input"
                  placeholder="Coffee with Sam" required
                  value={desc} onChange={e => setDesc(e.target.value)}
                  data-testid="input-desc"
                />
              </div>

              <div className="app-field">
                <label htmlFor="category">Category</label>
                <select
                  id="category" className="app-select"
                  value={category} onChange={e => setCategory(e.target.value)}
                  data-testid="select-category"
                >
                  {currentCats.map(c => (
                    <option key={c.name} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div className="app-field">
                <label htmlFor="date">Date</label>
                <input
                  type="date" id="date" className="app-input" required
                  value={date} onChange={e => setDate(e.target.value)}
                  data-testid="input-date"
                />
              </div>

              <button type="submit" className="submit-btn" data-testid="submit-entry">
                Add entry
              </button>
            </form>
          </div>

          {/* Spending by category */}
          <div className="app-card">
            <h2>Spending by category</h2>
            {breakdownRows.length === 0 ? (
              <p className="breakdown-empty">No expenses logged yet.</p>
            ) : (
              breakdownRows.map(([cat, usd]) => {
                const color = catColor(cat);
                const widthPct = maxCatUSD > 0 ? (usd / maxCatUSD) * 100 : 0;
                return (
                  <div key={cat} className="breakdown-row">
                    <span className="breakdown-label">{cat}</span>
                    <span className="breakdown-track">
                      <span
                        className="breakdown-fill"
                        style={{ width: `${widthPct}%`, background: `var(--cat-${color})` }}
                      />
                    </span>
                    <span className="breakdown-amount">
                      {fmt(fromUSD(usd, baseCurrency), baseCurrency)}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right column: ledger list */}
        <div className="app-card">
          <h2>Ledger</h2>
          <div className="filters">
            <label htmlFor="search" className="sr-only">Search entries</label>
            <input
              type="text" id="search" className="app-input" placeholder="Search descriptions…"
              value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
              data-testid="search-input"
            />
            <div className="chip-row">
              {(['all', 'income', 'expense'] as const).map(f => (
                <button
                  key={f}
                  className={`chip${typeFilter === f ? ' active' : ''}`}
                  onClick={() => setTypeFilter(f)}
                  data-testid={`filter-${f}`}
                >
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </button>
              ))}
            </div>
          </div>

          <div className="tx-list">
            {sortedFiltered.length === 0 ? (
              <p className="tx-empty">
                {entries.length === 0
                  ? 'No entries yet. Add your first one.'
                  : 'No entries match. Try a different search or filter.'}
              </p>
            ) : (
              sortedFiltered.map(entry => {
                const color = catColor(entry.category);
                const showConverted = entry.currency !== baseCurrency;
                const convertedAmt = convert(entry.amount, entry.currency, baseCurrency);
                return (
                  <div key={entry.id} className="tx-row" data-testid={`entry-row-${entry.id}`}>
                    <span className="tx-date">{formatDate(entry.date)}</span>
                    <span className="tx-desc-wrap">
                      <span className="tx-desc" title={entry.desc}>{entry.desc}</span>
                      <span
                        className="tx-cat"
                        style={{
                          background: `var(--cat-${color}-bg)`,
                          color: `var(--cat-${color}-deep)`,
                        }}
                      >{entry.category}</span>
                    </span>
                    <span className="tx-amount-wrap">
                      <span className={`tx-amount ${entry.type === 'income' ? 'in' : 'out'}`}>
                        {entry.type === 'income' ? '+' : '-'}{fmt(entry.amount, entry.currency)}
                      </span>
                      {showConverted && (
                        <span className="tx-converted">≈ {fmt(convertedAmt, baseCurrency)}</span>
                      )}
                    </span>
                    <button
                      type="button" className="tx-del"
                      onClick={() => handleDelete(entry.id)}
                      title="Delete entry"
                      data-testid={`delete-entry-${entry.id}`}
                    >✕</button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
