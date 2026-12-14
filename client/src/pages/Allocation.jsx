import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../services/api';
import Navbar from '../components/Navbar';
import { IconAlert, IconArrowLeft, IconCheckCircle, IconLock } from '../components/Icons';

function getCommitmentBadge(lvl) {
  if (lvl === 'full') return { label: 'Full', cls: 'badge-danger' };
  if (lvl === 'partial') return { label: 'Partial', cls: 'badge-warning' };
  return { label: 'Light', cls: 'badge-success' };
}

export default function Allocation() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    fetchProject();
  }, [id]);

  const fetchProject = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/api/projects/${id}`);
      setProject(res.data);
    } catch {
      navigate('/dashboard');
    } finally {
      setLoading(false);
    }
  };

  const handleMemberChange = (index, field, value) => {
    const updated = [...project.members];
    updated[index] = { ...updated[index], [field]: value };
    setProject({ ...project, members: updated });
    setSaved(false);
    setSaveError('');
  };

  const saveAllocation = async () => {
    setSaving(true);
    setSaveError('');
    try {
      await api.put(`/api/projects/${id}/allocation`, { members: project.members });
      setSaved(true);
    } catch (err) {
      setSaveError(err.response?.data?.message || 'Unable to save allocation changes. Please retry.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="page-wrapper">
        <Navbar />
        <div className="loading">
          <div className="spinner" />
        </div>
      </div>
    );
  }

  if (!project) return null;

  return (
    <div className="page-wrapper">
      <Navbar />

      <main className="main-content">
        <button
          type="button"
          className="back-link"
          onClick={() => navigate(`/project/${id}`)}
        >
          <IconArrowLeft size={15} />
          <span>Back to project</span>
        </button>

        <div className="page-header">
          <div>
            <h1 className="page-title">Team Allocation</h1>
            <p className="page-subtitle">
              {project.project} ({project.company})
            </p>
          </div>
        </div>

        <section className="panel allocation-shell">
          <div className="panel-header">
            <h2 className="panel-title">Priority and commitment</h2>
            <span className="panel-meta tabular-nums">
              {project.members?.length || 0} members
            </span>
          </div>

          {saveError && (
            <div className="alert alert-error" role="alert">
              <IconAlert size={16} />
              <span>{saveError}</span>
            </div>
          )}

          <div className="allocation-list">
            {project.members?.map((m, i) => {
              const badge = getCommitmentBadge(m.commitment);
              return (
                <div key={i} className="allocation-row">
                  <div className="allocation-row-head">
                    <div className="roster-person">
                      <span className={`member-avatar ${m.role === 'TL' ? 'is-lead' : ''}`}>
                        {m.name?.[0]?.toUpperCase()}
                      </span>
                      <div>
                        <div style={{ fontWeight: 600 }}>{m.name}</div>
                        <div style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
                          {m.role === 'TL' ? 'Team Lead' : 'Team Member'}
                        </div>
                      </div>
                    </div>
                    <span className={`badge ${badge.cls}`}>{badge.label}</span>
                  </div>

                  <div className="allocation-controls">
                    <div>
                      <div className="slider-header">
                        <label
                          htmlFor={`priority-range-${i}`}
                          style={{ fontSize: '13px', fontWeight: 500, color: 'var(--ink-secondary)' }}
                        >
                          Priority weight
                        </label>
                        <span className="priority-pill">{m.priority}%</span>
                      </div>
                      <input
                        id={`priority-range-${i}`}
                        className="range-input"
                        type="range"
                        min="0"
                        max="100"
                        value={m.priority}
                        onChange={(e) => handleMemberChange(i, 'priority', parseInt(e.target.value, 10))}
                      />
                      <div className="range-scale">
                        <span>0%</span>
                        <span>50%</span>
                        <span>100%</span>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor={`commitment-select-${i}`}
                        style={{
                          fontSize: '13px',
                          fontWeight: 500,
                          color: 'var(--ink-secondary)',
                          marginBottom: '6px',
                          display: 'block',
                        }}
                      >
                        Commitment level
                      </label>
                      {m.role === 'TL' ? (
                        <div className="locked-commitment">
                          <IconLock size={14} />
                          <span>Full (locked for Team Lead)</span>
                        </div>
                      ) : (
                        <select
                          id={`commitment-select-${i}`}
                          className="form-select"
                          value={m.commitment}
                          onChange={(e) => handleMemberChange(i, 'commitment', e.target.value)}
                        >
                          <option value="full">Full</option>
                          <option value="partial">Partial</option>
                          <option value="very_less">Light (Very less)</option>
                        </select>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="allocation-footer">
            <div>
              {saved && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    color: 'var(--status-success)',
                    fontSize: '13px',
                    fontWeight: 600,
                  }}
                >
                  <IconCheckCircle size={16} />
                  <span>Allocation saved</span>
                </span>
              )}
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={saveAllocation}
              disabled={saving}
            >
              {saving ? 'Saving changes...' : 'Save allocation'}
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
