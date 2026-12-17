import { useEffect, useMemo, useState } from 'react';
import AdminLayout from '../components/AdminLayout';
import ConfirmDialog from '../components/ConfirmDialog';
import { IconAlert, IconCheckCircle, IconCopy, IconRefresh, IconSearch, IconUsers } from '../components/Icons';
import api from '../services/api';
import { copyText } from '../utils/clipboard';

function formatDate(value) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function TeamLeadManagement() {
  const [teamLeads, setTeamLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [resetTarget, setResetTarget] = useState(null);
  const [resetting, setResetting] = useState(false);
  const [tempResult, setTempResult] = useState(null);
  const [copyStatus, setCopyStatus] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await api.get('/api/users/team-leads', { signal: controller.signal });
        setTeamLeads(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        if (err.name !== 'CanceledError') {
          setError(err.response?.data?.message || 'Failed to load team leads.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, []);

  const filtered = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return teamLeads;
    return teamLeads.filter((tl) => {
      const username = (tl.username || '').toLowerCase();
      const fullname = (tl.fullname || '').toLowerCase();
      return username.includes(term) || fullname.includes(term);
    });
  }, [searchTerm, teamLeads]);

  const handleResetPassword = async () => {
    if (!resetTarget) return;
    setResetting(true);
    setError('');
    try {
      const res = await api.post(`/api/users/team-leads/${resetTarget.id}/reset-password`);
      setTempResult({
        username: res.data.username,
        temporaryPassword: res.data.temporaryPassword,
        message: res.data.message
      });
      setCopyStatus('');
      setResetTarget(null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to reset password.');
      setResetTarget(null);
    } finally {
      setResetting(false);
    }
  };

  const handleCopyPassword = async () => {
    if (!tempResult?.temporaryPassword) return;
    const copied = await copyText(tempResult.temporaryPassword);
    setCopyStatus(
      copied
        ? 'Temporary password copied!'
        : 'Could not copy automatically. Select and copy the password manually.'
    );
  };

  const closeTempResult = () => {
    setTempResult(null);
    setCopyStatus('');
  };

  const refresh = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/api/users/team-leads');
      setTeamLeads(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load team leads.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AdminLayout
      topbarTitle="Team Leads"
      topbarRight={
        <span className="role-pill tabular-nums">
          {teamLeads.length} {teamLeads.length === 1 ? 'account' : 'accounts'}
        </span>
      }
    >
      <div className="page-header">
        <div>
          <h1 className="page-title">Team Lead accounts</h1>
          <p className="page-subtitle">
            View account details and generate temporary passwords for recovery. Passwords are never stored or shown in plain text except the one-time temporary password you generate.
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={refresh} disabled={loading}>
          <IconRefresh size={14} />
          <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
        </button>
      </div>

      {error && (
        <div className="alert alert-error" role="status">
          <IconAlert size={16} />
          <span>{error}</span>
        </div>
      )}

      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <IconUsers size={16} />
            <span>Accounts</span>
            <span className="panel-meta tabular-nums">({filtered.length})</span>
          </h2>

          <div className="toolbar-row">
            <div className="search-field">
              <span className="search-icon">
                <IconSearch size={14} />
              </span>
              <input
                type="search"
                className="form-input"
                placeholder="Search username or full name..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                aria-label="Search team leads"
              />
            </div>
          </div>
        </div>

        {loading ? (
          <div className="loading">
            <div className="spinner" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">
              <IconUsers size={20} />
            </div>
            <p>{searchTerm ? 'No accounts match the current search.' : 'No Team Lead accounts exist yet.'}</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Username</th>
                  <th>Full name</th>
                  <th>Projects</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((tl) => (
                  <tr key={tl.id}>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>{tl.username}</td>
                    <td>{tl.fullname || '—'}</td>
                    <td
                      className="tabular-nums"
                      title={(tl.projects || []).map((p) => p.name).filter(Boolean).join('\n') || 'No projects linked'}
                    >
                      {tl.projectCount ?? (tl.projects?.length || 0)}
                    </td>
                    <td>
                      <span className="badge badge-info">Active</span>
                    </td>
                    <td className="tabular-nums" style={{ color: 'var(--ink-secondary)' }}>{formatDate(tl.createdAt)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setResetTarget(tl)}
                      >
                        Reset password
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(resetTarget)}
        title="Generate temporary password"
        description={resetTarget ? `Generate a temporary password for "${resetTarget.username}"? They must change it on their next login.` : ''}
        confirmLabel="Generate temporary password"
        cancelLabel="Cancel"
        busy={resetting}
        onCancel={() => setResetTarget(null)}
        onConfirm={handleResetPassword}
      />

      {tempResult && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="temp-password-title">
          <div className="modal-panel modal-panel-sm">
            <div className="modal-header">
              <h2 id="temp-password-title" className="modal-title">Temporary password generated</h2>
            </div>
            <p className="modal-description" style={{ marginBottom: 12 }}>
              {tempResult.message} Copy it now and share it securely — it will not be shown again.
            </p>
            {copyStatus && (
              <div
                className={`alert ${copyStatus.startsWith('Temporary') ? 'alert-success' : 'alert-error'}`}
                role="status"
                style={{ marginBottom: 12 }}
              >
                {copyStatus.startsWith('Temporary') && <IconCheckCircle size={16} />}
                <span>{copyStatus}</span>
              </div>
            )}
            <div className="credentials-card" style={{ marginTop: 0 }}>
              <div className="credentials-grid">
                <span style={{ color: 'var(--ink-secondary)' }}>Username</span>
                <code className="credentials-code">{tempResult.username}</code>
                <span />
                <span style={{ color: 'var(--ink-secondary)' }}>Password</span>
                <code className="credentials-code">{tempResult.temporaryPassword}</code>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleCopyPassword}
                >
                  <IconCopy size={13} />
                  <span>Copy</span>
                </button>
              </div>
            </div>
            <div className="modal-actions" style={{ marginTop: 20 }}>
              <button type="button" className="btn btn-primary" onClick={closeTempResult}>Done</button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
