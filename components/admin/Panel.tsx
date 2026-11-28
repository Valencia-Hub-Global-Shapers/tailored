'use client';

import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { useI18n } from '@/lib/client/I18n';

// Building blocks for the team dashboard.

export function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="kpi">
      <b className="tnum">{value}</b>
      <span>{label}</span>
    </div>
  );
}

export function ChartCard({ title, children, table }: { title: string; children: React.ReactNode; table: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <figure className="chart-card">
      <figcaption>{title}</figcaption>
      {children}
      <details className="as-table">
        <summary>{t.admin.showTable}</summary>
        {table}
      </details>
    </figure>
  );
}

export function Login({ enabled, onDone }: { enabled: boolean; onDone: () => void }) {
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(false);
    const res = await fetch('/api/admin/session', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password }),
    });
    setBusy(false);
    if (res.ok) onDone();
    else setError(true);
  }

  return (
    <div className="admin-login">
      <div className="eyebrow"><span>TAIlored</span></div>
      <h1 className="page-title">{t.admin.login.title}</h1>
      {!enabled ? (
        <p className="page-lead">{t.admin.login.disabled}</p>
      ) : (
        <form onSubmit={submit} className="field">
          <label htmlFor="pw">{t.admin.login.password}</label>
          <input
            id="pw" className="input" type="password" autoComplete="current-password"
            value={password} onChange={(e) => setPassword(e.target.value)}
          />
          {error && <p className="err-note">{t.admin.login.wrong}</p>}
          <button className="btn btn-lg" disabled={busy || !password}>
            {t.admin.login.submit}
            <Icon name="arrow" size={18} className="arrow" />
          </button>
        </form>
      )}
    </div>
  );
}
