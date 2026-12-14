import { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api from '../services/api';
import ChartRenderer from '../components/ChartRenderer';
import Navbar from '../components/Navbar';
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

export default function ProjectDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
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
    try {
      const res = await api.get(`/api/projects/${id}`);
      setProject(res.data);
      setMessages([
        {
          role: 'ai',
          text: `Ready to analyze ${res.data.project}. Ask about delivery risks, team composition, workload distribution, or recommended adjustments.`,
        },
      ]);
    } catch {
      navigate('/dashboard');
    } finally {
      setLoading(false);
    }
  };

  const handleAsk = async () => {
    if (!question.trim() || !project) return;
    const userQ = question.trim();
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
        members: (project.members || []).map((m) => (typeof m === 'string' ? m : m.name)),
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
        { role: 'ai', text: 'The AI analyst service is temporarily unavailable. Try again shortly.' },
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
    'What are the main delivery risks?',
    'How is the team performing?',
    'What allocation changes do you recommend?',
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

  if (!project) return null;

  const memberCount = project.members?.length || 0;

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
          {/* Left Column: Brief & Roster */}
          <div className="detail-sidebar">
            <section className="panel">
              <div className="panel-header" style={{ marginBottom: '12px' }}>
                <h2 className="panel-title">Project details</h2>
              </div>

              <div className="spec-list">
                <div className="spec-row">
                  <span className="spec-key">Client</span>
                  <span className="spec-val">{project.company}</span>
                </div>
                <div className="spec-row">
                  <span className="spec-key">Team Lead</span>
                  <span className="spec-val">{project.tl}</span>
                </div>
                <div className="spec-row">
                  <span className="spec-key">Deadline</span>
                  <span className="spec-val tabular-nums">{project.period_alloted || '—'}</span>
                </div>
                <div className="spec-row">
                  <span className="spec-key">Assigned date</span>
                  <span className="spec-val tabular-nums">{project.assigned_date || '—'}</span>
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
                  <div className="spec-section-title">Technical requirements</div>
                  <p className="spec-section-body">{project.requirements}</p>
                </div>
              )}
            </section>

            <section className="panel">
              <div className="panel-header" style={{ marginBottom: '8px' }}>
                <h2 className="panel-title">
                  <IconUsers size={15} />
                  <span>Team ({memberCount})</span>
                </h2>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => navigate(`/project/${id}/allocation`)}
                >
                  Edit
                </button>
              </div>

              <div className="roster-list">
                {project.members?.map((m, i) => (
                  <div key={i} className="roster-item">
                    <div className="roster-person">
                      <span className={`member-avatar ${m.role === 'TL' ? 'is-lead' : ''}`}>
                        {m.name?.[0]?.toUpperCase()}
                      </span>
                      <div>
                        <div style={{ fontSize: '13.5px', fontWeight: 500 }}>{m.name}</div>
                        <div style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
                          {m.role === 'TL' ? 'Team Lead' : 'Team Member'}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Right Column: RAG Analyst Workbench */}
          <section className="panel panel-intel analyst-panel">
            <div className="panel-header">
              <div>
                <div className="panel-title">
                  <IconSpark size={16} />
                  <span>Project Analyst</span>
                  <span className="intel-tag">RAG Context</span>
                </div>
                <p className="panel-meta" style={{ marginTop: '4px' }}>
                  Ask about delivery bottlenecks, skill coverage, or allocation recommendations.
                </p>
              </div>
            </div>

            <div id="chat-container" ref={chatContainerRef} className="analyst-feed">
              {messages.map((msg, i) => (
                <div
                  key={i}
                  className={`msg-bubble ${msg.role === 'user' ? 'msg-bubble-user' : 'msg-bubble-ai'}`}
                >
                  {msg.text && <div className="msg-text">{msg.text}</div>}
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
                <div className="msg-bubble msg-bubble-ai" style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <div className="spinner spinner-sm" />
                  <span style={{ color: 'var(--ink-secondary)' }}>Analyzing project data...</span>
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
                placeholder="Ask a question about this project..."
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
