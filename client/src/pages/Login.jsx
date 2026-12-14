import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { BrandMark, IconAlert } from '../components/Icons';

export default function Login() {
  const [form, setForm] = useState({ username: '', password: '' });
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

    if (!form.username.trim() || !form.password) {
      setError('Enter both username and password.');
      return;
    }

    setError('');
    setLoading(true);
    try {
      const res = await api.post('/api/auth/login', {
        username: form.username.trim(),
        password: form.password,
      });
      const role = res.data.user?.role;
      if (role !== 'TeamLead' && role !== 'user') {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setError('This portal is restricted to Team Lead accounts.');
        return;
      }
      localStorage.setItem('token', res.data.token);
      localStorage.setItem('user', JSON.stringify(res.data.user));
      navigate('/dashboard');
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
      <section className="auth-brief" aria-label="WorkforceOS overview">
        <div className="auth-brief-brand">
          <span className="auth-brief-mark">
            <BrandMark size={18} />
          </span>
          <span>WorkforceOS</span>
        </div>

        <div className="auth-brief-body">
          <span className="auth-brief-kicker">Team Lead Portal</span>
          <h1 className="auth-brief-heading">Staffing clarity and delivery risk in one workspace.</h1>
          <p className="auth-brief-copy">
            Review assigned projects, balance member priority and commitment levels, and run structured risk checks against live project context.
          </p>
          <ul className="auth-brief-list">
            <li><span className="auth-brief-dot" />Assigned project specs, timelines, and team rosters</li>
            <li><span className="auth-brief-dot" />Member allocation and commitment controls</li>
            <li><span className="auth-brief-dot" />Context-aware RAG delivery risk analyst</li>
          </ul>
        </div>

        <div className="auth-brief-footer">WorkforceOS Delivery Operations</div>
      </section>

      <main className="auth-form-pane">
        <div className="auth-form-box">
          <h2 className="auth-form-title">Sign in to your workspace</h2>
          <p className="auth-form-subtitle">Use the Team Lead credentials issued by your Project Manager.</p>

          {error && (
            <div className="alert alert-error" role="alert">
              <IconAlert size={16} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <div className="form-group">
              <label className="form-label" htmlFor="username">Username</label>
              <input
                id="username"
                className="form-input"
                type="text"
                name="username"
                placeholder="e.g. alex_morgan"
                value={form.username}
                onChange={handleChange}
                autoComplete="username"
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="password">Password</label>
              <input
                id="password"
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
              id="login-submit"
              className="btn btn-primary btn-full"
              type="submit"
              disabled={loading}
            >
              {loading ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <p className="auth-footnote">
            Credentials are provisioned when a Project Manager assigns you to a project.
          </p>
        </div>
      </main>
    </div>
  );
}
