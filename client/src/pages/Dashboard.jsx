import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';

function getStatusBadge(status) {
    const map = { Active: 'badge-success', Completed: 'badge-info', 'On Hold': 'badge-warning', Cancelled: 'badge-danger' };
    return map[status] || 'badge-info';
}

export default function Dashboard() {
    const [projects, setProjects] = useState([]);
    const [loading, setLoading] = useState(true);
    const [messages, setMessages] = useState([{
        role: 'ai',
        text: '👋 Hi team lead! Click the button below to generate an AI-powered risk analysis for your assigned project.'
    }]);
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
            setProjects(res.data);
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
        const p = projects[0];

        setMessages(prev => [...prev, { role: 'user', text: `Please generate a risk analysis for ${p.project}` }]);

        try {
            const res = await api.post('/api/rag/project-summary', {
                project_id: p._id,
                project_name: p.project,
                company: p.company,
                prob_statement: p.prob_statement,
                requirements: p.requirements,
                members: (p.members || []).map(m => typeof m === 'string' ? m : m.name),
                status: p.status
            });
            setMessages(prev => [...prev, { role: 'ai', text: res.data.summary || 'No summary available.' }]);
        } catch {
            setMessages(prev => [...prev, { role: 'ai', text: '⚠️ RAG service is currently unavailable. Please ensure the Python service is running.' }]);
        } finally {
            setRagLoading(false);
        }
    };

    const handleLogout = () => {
        localStorage.clear();
        navigate('/');
    };

    return (
        <div className="page-wrapper">
            <nav className="navbar">
                <a className="navbar-brand" href="/dashboard">
                    <div className="brand-icon">🏢</div>
                    WorkforceOS
                </a>
                <div className="navbar-actions">
                    <div className="navbar-user">
                        <div className="avatar">{user.username?.[0]?.toUpperCase() || 'U'}</div>
                        <span>{user.username}</span>
                    </div>
                    <button id="logout-btn" className="btn btn-secondary btn-sm" onClick={handleLogout}>
                        🚪 Logout
                    </button>
                </div>
            </nav>

            <div className="main-content">
                <div className="page-header">
                    <h1 className="page-title">Team Lead Dashboard</h1>
                    <p className="page-subtitle">Manage your assigned projects and team allocations</p>
                </div>

                {/* Stats */}
                <div className="stats-grid">
                    <div className="stat-card">
                        <div className="stat-icon" style={{ background: 'rgba(99,102,241,0.15)' }}>📁</div>
                        <div className="stat-info">
                            <div className="stat-value">{projects.length}</div>
                            <div className="stat-label">Total Projects</div>
                        </div>
                    </div>
                    <div className="stat-card">
                        <div className="stat-icon" style={{ background: 'rgba(16,185,129,0.15)' }}>✅</div>
                        <div className="stat-info">
                            <div className="stat-value">{projects.filter(p => p.status === 'Active').length}</div>
                            <div className="stat-label">Active</div>
                        </div>
                    </div>
                    <div className="stat-card">
                        <div className="stat-icon" style={{ background: 'rgba(59,130,246,0.15)' }}>🏁</div>
                        <div className="stat-info">
                            <div className="stat-value">{projects.filter(p => p.status === 'Completed').length}</div>
                            <div className="stat-label">Completed</div>
                        </div>
                    </div>
                </div>

                {/* Projects Table */}
                <div className="card" style={{ marginBottom: '24px' }}>
                    <div className="card-title">📋 Assigned Projects</div>
                    {loading ? (
                        <div className="loading"><div className="spinner"></div></div>
                    ) : projects.length === 0 ? (
                        <div className="empty-state">
                            <div className="empty-icon">📂</div>
                            <p>No projects assigned to you yet.</p>
                        </div>
                    ) : (
                        <div className="table-wrapper">
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>Project Name</th>
                                        <th>Company</th>
                                        <th>Team Lead</th>
                                        <th>Assigned Date</th>
                                        <th>Completion Date</th>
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
                                            <td>{p.assigned_date || '—'}</td>
                                            <td>{p.completion_date || '—'}</td>
                                            <td><span className={`badge ${getStatusBadge(p.status)}`}>{p.status}</span></td>
                                            <td>
                                                <button
                                                    id={`view-project-${p._id}`}
                                                    className="btn btn-primary btn-sm"
                                                    onClick={() => navigate(`/project/${p._id}`)}
                                                >
                                                    👁 View Details
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {/* RAG Risk Panel as Chat Box */}
                <div className="card animate-in" style={{ display: 'flex', flexDirection: 'column', height: '400px', position: 'relative' }}>
                    <div className="card-title">🤖 AI Project Risk Analysis</div>
                    
                    {/* Chat Container */}
                    <div id="dashboard-chat-container" ref={chatContainerRef} style={{ 
                        flex: 1,
                        overflowY: 'auto', 
                        display: 'flex', 
                        flexDirection: 'column', 
                        gap: '12px', 
                        padding: '12px',
                        background: 'rgba(0,0,0,0.1)',
                        borderRadius: '8px',
                        marginBottom: '12px',
                        marginTop: '12px'
                    }}>
                        {messages.map((msg, i) => (
                            <div key={i} style={{
                                maxWidth: '90%',
                                alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
                                background: msg.role === 'user' ? 'var(--accent)' : 'var(--bg-secondary)',
                                color: msg.role === 'user' ? '#fff' : 'var(--text-primary)',
                                padding: '12px 16px',
                                borderRadius: msg.role === 'user' ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                                fontSize: '13px',
                                lineHeight: '1.5',
                                boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
                            }}>
                                <div style={{ whiteSpace: 'pre-wrap' }}>{msg.text}</div>
                            </div>
                        ))}
                        {ragLoading && (
                            <div style={{
                                alignSelf: 'flex-start', background: 'var(--bg-secondary)',
                                padding: '10px 14px', borderRadius: '16px 16px 16px 4px',
                                fontSize: '13px', color: 'var(--text-muted)',
                                display: 'flex', alignItems: 'center', gap: 8
                            }}>
                                <div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }}></div>
                                Analyzing project risks...
                            </div>
                        )}
                    </div>

                    <div style={{ marginTop: 'auto', display: 'flex', borderTop: '1px solid var(--border)', paddingTop: '12px', justifyContent: 'center' }}>
                        <button
                            id="generate-rag-summary"
                            className="btn btn-secondary btn-full"
                            style={{ maxWidth: '300px' }}
                            onClick={fetchRagSummary}
                            disabled={ragLoading || !projects.length}
                        >
                            {ragLoading ? '⏳ Generating Risk Analysis...' : '🔍 Generate Risk Analysis'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
