import React, { useState, useEffect } from 'react';

interface Entry {
  id: string;
  type: 'expense' | 'income';
  amount: number;
  desc: string;
  category: string;
  date: string; // YYYY-MM-DD
  createdAt: number; // ms timestamp for stable sort tie-breaking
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

function App() {
  const [entries, setEntries] = useState<Entry[]>(() => {
    try {
      const stored = localStorage.getItem('ledger:entries');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          // Validate each entry; backfill createdAt for entries saved before this field existed
          return parsed.filter(isValidEntry).map(e => ({
            ...e,
            createdAt: typeof e.createdAt === 'number' ? e.createdAt : 0,
          }));
        }
      }
    } catch (e) {
      console.error('Failed to parse entries from localStorage', e);
    }
    return [];
  });

  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [amount, setAmount] = useState<string>('');
  const [desc, setDesc] = useState<string>('');
  const [category, setCategory] = useState<string>('Food');
  const [date, setDate] = useState<string>(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });

  useEffect(() => {
    localStorage.setItem('ledger:entries', JSON.stringify(entries));
  }, [entries]);

  const expenseCategories = ['Food', 'Transport', 'Housing', 'Shopping', 'Entertainment', 'Health', 'Other'];
  const incomeCategories = ['Salary', 'Freelance', 'Gift', 'Refund', 'Other'];

  const currentCategories = type === 'expense' ? expenseCategories : incomeCategories;

  useEffect(() => {
    if (!currentCategories.includes(category)) {
      setCategory(currentCategories[0]);
    }
  }, [type, currentCategories, category]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedDesc = desc.trim();
    if (!amount || !trimmedDesc) return;

    const parsedAmount = parseFloat(amount);
    if (!isFinite(parsedAmount) || parsedAmount <= 0) return;

    const newEntry: Entry = {
      id: crypto.randomUUID(),
      type,
      amount: parsedAmount,
      desc: trimmedDesc,
      category,
      date,
      createdAt: Date.now(),
    };

    setEntries(prev => [...prev, newEntry]);
    
    // After submit: clear amount and description fields only; keep type, category, date set to today.
    setAmount('');
    setDesc('');
    const today = new Date();
    setDate(today.toISOString().split('T')[0]);
  };

  const handleDelete = (id: string) => {
    setEntries(prev => prev.filter(e => e.id !== id));
  };

  const totalIncome = entries
    .filter(e => e.type === 'income')
    .reduce((sum, e) => sum + e.amount, 0);

  const totalExpenses = entries
    .filter(e => e.type === 'expense')
    .reduce((sum, e) => sum + e.amount, 0);

  const balance = totalIncome - totalExpenses;

  const formatMoney = (val: number) => {
    const isNeg = val < 0;
    const absVal = Math.abs(val);
    const formatted = absVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return isNeg ? `-$${formatted}` : `$${formatted}`;
  };

  const sortedEntries = [...entries].sort((a, b) => {
    const dateDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
    if (dateDiff === 0) {
      // Same date: use insertion timestamp for stable, deterministic ordering
      return (b.createdAt ?? 0) - (a.createdAt ?? 0);
    }
    return dateDiff;
  });

  const formatDate = (dateString: string) => {
    const d = new Date(dateString);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  return (
    <div style={{ maxWidth: '920px', margin: '0 auto', padding: '2.5rem 1.5rem 4rem' }}>
      <style>{`
        .tape-balance {
          font-family: var(--app-font-serif);
          font-weight: 500;
          font-size: 52px;
          line-height: 1;
          margin: 0 0 1.1rem;
          font-variant-numeric: tabular-nums;
          color: var(--color-text);
        }
        .tape-balance.neg { color: var(--color-rust-deep); }
        .tape-label {
          font-size: 12px;
          letter-spacing: 0.12em;
          text-transform: uppercase;
          color: var(--color-text-soft);
          margin: 0 0 6px;
        }
        .tape-stats {
          display: flex;
          gap: 2rem;
          border-top: 1px dashed var(--color-line);
          padding-top: 0.9rem;
        }
        .stat { display: flex; flex-direction: column; gap: 2px; }
        .stat-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; color: var(--color-text-soft); }
        .stat-value { font-family: var(--app-font-mono); font-size: 16px; font-weight: 500; color: var(--color-text); }
        .stat-value.in { color: var(--color-teal-deep); }
        .stat-value.out { color: var(--color-rust-deep); }

        .app-grid {
          display: grid;
          grid-template-columns: 300px 1fr;
          gap: 1.5rem;
          align-items: start;
        }
        @media (max-width: 680px) { .app-grid { grid-template-columns: 1fr; } }

        .app-card {
          background: var(--color-paper);
          border-radius: var(--radius);
          padding: 1.25rem 1.25rem 1.4rem;
        }
        .app-card h2 {
          font-family: var(--app-font-serif);
          font-weight: 500;
          font-size: 16px;
          margin: 0 0 1rem;
          color: var(--color-text);
        }

        .app-form { display: flex; flex-direction: column; gap: 0.85rem; }
        .app-field { display: flex; flex-direction: column; gap: 5px; }
        .app-field label { font-size: 12px; color: var(--color-text-soft); }
        .app-input, .app-select {
          font-family: var(--app-font-sans);
          font-size: 14px;
          padding: 8px 10px;
          border: 1px solid var(--color-line);
          border-radius: 6px;
          background: #fff;
          color: var(--color-text);
        }
        .app-input:focus, .app-select:focus {
          outline: 2px solid var(--color-teal);
          outline-offset: 1px;
        }

        .type-toggle { display: flex; border: 1px solid var(--color-line); border-radius: 6px; overflow: hidden; }
        .type-toggle button {
          flex: 1; padding: 8px 0; border: none; background: #fff; cursor: pointer;
          font-family: var(--app-font-sans); font-size: 13px; font-weight: 500; color: var(--color-text-soft);
        }
        .type-toggle button.active.expense { background: var(--color-rust); color: #fff; }
        .type-toggle button.active.income { background: var(--color-teal); color: #fff; }

        .submit-btn {
          margin-top: 0.3rem;
          padding: 10px 0;
          border: none;
          border-radius: 6px;
          background: var(--color-ink);
          color: var(--color-paper);
          font-family: var(--app-font-sans);
          font-size: 14px;
          font-weight: 500;
          cursor: pointer;
        }
        .submit-btn:hover { background: var(--color-ink-2); }

        .tx-list { display: flex; flex-direction: column; }
        .tx-empty {
          padding: 2rem 0;
          text-align: center;
          color: var(--color-text-soft);
          font-size: 14px;
        }
        .tx-row {
          display: grid;
          grid-template-columns: auto 1fr auto auto;
          align-items: center;
          gap: 10px;
          padding: 10px 0;
          border-bottom: 1px dotted var(--color-line);
        }
        .tx-row:last-child { border-bottom: none; }
        .tx-date {
          font-family: var(--app-font-mono);
          font-size: 11px;
          color: var(--color-text-soft);
          white-space: nowrap;
        }
        .tx-desc-wrap { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
        .tx-desc { font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--color-text); }
        .tx-cat {
          align-self: flex-start;
          font-size: 10px;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          padding: 2px 7px;
          border-radius: 20px;
          background: var(--color-paper-2);
          color: var(--color-text-soft);
          transform: rotate(-1deg);
        }
        .tx-amount {
          font-family: var(--app-font-mono);
          font-size: 14px;
          font-weight: 500;
          white-space: nowrap;
        }
        .tx-amount.in { color: var(--color-teal-deep); }
        .tx-amount.out { color: var(--color-rust-deep); }
        .tx-del {
          background: none; border: none; cursor: pointer;
          color: var(--color-text-soft); font-size: 16px; line-height: 1; padding: 4px;
        }
        .tx-del:hover { color: var(--color-rust-deep); }
      `}</style>

      <div className="ledger-tape">
        <p className="tape-label">Current balance</p>
        <p className={`tape-balance ${balance < 0 ? 'neg' : ''}`} data-testid="balance">
          {formatMoney(balance)}
        </p>
        <div className="tape-stats">
          <div className="stat">
            <span className="stat-label">Income</span>
            <span className="stat-value in" data-testid="total-income">${totalIncome.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Expenses</span>
            <span className="stat-value out" data-testid="total-expenses">${totalExpenses.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Entries</span>
            <span className="stat-value" data-testid="entry-count">{entries.length}</span>
          </div>
        </div>
      </div>

      <div className="app-grid">
        <div className="app-card">
          <h2>Add entry</h2>
          <form className="app-form" onSubmit={handleSubmit} id="entryForm">
            <div className="type-toggle">
              <button
                type="button"
                className={type === 'expense' ? 'active expense' : ''}
                data-type="expense"
                data-testid="type-expense"
                onClick={() => setType('expense')}
              >
                Expense
              </button>
              <button
                type="button"
                className={type === 'income' ? 'active income' : ''}
                data-type="income"
                data-testid="type-income"
                onClick={() => setType('income')}
              >
                Income
              </button>
            </div>
            
            <div className="app-field">
              <label htmlFor="amount">Amount</label>
              <input
                type="number"
                id="amount"
                className="app-input"
                step="0.01"
                min="0"
                placeholder="0.00"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                data-testid="input-amount"
              />
            </div>
            
            <div className="app-field">
              <label htmlFor="desc">Description</label>
              <input
                type="text"
                id="desc"
                className="app-input"
                placeholder="Coffee with Sam"
                required
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                data-testid="input-desc"
              />
            </div>
            
            <div className="app-field">
              <label htmlFor="category">Category</label>
              <select
                id="category"
                className="app-select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                data-testid="select-category"
              >
                {currentCategories.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
            
            <div className="app-field">
              <label htmlFor="date">Date</label>
              <input
                type="date"
                id="date"
                className="app-input"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                data-testid="input-date"
              />
            </div>
            
            <button type="submit" className="submit-btn" data-testid="submit-entry">
              Add entry
            </button>
          </form>
        </div>

        <div className="app-card">
          <h2>Ledger</h2>
          <div className="tx-list" id="txList">
            {sortedEntries.length === 0 ? (
              <p className="tx-empty">No entries yet. Add your first one.</p>
            ) : (
              sortedEntries.map(entry => (
                <div key={entry.id} className="tx-row" data-testid={`entry-row-${entry.id}`}>
                  <div className="tx-date">{formatDate(entry.date)}</div>
                  <div className="tx-desc-wrap">
                    <div className="tx-desc" title={entry.desc}>{entry.desc}</div>
                    <div className="tx-cat">{entry.category}</div>
                  </div>
                  <div className={`tx-amount ${entry.type === 'income' ? 'in' : 'out'}`}>
                    {entry.type === 'income' ? '+' : '-'}${entry.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <button
                    type="button"
                    className="tx-del"
                    data-testid={`delete-entry-${entry.id}`}
                    onClick={() => handleDelete(entry.id)}
                    title="Delete entry"
                  >
                    ✕
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
