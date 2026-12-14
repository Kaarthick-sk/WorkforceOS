import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { BrandMark, IconAlert, IconCheckCircle } from '../components/Icons';

export default function Login() {
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [mustChange, setMustChange] = useState(false);
  const [changeForm, setChangeForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [changeError, setChangeError] = useState('');
  const [changeSuccess, setChangeSuccess] = useState('');
  const [changeLoading, setChangeLoading] = useState(false);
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

      if (res.data.user?.mustChangePassword) {
        setMustChange(true);
        setChangeForm((prev) => ({ ...prev, currentPassword: form.password }));
        setError('');
        setChangeSuccess('');
        setChangeError('');
        return;
      }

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

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (changeLoading) return;
    setChangeError('');
    setChangeSuccess('');

    if (!changeForm.currentPassword || !changeForm.newPassword) {
      setChangeError('Enter your current and new passwords.');
      return;
    }
    if (changeForm.newPassword.length < 8) {
      setChangeError('New password must be at least 8 characters.');
      return;
    }
    if (changeForm.newPassword !== changeForm.confirmPassword) {
      setChangeError('New passwords do not match.');
      return;
    }

    setChangeLoading(true);
    try {
      await api.post('/api/auth/change-password', {
        currentPassword: changeForm.currentPassword,
        newPassword: changeForm.newPassword
      });
      const raw = localStorage.getItem('user');
      if (raw) {
        try {
          const u = JSON.parse(raw);
          u.mustChangePassword = false;
          localStorage.setItem('user', JSON.stringify(u));
        } catch (_) { /* ignore */ }
      }
      setChangeSuccess('Password updated. Redirecting...');
      setTimeout(() => navigate('/dashboard'), 900);
    } catch (err) {
      setChangeError(err.response?.data?.message || 'Failed to change password.');
    } finally {
      setChangeLoading(false);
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
          {!mustChange ? (
            <>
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
            </>
          ) : (
            <>
              <h2 className="auth-form-title">Set a new password</h2>
              <p className="auth-form-subtitle">You signed in with a temporary password. Choose a new password before continuing (at least 8 characters).</p>

              {changeError && (
                <div className="alert alert-error" role="alert">
                  <IconAlert size={16} />
                  <span>{changeError}</span>
                </div>
              )}
              {changeSuccess && (
                <div className="alert alert-success" role="alert">
                  <IconCheckCircle size={16} />
                  <span>{changeSuccess}</span>
                </div>
              )}

              <form onSubmit={handleChangePassword} noValidate>
                <div className="form-group">
                  <label className="form-label" htmlFor="currentPassword">Current password</label>
                  <input
                    id="currentPassword"
                    className="form-input"
                    type="password"
                    value={changeForm.currentPassword}
                    onChange={(e) => setChangeForm((prev) => ({ ...prev, currentPassword: e.target.value }))}
                    autoComplete="current-password"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="newPassword">New password</label>
                  <input
                    id="newPassword"
                    className="form-input"
                    type="password"
                    value={changeForm.newPassword}
                    onChange={(e) => setChangeForm((prev) => ({ ...prev, newPassword: e.target.value }))}
                    autoComplete="new-password"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="confirmPassword">Confirm new password</label>
                  <input
                    id="confirmPassword"
                    className="form-input"
                    type="password"
                    value={changeForm.confirmPassword}
                    onChange={(e) => setChangeForm((prev) => ({ ...prev, confirmPassword: e.target.value }))}
                    autoComplete="new-password"
                  />
                </div>
                <button className="btn btn-primary btn-full" type="submit" disabled={changeLoading}>
                  {changeLoading ? 'Updating...' : 'Update password'}
                </button>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
