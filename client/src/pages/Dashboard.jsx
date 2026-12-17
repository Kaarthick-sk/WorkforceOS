import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import Navbar from '../components/Navbar';
import ChartRenderer from '../components/ChartRenderer';
import MarkdownText from '../components/MarkdownText';
import { IconCheckCircle, IconFlag, IconFolder, IconSend, IconSpark } from '../components/Icons';

function getStatusBadge(status) {
  const map = {
    Active: 'badge-success',
    Completed: 'badge-info',
    'On Hold': 'badge-warning',
    Cancelled: 'badge-danger',
  };
  return map[status] || 'badge-info';
}

const suggestedQuestions = [
  'How many active projects do I have?',
  'List all my projects.',
  'Which project has the highest risk?',
  'Summarize the risks across all my projects.',
  'Compare the risk levels of my projects.',
  'Which projects have pending requirements?',
];

export default function Dashboard() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState([
    {
      role: 'ai',
      text: 'Ask me about your assigned projects: counts, active work, risk summaries, comparisons, or an individual project brief.',
    },
  ]);
  const [question, setQuestion] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatContainerRef = useRef(null);
  const navigate = useNavigate();

  const user = JSON.parse(localStorage.getItem('user') || '{}');

  useEffect(() => {
    fetchProjects();
  }, []);

  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages]);

  const fetchProjects = async () => {
    if (!user.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api.get(`/api/projects/user/${user.id}`);
      setProjects(Array.isArray(res.data) ? res.data : []);
    } catch {
      setProjects([]);
    } finally {
      setLoading(false);
    }
  };

  const handleAsk = async () => {
    const userQuestion = question.trim();
    if (!userQuestion || chatLoading) return;

    setMessages((prev) => [...prev, { role: 'user', text: userQuestion }]);
    setQuestion('');
    setChatLoading(true);

    try {
      // No project_id: the API derives the project set from the authenticated TL.
      const res = await api.post('/api/rag/analyze-project', {
        workspace: true,
        question: userQuestion,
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

  return (
    <div className="page-wrapper">
      <Navbar />

      <main className="main-content">
        <div className="page-header">
          <div>
            <h1 className="page-title">Assigned Projects</h1>
            <p className="page-subtitle">
              Track project timelines, inspect member rosters, and evaluate delivery risks across your workspace.
            </p>
          </div>
        </div>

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

        <section className="panel panel-intel analyst-panel">
          <div className="panel-header">
            <div>
              <div className="panel-title">
                <IconSpark size={16} />
                <span>TL Workspace Assistant</span>
                <span className="intel-tag">Workspace</span>
              </div>
              <p className="panel-meta" style={{ marginTop: '4px' }}>
                Answers are drawn only from projects assigned to your Team Lead account.
              </p>
            </div>
          </div>

          <div id="dashboard-chat-container" ref={chatContainerRef} className="analyst-feed">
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
                <span style={{ color: 'var(--ink-secondary)' }}>Analyzing your workspace…</span>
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
              id="workspace-question-input"
              className="form-input"
              type="text"
              placeholder="Ask about your assigned projects…"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={chatLoading}
            />
            <button
              id="send-workspace-question"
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
      </main>
    </div>
  );
}
