import { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api from '../services/api';
import ChartRenderer from '../components/ChartRenderer';
import Navbar from '../components/Navbar';
import MarkdownText from '../components/MarkdownText';
import { IconArrowLeft, IconSend, IconSliders, IconSpark, IconUsers } from '../components/Icons';

function getStatusBadge(status) {
  const map = {
    Active: 'badge-success',
    Completed: 'badge-info',
    'On Hold': 'badge-warning',
    Cancelled: 'badge-danger',
  };
  return map[status] || 'badge-info';
}

function formatDate(value) {
  if (!value) return '—';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function commitmentLabel(c) {
  if (c === 'full') return 'Full-time';
  if (c === 'partial') return 'Partial';
  if (c === 'very_less') return 'Very low';
  return c || '—';
}

function getTeamMembers(project) {
  const source = Array.isArray(project?.teamMembers) && project.teamMembers.length > 0
    ? project.teamMembers
    : project?.members || [];
  return source
    .map((m) => {
      const raw = typeof m === 'string' ? { name: m } : (m || {});
      if (!raw.name) return null;
      return {
        name: raw.name,
        role: raw.role || 'member',
        designation: raw.designation || '',
        commitment: raw.commitment || '',
        priority: raw.priority == null ? null : raw.priority,
      };
    })
    .filter(Boolean);
}

export default function ProjectDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatContainerRef = useRef(null);

  useEffect(() => {
    fetchProject();
  }, [id]);

  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages]);

  const fetchProject = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await api.get(`/api/projects/${id}`);
      setProject(res.data);
      setMessages([
        {
          role: 'ai',
          text: `Ready to analyze “${res.data.project}”. Ask who is assigned, responsibilities, current status, risks, or a summary of available project information. Answers are scoped to this project only.`,
        },
      ]);
    } catch (err) {
      const msg = err.response?.data?.message || 'Unable to load this project. Please return to the dashboard and try again.';
      setLoadError(msg);
      setProject(null);
    } finally {
      setLoading(false);
    }
  };

  const handleAsk = async () => {
    if (!question.trim() || !project) return;
    const userQ = question.trim();
    const teamMembers = getTeamMembers(project);
    setMessages((prev) => [...prev, { role: 'user', text: userQ }]);
    setQuestion('');
    setChatLoading(true);
    try {
      const res = await api.post('/api/rag/analyze-project', {
        project_id: project._id,
        project_name: project.project,
        company: project.company,
        prob_statement: project.prob_statement,
        requirements: project.requirements,
        members: teamMembers.map((m) => m.name),
        member_details: teamMembers,
        status: project.status,
        deadline: project.period_alloted,
        assigned_date: project.assigned_date,
        created_at: project.createdAt,
        question: userQ,
      });

      const data = res.data;
      setMessages((prev) => [
        ...prev,
        {
          role: 'ai',
          text: data.response || 'No response returned.',
          type: data.type || 'text',
          chart:
            data.chart ||
            (data.type === 'chart'
              ? { chartType: data.chartType, data: data.data, title: data.title }
              : null),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'ai', text: 'The AI analyst service is temporarily unavailable. Verify the RAG service is running and try again.' },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleAsk();
    }
  };

  const suggestedQuestions = [
    'Who is working on this project?',
    'What are the responsibilities of each employee?',
    'What is the current project status?',
    'What are the identified project risks?',
    'Summarize the available project information.',
    'Which areas need attention?',
  ];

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

  if (loadError) {
    return (
      <div className="page-wrapper">
        <Navbar />
        <main className="main-content">
          <Link className="back-link" to="/dashboard">
            <IconArrowLeft size={15} />
            <span>Back to projects</span>
          </Link>
          <div className="page-header">
            <div>
              <h1 className="page-title">Project details</h1>
              <p className="page-subtitle">Unable to load this project.</p>
            </div>
          </div>
          <div className="alert alert-error" role="status">
            {loadError}
          </div>
        </main>
      </div>
    );
  }

  if (!project) return null;

  const teamMembers = getTeamMembers(project);
  const memberCount = teamMembers.length;

  return (
    <div className="page-wrapper">
      <Navbar />

      <main className="main-content">
        <Link className="back-link" to="/dashboard">
          <IconArrowLeft size={15} />
          <span>Back to projects</span>
        </Link>

        <div className="page-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <h1 className="page-title">{project.project}</h1>
              <span className={`badge ${getStatusBadge(project.status)}`}>{project.status}</span>
            </div>
            <p className="page-subtitle">{project.company}</p>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate(`/project/${id}/allocation`)}
          >
            <IconSliders size={15} />
            <span>Manage allocation</span>
          </button>
        </div>

        <div className="detail-grid">
          <div className="detail-sidebar">
            <section className="panel">
              <div className="panel-header" style={{ marginBottom: '12px' }}>
                <h2 className="panel-title">Project details</h2>
              </div>

              <div className="spec-list">
                <div className="spec-row">
                  <span className="spec-key">Client</span>
                  <span className="spec-val">{project.company || '—'}</span>
                </div>
                <div className="spec-row">
                  <span className="spec-key">Team Lead</span>
                  <span className="spec-val">{project.tl || '—'}</span>
                </div>
                <div className="spec-row">
                  <span className="spec-key">Status</span>
                  <span className="spec-val">{project.status || '—'}</span>
                </div>
                <div className="spec-row">
                  <span className="spec-key">Created</span>
                  <span className="spec-val tabular-nums">{formatDate(project.createdAt)}</span>
                </div>
                <div className="spec-row">
                  <span className="spec-key">Assigned date</span>
                  <span className="spec-val tabular-nums">{project.assigned_date || '—'}</span>
                </div>
                <div className="spec-row">
                  <span className="spec-key">Deadline / period</span>
                  <span className="spec-val tabular-nums">{project.period_alloted || '—'}</span>
                </div>
                {project.completion_date ? (
                  <div className="spec-row">
                    <span className="spec-key">Completion date</span>
                    <span className="spec-val tabular-nums">{project.completion_date}</span>
                  </div>
                ) : null}
              </div>

              {project.prob_statement && (
                <div className="spec-section">
                  <div className="spec-section-title">Project description</div>
                  <p className="spec-section-body">{project.prob_statement}</p>
                </div>
              )}

              {project.requirements && (
                <div className="spec-section">
                  <div className="spec-section-title">Requirements</div>
                  <p className="spec-section-body">{project.requirements}</p>
                </div>
              )}
            </section>

            <section className="panel">
              <div className="panel-header" style={{ marginBottom: '8px' }}>
                <h2 className="panel-title">
                  <IconUsers size={15} />
                  <span>Team members ({memberCount})</span>
                </h2>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => navigate(`/project/${id}/allocation`)}
                >
                  Edit
                </button>
              </div>

              {memberCount === 0 ? (
                <div className="empty-state" style={{ padding: '20px 16px' }}>
                  <p>No team members assigned to this project.</p>
                </div>
              ) : (
                <div className="roster-list">
                  {teamMembers.map((member, i) => {
                    const roleLabel = member.role === 'TL' ? 'Team Lead' : 'Team Member';
                    return (
                      <div key={`${member.name}-${i}`} className="roster-item">
                        <div className="roster-person">
                          <span className={`member-avatar ${member.role === 'TL' ? 'is-lead' : ''}`}>
                            {(member.name || '?').slice(0, 1).toUpperCase()}
                          </span>
                          <div>
                            <div style={{ fontSize: '13.5px', fontWeight: 500 }}>{member.name}</div>
                            <div style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
                              {roleLabel}
                              {member.designation ? ` · ${member.designation}` : ''}
                            </div>
                            {(member.commitment || member.priority != null) && (
                              <div style={{ fontSize: '11.5px', color: 'var(--ink-muted)' }}>
                                {member.commitment ? `Commitment: ${commitmentLabel(member.commitment)}` : ''}
                                {member.commitment && member.priority != null ? ' · ' : ''}
                                {member.priority != null ? `Priority: ${member.priority}` : ''}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          <section className="panel panel-intel analyst-panel">
            <div className="panel-header">
              <div>
                <div className="panel-title">
                  <IconSpark size={16} />
                  <span>Project AI Assistant</span>
                  <span className="intel-tag">Project-scoped</span>
                </div>
                <p className="panel-meta" style={{ marginTop: '4px' }}>
                  Answers use only this project’s saved details and assigned team context. Access is limited to users assigned to this project.
                </p>
              </div>
            </div>

            <div id="chat-container" ref={chatContainerRef} className="analyst-feed">
              {messages.map((msg, i) => (
                <div
                  key={i}
                  className={`msg-bubble ${msg.role === 'user' ? 'msg-bubble-user' : 'msg-bubble-ai'}`}
                >
                  {msg.text && (
                    msg.role === 'user'
                      ? <div className="msg-text msg-text-plain">{msg.text}</div>
                      : <MarkdownText text={msg.text} />
                  )}
                  {(msg.type === 'chart' || msg.type === 'mixed') && msg.chart && (
                    <ChartRenderer
                      chartType={msg.chart.chartType}
                      data={msg.chart.data}
                      title={msg.chart.title}
                    />
                  )}
                </div>
              ))}

              {chatLoading && (
                <div className="msg-bubble msg-bubble-ai" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <div className="spinner spinner-sm" />
                  <span style={{ color: 'var(--ink-secondary)' }}>Analyzing this project…</span>
                </div>
              )}
            </div>

            {messages.length <= 1 && (
              <div className="prompt-chips">
                {suggestedQuestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    className="prompt-chip"
                    onClick={() => setQuestion(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            <div className="analyst-composer">
              <input
                id="project-question-input"
                className="form-input"
                type="text"
                placeholder="Ask about this project (scoped to this project only)…"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={chatLoading}
              />
              <button
                id="send-question-btn"
                type="button"
                className="btn btn-intel"
                onClick={handleAsk}
                disabled={chatLoading || !question.trim()}
                aria-label="Send question"
              >
                <IconSend size={15} />
                <span>Ask</span>
              </button>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
