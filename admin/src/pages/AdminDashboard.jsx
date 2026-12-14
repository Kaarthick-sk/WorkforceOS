import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminLayout from '../components/AdminLayout';
import api from '../services/api';
import {
  IconCheckCircle,
  IconFlag,
  IconFolder,
  IconPlus,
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

export default function AdminDashboard() {
  const [employees, setEmployees] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    setLoading(true);
    try {
      const [empRes, projRes] = await Promise.all([
        api.get('/api/employees'),
        api.get('/api/projects'),
      ]);
      setEmployees(empRes.data || []);
      setProjects(projRes.data || []);
    } catch {
      setEmployees([]);
      setProjects([]);
    } finally {
      setLoading(false);
    }
  };

  const totalProjects = projects.length;
  const activeCount = projects.filter((p) => p.status === 'Active').length;
  const completedCount = projects.filter((p) => p.status === 'Completed').length;
  const onHoldCount = projects.filter((p) => p.status === 'On Hold').length;
  const cancelledCount = projects.filter((p) => p.status === 'Cancelled').length;

  const totalEmployees = employees.length;
  const availCount = employees.filter((e) => e.availability === 'Available').length;
  const busyCount = employees.filter((e) => e.availability === 'Busy').length;
  const leaveCount = employees.filter((e) => e.availability === 'On Leave').length;

  const pct = (count, total) => (total > 0 ? `${(count / total) * 100}%` : '0%');
  const recentProjects = projects.slice(0, 5);

  return (
    <AdminLayout
      topbarTitle="Dashboard Overview"
      topbarRight={<span className="role-pill">Project Manager</span>}
    >
      <div className="page-header">
        <div>
          <h1 className="page-title">Portfolio Overview</h1>
          <p className="page-subtitle">
            Track staffing capacity, active deliveries, and recent project assignments.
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

      {/* KPI Strip */}
      <section className="stats-grid" aria-label="Portfolio metrics">
        <div className="stat-card">
          <div>
            <div className="stat-label">Total employees</div>
            <div className="stat-value">{totalEmployees}</div>
          </div>
          <span className="stat-icon-box">
            <IconUsers size={17} />
          </span>
        </div>

        <div className="stat-card">
          <div>
            <div className="stat-label">Total projects</div>
            <div className="stat-value">{totalProjects}</div>
          </div>
          <span className="stat-icon-box">
            <IconFolder size={17} />
          </span>
        </div>

        <div className="stat-card">
          <div>
            <div className="stat-label">Active projects</div>
            <div className="stat-value">{activeCount}</div>
          </div>
          <span className="stat-icon-box">
            <IconCheckCircle size={17} />
          </span>
        </div>

        <div className="stat-card">
          <div>
            <div className="stat-label">Completed</div>
            <div className="stat-value">{completedCount}</div>
          </div>
          <span className="stat-icon-box">
            <IconFlag size={17} />
          </span>
        </div>
      </section>

      {/* Distribution Visuals */}
      <section className="grid-2" aria-label="Capacity and portfolio breakdowns">
        <div className="panel">
          <div className="panel-header" style={{ marginBottom: '4px' }}>
            <h2 className="panel-title">Project status distribution</h2>
            <span className="panel-meta tabular-nums">{totalProjects} total</span>
          </div>
          <div className="dist-bar" role="img" aria-label="Project status breakdown">
            <div className="dist-seg" style={{ width: pct(activeCount, totalProjects), background: '#22c55e' }} />
            <div className="dist-seg" style={{ width: pct(completedCount, totalProjects), background: '#3b82f6' }} />
            <div className="dist-seg" style={{ width: pct(onHoldCount, totalProjects), background: '#f59e0b' }} />
            <div className="dist-seg" style={{ width: pct(cancelledCount, totalProjects), background: '#ef4444' }} />
          </div>
          <div className="dist-legend">
            <span className="dist-legend-item">
              <span className="dist-swatch" style={{ background: '#22c55e' }} />
              Active ({activeCount})
            </span>
            <span className="dist-legend-item">
              <span className="dist-swatch" style={{ background: '#3b82f6' }} />
              Completed ({completedCount})
            </span>
            <span className="dist-legend-item">
              <span className="dist-swatch" style={{ background: '#f59e0b' }} />
              On Hold ({onHoldCount})
            </span>
            <span className="dist-legend-item">
              <span className="dist-swatch" style={{ background: '#ef4444' }} />
              Cancelled ({cancelledCount})
            </span>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header" style={{ marginBottom: '4px' }}>
            <h2 className="panel-title">Workforce availability</h2>
            <span className="panel-meta tabular-nums">{totalEmployees} total</span>
          </div>
          <div className="dist-bar" role="img" aria-label="Workforce availability breakdown">
            <div className="dist-seg" style={{ width: pct(availCount, totalEmployees), background: '#14b8a6' }} />
            <div className="dist-seg" style={{ width: pct(busyCount, totalEmployees), background: '#f59e0b' }} />
            <div className="dist-seg" style={{ width: pct(leaveCount, totalEmployees), background: '#64748b' }} />
          </div>
          <div className="dist-legend">
            <span className="dist-legend-item">
              <span className="dist-swatch" style={{ background: '#14b8a6' }} />
              Available ({availCount})
            </span>
            <span className="dist-legend-item">
              <span className="dist-swatch" style={{ background: '#f59e0b' }} />
              Busy ({busyCount})
            </span>
            <span className="dist-legend-item">
              <span className="dist-swatch" style={{ background: '#64748b' }} />
              On Leave ({leaveCount})
            </span>
          </div>
        </div>
      </section>

      {/* Recent Projects */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Recent projects</h2>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => navigate('/projects')}
          >
            View all projects
          </button>
        </div>

        {loading ? (
          <div className="loading">
            <div className="spinner" />
          </div>
        ) : recentProjects.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">
              <IconFolder size={20} />
            </div>
            <p>No projects created yet. Create a project to assemble your first team.</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Client</th>
                  <th>Team Lead</th>
                  <th>Members</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {recentProjects.map((p) => (
                  <tr key={p._id}>
                    <td style={{ fontWeight: 600 }}>{p.project}</td>
                    <td>{p.company}</td>
                    <td>{p.tl}</td>
                    <td className="tabular-nums">{p.members?.length || 0}</td>
                    <td>
                      <span className={`badge ${getStatusBadge(p.status)}`}>{p.status}</span>
                    </td>
                    <td>
                      <button
                        id={`view-proj-${p._id}`}
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => navigate('/projects')}
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AdminLayout>
  );
}
