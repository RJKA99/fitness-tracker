import { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import { Layout } from '../components/Layout';
import { formatDate } from '../utils/dates';
import type { AdminUser } from '../types';

export function AdminPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [grantingId, setGrantingId] = useState<string | null>(null);

  function load() {
    apiFetch<{ users: AdminUser[] }>('/admin/users').then((res) => setUsers(res.users));
  }

  useEffect(() => {
    load();
  }, []);

  async function grantQuota(id: string) {
    if (grantingId) return;
    setGrantingId(id);
    try {
      await apiFetch(`/admin/users/${id}/grant-quota`, {
        method: 'POST',
        body: JSON.stringify({ delta: 10 }),
      });
      load();
    } finally {
      setGrantingId(null);
    }
  }

  return (
    <Layout>
      <h1 className="mb-4 flex items-center gap-2 text-xl font-bold text-ink">
        <span>🛠️</span> Admin
      </h1>

      <div className="space-y-2">
        {users.map((u) => {
          const overLimit = u.role !== 'admin' && u.aiCallsUsed >= u.aiCallsLimit;
          return (
            <div key={u._id} className="rounded-2xl border border-sand-200 bg-sand-50 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-medium text-ink">
                    {u.email}
                    {u.role === 'admin' && (
                      <span className="ml-2 rounded-full bg-terracotta/15 px-2 py-0.5 text-xs text-terracotta">
                        admin
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-ink-faint">Luotu {formatDate(u.createdAt)}</div>
                </div>
                <button
                  onClick={() => grantQuota(u._id)}
                  disabled={grantingId === u._id}
                  className="shrink-0 rounded-lg bg-sand-100 px-3 py-2 text-sm font-medium text-ink transition hover:bg-sand-200 disabled:opacity-50"
                >
                  {grantingId === u._id ? '...' : '+10 AI-kutsua'}
                </button>
              </div>
              <div className={`mt-2 text-sm ${overLimit ? 'text-red-600' : 'text-ink-muted'}`}>
                {u.role === 'admin' ? (
                  'AI-kutsut: rajaton (admin)'
                ) : (
                  <>
                    AI-kutsuja käytetty: {u.aiCallsUsed} / {u.aiCallsLimit}
                    {overLimit && ' — kiintiö täynnä'}
                  </>
                )}
              </div>
            </div>
          );
        })}
        {users.length === 0 && <p className="text-sm text-ink-faint">Ei käyttäjiä.</p>}
      </div>
    </Layout>
  );
}
