import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import AdminLayout from '../components/AdminLayout';
import MarkdownText from '../components/MarkdownText';
import api from '../services/api';
import {
  IconAlert,
  IconArrowLeft,
  IconSend,
  IconSpark,
  IconUsers,
} from '../components/Icons';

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

export default function AdminProjectDetail() {
  const { id } = useParams();
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatContainerRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    async function fetchProject() {
      setLoading(true);
      setLoadError('');
      try {
        const res = await api.get(`/api/projects/${id}`);
        if (cancelled) return;
        setProject(res.data);
        setMessages([
          {
            role: 'ai',
            text: `Ready to analyze “${res.data.project}”. Ask who is assigned, responsibilities (from assignment data), status, risks, or a summary. Answers are scoped to this project only.`,
          },
        ]);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err.response?.data?.message || 'Failed to load project.');
          setProject(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchProject();
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages]);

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
      let text = data.response || 'No response returned.';
      const hasChart = data.type === 'chart' || data.type === 'mixed' || data.chart;
      if (hasChart) {
        text += '\n\n(Chart visualizations are available in the Team Lead project view; here you can review the full text analysis above.)';
      }
      setMessages((prev) => [
        ...prev,
        {
          role: 'ai',
          text,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'ai',
          text: 'The AI analyst service is temporarily unavailable. Verify the RAG service is running and try again.',
        },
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
      <AdminLayout topbarTitle="Project details">
        <div className="loading">
          <div className="spinner" />
        </div>
      </AdminLayout>
    );
  }

  if (loadError) {
    return (
      <AdminLayout topbarTitle="Project details">
        <div className="page-header">
          <div>
            <h1 className="page-title">Project details</h1>
            <p className="page-subtitle">Unable to load this project.</p>
          </div>
        </div>
        <div className="alert alert-error" role="status">
          <IconAlert size={16} />
          <span>{loadError}</span>
        </div>
        <div style={{ marginTop: 16 }}>
          <Link className="btn btn-secondary btn-sm" to="/projects">
            <IconArrowLeft size={14} />
            <span>Back to projects</span>
          </Link>
        </div>
      </AdminLayout>
    );
  }

  if (!project) return null;

  const teamMembers = getTeamMembers(project);
  const memberCount = teamMembers.length;

  return (
    <AdminLayout
      topbarTitle="Project details"
      topbarRight={
        <span className="role-pill tabular-nums">
          {memberCount} {memberCount === 1 ? 'member' : 'members'}
        </span>
      }
    >
      <div style={{ marginBottom: 16 }}>
        <Link className="btn btn-secondary btn-sm" to="/projects" style={{ width: 'fit-content' }}>
          <IconArrowLeft size={14} />
          <span>Back to projects</span>
        </Link>
      </div>

      <div className="page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <h1 className="page-title">{project.project}</h1>
            <span className={`badge ${getStatusBadge(project.status)}`}>{project.status}</span>
          </div>
          <p className="page-subtitle">{project.company}</p>
        </div>
      </div>

      <div className="detail-grid">
        <div className="detail-sidebar">
          <section className="panel">
            <div className="panel-header" style={{ marginBottom: 12 }}>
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
              <div className="spec-row">
                <span className="spec-key">Completion date</span>
                <span className="spec-val tabular-nums">{project.completion_date || '—'}</span>
              </div>
            </div>

            {project.prob_statement && (
              <div className="spec-section">
                <div className="spec-section-title">Problem statement</div>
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
            <div className="panel-header" style={{ marginBottom: 8 }}>
              <h2 className="panel-title">
                <IconUsers size={15} />
                <span>Team members ({memberCount})</span>
              </h2>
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
                <span>Project Analyst</span>
                <span className="intel-tag">RAG</span>
              </div>
              <p className="panel-meta" style={{ marginTop: 4 }}>
                Project-scoped assistant (RAG). Uses saved project details and assigned team members only for this project.
              </p>
            </div>
          </div>

          <div ref={chatContainerRef} className="analyst-feed">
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
              </div>
            ))}
            {chatLoading && (
              <div className="msg-bubble msg-bubble-ai" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <div className="spinner spinner-sm" />
                <span style={{ color: 'var(--ink-secondary)' }}>Analyzing project data...</span>
              </div>
            )}
          </div>

          {messages.length <= 1 && (
            <div className="prompt-chips">
              {suggestedQuestions.map((q) => (
                <button key={q} type="button" className="prompt-chip" onClick={() => setQuestion(q)}>
                  {q}
                </button>
              ))}
            </div>
          )}

          <div className="analyst-composer">
            <input
              className="form-input"
              type="text"
              placeholder="Ask about this project..."
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={chatLoading}
            />
            <button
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
    </AdminLayout>
  );
}