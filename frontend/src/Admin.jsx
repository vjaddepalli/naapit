import React, { useEffect, useState } from 'react';
import { api, jsonWrite } from './api';

const emptyShopForm = {
  shopName: '',
  language: 'te',
  ownerEmail: '',
  password: '',
  confirmPassword: '',
};

export default function Admin({ onLogout }) {
  const [tab, setTab] = useState('shops');
  const [counts, setCounts] = useState(null);
  const [shops, setShops] = useState([]);
  const [audit, setAudit] = useState([]);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [shopForm, setShopForm] = useState(emptyShopForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function load() {
    setBusy(true);
    setError('');
    try {
      const [overview, shopRows, auditRows] = await Promise.all([
        api('/admin/overview'),
        api('/admin/shops?q=' + encodeURIComponent(query)),
        api('/admin/audit'),
      ]);
      setCounts(overview);
      setShops(shopRows);
      setAudit(auditRows);
    } catch {
      setError('Could not load dashboard. Please retry.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function createShop(event) {
    event.preventDefault();
    if (busy) return;
    if (shopForm.password !== shopForm.confirmPassword) {
      setError('The passwords do not match.');
      return;
    }

    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await api(
        '/admin/shops',
        jsonWrite('POST', {
          shopName: shopForm.shopName,
          language: shopForm.language,
          ownerEmail: shopForm.ownerEmail,
          password: shopForm.password,
        }),
      );
      setShopForm(emptyShopForm);
      setCreateOpen(false);
      setSuccess('Shop and owner created. Share the login credentials securely.');
      await load();
    } catch (requestError) {
      if (requestError.status === 409) {
        setError('An account with that email already exists. No shop was created.');
      } else if (requestError.status === 400) {
        setError(requestError.message);
      } else {
        setError('Could not confirm creation. Search by owner email before retrying.');
      }
    } finally {
      setShopForm((current) => ({
        ...current,
        password: '',
        confirmPassword: '',
      }));
      setBusy(false);
    }
  }

  async function saveStatus(event) {
    event.preventDefault();
    if (busy || !confirmed) return;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await api(
        '/admin/shops/' + selected.id + '/status',
        jsonWrite('POST', {
          version: selected.version,
          status: selected.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
          reason,
        }),
      );
      setSelected(null);
      await load();
    } catch (requestError) {
      setSelected(null);
      setError(
        requestError.status === 409
          ? 'Shop changed or this request already succeeded. Refresh and inspect the audit history.'
          : 'Result uncertain. Refresh and inspect the shop and audit history before trying again.',
      );
    } finally {
      setBusy(false);
    }
  }

  function closeCreateForm() {
    setShopForm(emptyShopForm);
    setCreateOpen(false);
    setError('');
  }

  return (
    <>
      <nav aria-label="Platform admin">
        <button
          onClick={() => setTab('shops')}
          aria-current={tab === 'shops' ? 'page' : undefined}
        >
          Shops
        </button>
        <button
          onClick={() => setTab('audit')}
          aria-current={tab === 'audit' ? 'page' : undefined}
        >
          Audit history
        </button>
        <button onClick={onLogout} disabled={busy}>
          Sign out
        </button>
      </nav>

      <main>
        <p className="kicker">PLATFORM ADMIN</p>
        <h1>Shop accounts</h1>
        <p className="intro">
          Manage shop access. Customer orders and payments are available only to
          their owners.
        </p>

        {counts && (
          <div className="paper">
            <strong>Total: {counts.total}</strong> · Active: {counts.active} ·
            Suspended: {counts.suspended}
          </div>
        )}
        {error && (
          <p role="alert" className="notice error">
            {error}
          </p>
        )}
        {success && (
          <p role="status" className="notice success">
            {success}
          </p>
        )}
        <button className="outline" disabled={busy} onClick={load}>
          {busy ? 'Loading…' : 'Refresh / Retry'}
        </button>

        {selected && (
          <form className="paper" onSubmit={saveStatus}>
            <h2>
              {selected.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'}{' '}
              {selected.name || selected.email}?
            </h2>
            <p>
              Suspension blocks existing web and Android sessions on their next
              protected request.
            </p>
            <label className="notes-label">
              Reason (required)
              <textarea
                name="reason"
                required
                maxLength={500}
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value);
                  setConfirmed(false);
                }}
                disabled={busy}
              />
            </label>
            <p className="muted">
              Use an account-management reason. Do not enter customer
              information.
            </p>
            <label className="confirm">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
                disabled={busy}
              />
              I confirm this account change
            </label>
            <button
              className="primary"
              disabled={busy || !confirmed || !reason.trim()}
            >
              Confirm account change
            </button>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => setSelected(null)}
            >
              Cancel
            </button>
          </form>
        )}

        {tab === 'shops' ? (
          <>
            <button
              className="primary"
              disabled={busy}
              onClick={() => {
                setSelected(null);
                setError('');
                setSuccess('');
                setCreateOpen(true);
              }}
            >
              Add shop and owner
            </button>

            {createOpen && (
              <form className="paper fields" onSubmit={createShop}>
                <h2 className="full-width">Add a shop and owner</h2>
                <p className="muted full-width">
                  The owner can sign in as soon as the shop is created. The
                  password is not emailed.
                </p>
                <label>
                  Shop name
                  <input
                    name="shopName"
                    maxLength={100}
                    required
                    value={shopForm.shopName}
                    onChange={(event) =>
                      setShopForm({ ...shopForm, shopName: event.target.value })
                    }
                    disabled={busy}
                  />
                </label>
                <label>
                  Owner email
                  <input
                    name="ownerEmail"
                    type="email"
                    autoComplete="username"
                    maxLength={254}
                    required
                    value={shopForm.ownerEmail}
                    onChange={(event) =>
                      setShopForm({ ...shopForm, ownerEmail: event.target.value })
                    }
                    disabled={busy}
                  />
                </label>
                <label>
                  Shop language
                  <select
                    name="language"
                    value={shopForm.language}
                    onChange={(event) =>
                      setShopForm({ ...shopForm, language: event.target.value })
                    }
                    disabled={busy}
                  >
                    <option value="te">తెలుగు</option>
                    <option value="en">English</option>
                  </select>
                </label>
                <label>
                  Initial password
                  <input
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={shopForm.password}
                    onChange={(event) =>
                      setShopForm({ ...shopForm, password: event.target.value })
                    }
                    disabled={busy}
                  />
                </label>
                <label>
                  Confirm password
                  <input
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={shopForm.confirmPassword}
                    onChange={(event) =>
                      setShopForm({
                        ...shopForm,
                        confirmPassword: event.target.value,
                      })
                    }
                    disabled={busy}
                  />
                </label>
                <p className="muted full-width">
                  Password must be non-empty and no more than 72 UTF-8 bytes.
                  Share it with the owner securely.
                </p>
                <button className="primary" disabled={busy}>
                  {busy ? 'Creating…' : 'Create shop and owner'}
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={closeCreateForm}
                >
                  Cancel
                </button>
              </form>
            )}

            <form
              className="fields search-form"
              onSubmit={(event) => {
                event.preventDefault();
                load();
              }}
            >
              <label>
                Shop name or owner email
                <input
                  name="adminSearch"
                  maxLength={100}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              <button className="primary" disabled={busy}>
                Search
              </button>
            </form>

            {!busy && !shops.length && <p>No shops found.</p>}
            {shops.map((shop) => (
              <section
                className="paper"
                key={shop.id}
                style={{ marginTop: 12 }}
              >
                <h2>{shop.name || 'Setup pending'}</h2>
                <p>{shop.email}</p>
                <p>
                  <strong>{shop.status}</strong> · Registered{' '}
                  {new Date(shop.createdAt).toLocaleDateString('en-IN', {
                    timeZone: 'Asia/Kolkata',
                  })}
                </p>
                <button
                  className="outline"
                  disabled={busy}
                  onClick={() => {
                    setSelected(shop);
                    setReason('');
                    setConfirmed(false);
                  }}
                >
                  {shop.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'} shop
                </button>
              </section>
            ))}
            <p className="muted">
              Showing up to 100 matches. Refine the search for a specific shop.
            </p>
          </>
        ) : (
          <>
            <h2>Latest audit entries</h2>
            {!busy && !audit.length && <p>No account changes recorded.</p>}
            {audit.map((entry) => (
              <section
                className="paper"
                key={entry.id}
                style={{ marginTop: 12 }}
              >
                <h3>
                  {entry.action} · {entry.shop || 'Shop ' + entry.shopId}
                </h3>
                <p>{entry.reason}</p>
                <p className="muted">
                  {entry.actor} ·{' '}
                  {new Date(entry.createdAt).toLocaleString('en-IN', {
                    timeZone: 'Asia/Kolkata',
                  })}{' '}
                  IST
                </p>
              </section>
            ))}
            <p className="muted">Latest 100 actions.</p>
          </>
        )}
      </main>
    </>
  );
}
