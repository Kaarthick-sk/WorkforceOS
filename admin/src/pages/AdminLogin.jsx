import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { BrandMark, IconAlert } from '../components/Icons';

export default function AdminLogin() {
  const [form, setForm] = useState({ role: 'PM', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    if (!form.password) {
      setError('Select a role and enter its password.');
      return;
    }

    setError('');
    setLoading(true);
    try {
      const res = await api.post('/api/auth/admin-login', {
        role: form.role,
        password: form.password,
      });
      const data = res.data;
      const role = data.user?.role;
      if (role !== 'PM' && role !== 'HR') {
        localStorage.removeItem('adminToken');
        localStorage.removeItem('adminUser');
        setError('This portal is restricted to Project Manager and HR accounts.');
        return;
      }
      localStorage.setItem('adminToken', data.token);
      localStorage.setItem('adminUser', JSON.stringify({
        ...data.user,
        fullName: data.user?.fullname,
      }));
      if (role === 'HR') {
        navigate('/employees');
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Sign-in failed. Verify your username and password.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-split">
      <section className="auth-brief" aria-label="WorkforceOS Admin overview">
        <div className="auth-brief-brand">
          <span className="auth-brief-mark">
            <BrandMark size={18} />
          </span>
          <span>WorkforceOS</span>
        </div>

        <div className="auth-brief-body">
          <span className="auth-brief-kicker">PM &amp; HR Control Plane</span>
          <h1 className="auth-brief-heading">Centralized staffing, directory governance, and AI team assembly.</h1>
          <p className="auth-brief-copy">
            Maintain workforce availability records, assemble skill-matched project teams via RAG indexing, and monitor portfolio delivery health.
          </p>
          <ul className="auth-brief-list">
            <li><span className="auth-brief-dot" />Role-scoped access for Project Managers and HR</li>
            <li><span className="auth-brief-dot" />Skill-indexed team recommendations and TL provisioning</li>
            <li><span className="auth-brief-dot" />Live portfolio status and delivery risk assessment</li>
          </ul>
        </div>

        <div className="auth-brief-footer">WorkforceOS Operations Console</div>
      </section>

      <main className="auth-form-pane">
        <div className="auth-form-box">
          <h2 className="auth-form-title">Sign in to Admin Console</h2>
          <p className="auth-form-subtitle">Select your role and enter the password configured for it.</p>

          {error && (
            <div className="alert alert-error" role="alert">
              <IconAlert size={16} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <div className="form-group">
              <label className="form-label" htmlFor="admin-role">Role</label>
              <select
                id="admin-role"
                className="form-input"
                name="role"
                value={form.role}
                onChange={handleChange}
                autoComplete="off"
              >
                <option value="PM">Project Manager (PM)</option>
                <option value="HR">Human Resources (HR)</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="admin-password">Password</label>
              <input
                id="admin-password"
                className="form-input"
                type="password"
                name="password"
                placeholder="Enter your password"
                value={form.password}
                onChange={handleChange}
                autoComplete="current-password"
              />
            </div>

            <button
              id="admin-login-submit"
              className="btn btn-primary btn-full"
              type="submit"
              disabled={loading}
            >
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
