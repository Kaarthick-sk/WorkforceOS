import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminLayout from '../components/AdminLayout';
import ConfirmDialog from '../components/ConfirmDialog';
import MarkdownText from '../components/MarkdownText';
import api from '../services/api';
import {
  IconAlert,
  IconCheckCircle,
  IconClose,
  IconFolder,
  IconPlus,
  IconSearch,
  IconSpark,
  IconTrash,
} from '../components/Icons';

export default function ProjectList() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedProjectForRisk, setSelectedProjectForRisk] = useState(null);
  const [riskSummary, setRiskSummary] = useState('');
  const [ragLoading, setRagLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    fetchProjects();
  }, []);

  const fetchProjects = async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/projects');
      setProjects(res.data || []);
    } catch {
      setProjects([]);
    } finally {
      setLoading(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/api/projects/${deleteTarget._id}`);
      setProjects((prev) => prev.filter((p) => p._id !== deleteTarget._id));
      setMessage({ type: 'success', text: `Project "${deleteTarget.project}" deleted.` });
      setDeleteTarget(null);
    } catch {
      setMessage({ type: 'error', text: 'Failed to delete project.' });
    } finally {
      setDeleting(false);
    }
  };

  const handleStatusChange = async (id, newStatus) => {
    try {
      await api.put(`/api/projects/${id}`, { status: newStatus });
      setProjects((prev) =>
        prev.map((p) => (p._id === id ? { ...p, status: newStatus } : p))
      );
    } catch {
      setMessage({ type: 'error', text: 'Failed to update project status.' });
    }
  };

  const handleGenerateRisk = async (p) => {
    setSelectedProjectForRisk(p);
    setRagLoading(true);
    setRiskSummary('');
    try {
      const res = await api.post('/api/rag/project-summary', {
        project_id: p._id,
        project_name: p.project,
        company: p.company,
        prob_statement: p.prob_statement,
        requirements: p.requirements,
        members: (p.members || []).map((m) => (typeof m === 'string' ? m : m.name)),
        status: p.status,
      });
      setRiskSummary(res.data.summary || 'No summary returned.');
    } catch {
      setRiskSummary(
        'The RAG analysis service is unavailable. Verify that the Python RAG service is running and retry.'
      );
    } finally {
      setRagLoading(false);
    }
  };

  const filteredProjects = projects.filter((p) => {
    const matchesStatus = statusFilter === 'All' || p.status === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return matchesStatus;
    const haystack = [p.project, p.company, p.tl].filter(Boolean).join(' ').toLowerCase();
    return matchesStatus && haystack.includes(q);
  });

  return (
    <AdminLayout
      topbarTitle="Project Directory"
      topbarRight={
        <span className="role-pill tabular-nums">
          {projects.length} {projects.length === 1 ? 'project' : 'projects'}
        </span>
      }
    >
      <div className="page-header">
        <div>
          <h1 className="page-title">Projects</h1>
          <p className="page-subtitle">
            Manage delivery status, run AI risk reviews, and oversee staffed teams.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => navigate('/create-project')}
        >
          <IconPlus size={15} />
          <span>New project</span>
        </button>
      </div>

      {message && (
        <div
          className={`alert ${message.type === 'success' ? 'alert-success' : 'alert-error'}`}
          role="status"
        >
          {message.type === 'success' ? <IconCheckCircle size={16} /> : <IconAlert size={16} />}
          <span>{message.text}</span>
        </div>
      )}

      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <IconFolder size={16} />
            <span>All projects</span>
            <span className="panel-meta tabular-nums">({filteredProjects.length})</span>
          </h2>

          <div className="toolbar-row">
            <div className="search-field">
              <span className="search-icon">
                <IconSearch size={14} />
              </span>
              <input
                type="search"
                className="form-input"
                placeholder="Search project, client, or lead..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search projects"
              />
            </div>

            <select
              className="form-select filter-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
            >
              <option value="All">All statuses</option>
              <option value="Active">Active</option>
              <option value="On Hold">On Hold</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="loading">
            <div className="spinner" />
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">
              <IconFolder size={20} />
            </div>
            <p>
              {projects.length === 0
                ? 'No projects found. Create a project to get started.'
                : 'No projects match the current search or status filter.'}
            </p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Client</th>
                  <th>Team Lead</th>
                  <th>Team size</th>
                  <th>Deadline</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredProjects.map((p) => (
                  <tr key={p._id}>
                    <td style={{ fontWeight: 600 }}>{p.project}</td>
                    <td>{p.company}</td>
                    <td>{p.tl}</td>
                    <td>
                      <span className="badge badge-neutral tabular-nums">
                        {p.members?.length || 0} members
                      </span>
                    </td>
                    <td className="tabular-nums">{p.period_alloted || '—'}</td>
                    <td>
                      <select
                        className="form-select inline-status-select"
                        value={p.status}
                        onChange={(e) => handleStatusChange(p._id, e.target.value)}
                        aria-label={`Status for ${p.project}`}
                      >
                        <option>Active</option>
                        <option>On Hold</option>
                        <option>Completed</option>
                        <option>Cancelled</option>
                      </select>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => navigate(`/projects/${p._id}`)}
                        >
                          View
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleGenerateRisk(p)}
                          title="Generate Risk Analysis"
                        >
                          <IconSpark size={14} />
                          <span>Risk brief</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => setDeleteTarget(p)}
                          title="Delete Project"
                          aria-label={`Delete ${p.project}`}
                        >
                          <IconTrash size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Risk Analysis Modal */}
      {selectedProjectForRisk && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="risk-modal-title"
        >
          <div className="modal-panel panel-intel">
            <div className="modal-header">
              <div className="modal-title-group">
                <span className="intel-tag">
                  <IconSpark size={13} />
                  <span>RAG Risk Brief</span>
                </span>
                <h2 id="risk-modal-title" className="modal-title">
                  {selectedProjectForRisk.project}
                </h2>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setSelectedProjectForRisk(null)}
                aria-label="Close risk brief"
              >
                <IconClose size={16} />
              </button>
            </div>

            <div style={{ marginTop: '12px', minHeight: '96px' }}>
              {ragLoading ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', color: 'var(--ink-secondary)', padding: '16px 0' }}>
                  <div className="spinner" />
                  <span>Evaluating project risks via RAG engine...</span>
                </div>
              ) : (
                <MarkdownText text={riskSummary} className="risk-prose" />
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete project"
        description={
          deleteTarget
            ? `Delete project "${deleteTarget.project}"? This removes the project record and team assignments.`
            : ''
        }
        confirmLabel="Delete project"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
        busy={deleting}
      />
    </AdminLayout>
  );
}
