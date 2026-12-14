import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import Navbar from '../components/Navbar';
import { IconCheckCircle, IconFlag, IconFolder, IconSpark } from '../components/Icons';

function getStatusBadge(status) {
  const map = {
    Active: 'badge-success',
    Completed: 'badge-info',
    'On Hold': 'badge-warning',
    Cancelled: 'badge-danger',
  };
  return map[status] || 'badge-info';
}

export default function Dashboard() {
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState([
    {
      role: 'ai',
      text: 'Select an assigned project and run a risk analysis to inspect staffing gaps, schedule pressure, and mitigation steps.',
    },
  ]);
  const [ragLoading, setRagLoading] = useState(false);
  const chatContainerRef = useRef(null);
  const navigate = useNavigate();

  const user = JSON.parse(localStorage.getItem('user') || '{}');

  useEffect(() => {
    fetchProjects();
  }, []);

  const fetchProjects = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/api/projects/user/${user.id}`);
      const list = res.data || [];
      setProjects(list);
      if (list.length > 0) {
        setSelectedProjectId(list[0]._id);
      }
    } catch {
      setProjects([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages]);

  const fetchRagSummary = async () => {
    if (!projects.length) return;
    setRagLoading(true);
    const p = projects.find((item) => item._id === selectedProjectId) || projects[0];

    setMessages((prev) => [
      ...prev,
      { role: 'user', text: `Generate risk analysis for ${p.project}` },
    ]);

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
      setMessages((prev) => [
        ...prev,
        { role: 'ai', text: res.data.summary || 'No summary returned for this project.' },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'ai',
          text: 'The RAG analysis service is unavailable. Verify that the Python RAG service is running and try again.',
        },
      ]);
    } finally {
      setRagLoading(false);
    }
  };

  return (
    <div className="page-wrapper">
      <Navbar />

      <main className="main-content">
        <div className="page-header">
          <div>
            <h1 className="page-title">Assigned Projects</h1>
            <p className="page-subtitle">
              Track project timelines, inspect member rosters, and evaluate delivery risks.
            </p>
          </div>
        </div>

        {/* KPI Strip */}
        <section className="stats-grid" aria-label="Project summary">
          <div className="stat-card">
            <div>
              <div className="stat-label">Total projects</div>
              <div className="stat-value">{projects.length}</div>
            </div>
            <span className="stat-icon-box">
              <IconFolder size={17} />
            </span>
          </div>

          <div className="stat-card">
            <div>
              <div className="stat-label">Active</div>
              <div className="stat-value">
                {projects.filter((p) => p.status === 'Active').length}
              </div>
            </div>
            <span className="stat-icon-box">
              <IconCheckCircle size={17} />
            </span>
          </div>

          <div className="stat-card">
            <div>
              <div className="stat-label">Completed</div>
              <div className="stat-value">
                {projects.filter((p) => p.status === 'Completed').length}
              </div>
            </div>
            <span className="stat-icon-box">
              <IconFlag size={17} />
            </span>
          </div>
        </section>

        {/* Projects Table */}
        <section className="panel" style={{ marginBottom: '20px' }}>
          <div className="panel-header">
            <h2 className="panel-title">Project roster</h2>
            <span className="panel-meta tabular-nums">{projects.length} assigned</span>
          </div>

          {loading ? (
            <div className="loading" aria-label="Loading projects">
              <div className="spinner" />
            </div>
          ) : projects.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">
                <IconFolder size={20} />
              </div>
              <p>No projects are assigned to your account yet.</p>
            </div>
          ) : (
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Project</th>
                    <th>Client</th>
                    <th>Team Lead</th>
                    <th>Assigned</th>
                    <th>Completion</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {projects.map((p) => (
                    <tr key={p._id}>
                      <td style={{ fontWeight: 600 }}>{p.project}</td>
                      <td>{p.company}</td>
                      <td>{p.tl}</td>
                      <td className="tabular-nums">{p.assigned_date || '—'}</td>
                      <td className="tabular-nums">{p.completion_date || '—'}</td>
                      <td>
                        <span className={`badge ${getStatusBadge(p.status)}`}>{p.status}</span>
                      </td>
                      <td>
                        <button
                          id={`view-project-${p._id}`}
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => navigate(`/project/${p._id}`)}
                        >
                          Open workspace
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* RAG Risk Panel */}
        <section className="panel panel-intel">
          <div className="panel-header">
            <div className="panel-title">
              <IconSpark size={16} />
              <span>Project Risk Brief</span>
              <span className="intel-tag">RAG Analyst</span>
            </div>
            {projects.length > 1 && (
              <div style={{ minWidth: '220px' }}>
                <select
                  aria-label="Select project for risk analysis"
                  className="form-select"
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  style={{ padding: '6px 10px', fontSize: '13px' }}
                >
                  {projects.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.project}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div id="dashboard-chat-container" ref={chatContainerRef} className="analyst-feed analyst-feed-compact">
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`msg-bubble ${msg.role === 'user' ? 'msg-bubble-user' : 'msg-bubble-ai'}`}
              >
                <div className="msg-text">{msg.text}</div>
              </div>
            ))}
            {ragLoading && (
              <div className="msg-bubble msg-bubble-ai" style={{ flexDirection: 'row', alignItems: 'center' }}>
                <div className="spinner spinner-sm" />
                <span style={{ color: 'var(--ink-secondary)' }}>Analyzing project context...</span>
              </div>
            )}
          </div>

          <div className="analyst-toolbar">
            <span className="panel-meta">
              Synthesizes project requirements, roster skills, and current delivery status.
            </span>
            <button
              id="generate-rag-summary"
              type="button"
              className="btn btn-intel"
              onClick={fetchRagSummary}
              disabled={ragLoading || !projects.length}
            >
              <IconSpark size={15} />
              <span>{ragLoading ? 'Generating analysis...' : 'Generate risk analysis'}</span>
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
