import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminLayout from '../components/AdminLayout';
import api from '../services/api';
import {
  IconAlert,
  IconCheckCircle,
  IconClose,
  IconCopy,
  IconEye,
  IconEyeOff,
  IconFolder,
  IconSpark,
  IconUsers,
} from '../components/Icons';

const defaultForm = {
  company: '',
  project: '',
  prob_statement: '',
  requirements: '',
  deadline: '',
  tl: '',
  tlPassword: '',
};

export default function CreateProject() {
  const [form, setForm] = useState(defaultForm);
  const [employees, setEmployees] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState(null);
  const [assignError, setAssignError] = useState('');
  const [ragMembers, setRagMembers] = useState([]);
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [hasRecommended, setHasRecommended] = useState(false);
  const [recommending, setRecommending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [copiedField, setCopiedField] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    fetchEmployees();
  }, []);

  const fetchEmployees = async () => {
    try {
      const res = await api.get('/api/employees?eligible_tl=true');
      setEmployees(res.data || []);
      try {
        await api.post('/api/rag/sync-employees');
      } catch {
        // Non-blocking background index sync
      }
    } catch {
      setEmployees([]);
    }
  };

  const handleChange = (e) => {
    setAssignError('');
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const derivedUsername = form.tl
    ? form.tl.trim().toLowerCase().replace(/\s+/g, '_')
    : '';

  const copyValue = async (key, value) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      setTimeout(() => setCopiedField(''), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleRecommend = async (e) => {
    e.preventDefault();
    setAssignError('');
    if (!form.company.trim() || !form.project.trim() || !form.requirements.trim() || !form.tl) {
      setMessage({
        type: 'error',
        text: 'Fill in Client Company, Project Name, Technical Requirements, and select a Team Lead.',
      });
      return;
    }
    if (!form.tlPassword.trim() || form.tlPassword.length < 8) {
      setMessage({
        type: 'error',
        text: 'Team Lead login password must be at least 8 characters.',
      });
      return;
    }

    setRecommending(true);
    setMessage(null);
    try {
      const res = await api.post('/api/projects/recommend', {
        requirements: form.requirements,
        deadline: form.deadline,
      });
      const members = res.data.recommended_members || [];
      setRagMembers(members);
      setSelectedMembers(members);
      setHasRecommended(true);
      setMessage({
        type: 'success',
        text:
          members.length > 0
            ? 'Team recommendations generated. Review or adjust the roster below before creating the project.'
            : 'No additional members matched automatically. Add members manually or create the project with the Team Lead.',
      });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to generate team recommendations.',
      });
    } finally {
      setRecommending(false);
    }
  };

  const handleAddMember = (e) => {
    const name = e.target.value;
    if (name && !selectedMembers.includes(name)) {
      setSelectedMembers([...selectedMembers, name]);
    }
    e.target.value = '';
  };

  const handleRemoveMember = (name) => {
    setSelectedMembers(selectedMembers.filter((m) => m !== name));
  };

  const handleAssignTeam = async () => {
    setAssignError('');
    if (!form.company.trim() || !form.project.trim() || !form.tl) {
      const msg = 'Client company, project name, and team lead are required.';
      setAssignError(msg);
      setMessage({ type: 'error', text: msg });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!form.tlPassword.trim() || form.tlPassword.length < 8) {
      const msg = 'Team Lead login password must be at least 8 characters.';
      setAssignError(msg);
      setMessage({ type: 'error', text: msg });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/api/projects', {
        ...form,
        company: form.company.trim(),
        project: form.project.trim(),
        tl: form.tl.trim(),
        members: selectedMembers.map((m) => ({ name: m })),
      });

      const tlUser = res.data.tlCredentials.username;
      const tlPass = res.data.tlCredentials.password || form.tlPassword;

      setMessage({
        type: 'success',
        text: 'Project created and Team Lead credentials provisioned.',
        details: {
          title: 'Team Lead Portal Credentials',
          username: tlUser,
          password: tlPass,
        },
      });
      setForm(defaultForm);
      setRagMembers([]);
      setSelectedMembers([]);
      setHasRecommended(false);
      fetchEmployees();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Failed to create project.';
      setAssignError(errMsg);
      setMessage({ type: 'error', text: errMsg });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminLayout
      topbarTitle="Create Project"
      topbarRight={
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => navigate('/projects')}
        >
          <IconFolder size={14} />
          <span>View all projects</span>
        </button>
      }
    >
      <div className="page-header">
        <div>
          <h1 className="page-title">Create New Project</h1>
          <p className="page-subtitle">
            Define project requirements, generate skill-matched team recommendations, and provision Team Lead access.
          </p>
        </div>
      </div>

      {message && (
        <div
          className={`alert ${message.type === 'success' ? 'alert-success' : 'alert-error'}`}
          style={{ flexDirection: 'column', gap: '8px' }}
          role="status"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
            {message.type === 'success' ? <IconCheckCircle size={16} /> : <IconAlert size={16} />}
            <span>{message.text}</span>
          </div>

          {message.details && (
            <div className="credentials-card" style={{ width: '100%' }}>
              <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--status-success)' }}>
                {message.details.title}
              </div>
              <div className="credentials-grid">
                <span style={{ color: 'var(--ink-secondary)' }}>Username</span>
                <code className="credentials-code">{message.details.username}</code>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => copyValue('username', message.details.username)}
                >
                  <IconCopy size={13} />
                  <span>{copiedField === 'username' ? 'Copied' : 'Copy'}</span>
                </button>

                <span style={{ color: 'var(--ink-secondary)' }}>Password</span>
                <code className="credentials-code">{message.details.password || '—'}</code>
                {message.details.password ? (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => copyValue('password', message.details.password)}
                  >
                    <IconCopy size={13} />
                    <span>{copiedField === 'password' ? 'Copied' : 'Copy'}</span>
                  </button>
                ) : (
                  <span />
                )}
              </div>
              <p className="form-hint" style={{ marginTop: '10px' }}>
                Share these credentials with the assigned Team Lead to sign in on the Team Lead portal.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Step 1: Project Brief */}
      <section className="panel" style={{ marginBottom: '20px' }}>
        <div className="panel-header">
          <h2 className="panel-title">Project details</h2>
          <span className="panel-meta">Required fields marked with *</span>
        </div>

        <form onSubmit={handleRecommend} noValidate>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="proj-company">Client company *</label>
              <input
                id="proj-company"
                className="form-input"
                type="text"
                name="company"
                placeholder="e.g. Acme Logistics"
                value={form.company}
                onChange={handleChange}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="proj-name">Project name *</label>
              <input
                id="proj-name"
                className="form-input"
                type="text"
                name="project"
                placeholder="e.g. Dispatch Forecasting Portal"
                value={form.project}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="proj-problem">Problem statement</label>
            <textarea
              id="proj-problem"
              className="form-textarea"
              name="prob_statement"
              placeholder="Describe the business goal or problem statement"
              value={form.prob_statement}
              onChange={handleChange}
              rows={3}
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="proj-requirements">Technical requirements *</label>
            <textarea
              id="proj-requirements"
              className="form-textarea"
              name="requirements"
              placeholder="Specify required skills and stack (e.g. React, Node.js, Python, RAG)"
              value={form.requirements}
              onChange={handleChange}
              rows={3}
              required
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="proj-deadline">Deadline / Period</label>
              <input
                id="proj-deadline"
                className="form-input"
                type="text"
                name="deadline"
                placeholder="e.g. 2026-06-30 or 12 weeks"
                value={form.deadline}
                onChange={handleChange}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="proj-tl">Team Lead *</label>
              <select
                id="proj-tl"
                className="form-select"
                name="tl"
                value={form.tl}
                onChange={handleChange}
                required
              >
                <option value="">Select eligible Team Lead</option>
                {employees.map((emp) => (
                  <option key={emp._id} value={emp.name}>
                    {emp.name}
                  </option>
                ))}
              </select>
              {derivedUsername && (
                <div className="form-hint">
                  Portal username: <code className="mono">{derivedUsername}</code>
                </div>
              )}
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="proj-tl-password">
              Team Lead login password * (minimum 8 characters)
            </label>
            <div className="password-row">
              <input
                id="proj-tl-password"
                className="form-input"
                type={showPassword ? 'text' : 'password'}
                name="tlPassword"
                placeholder="Set password for Team Lead portal access"
                value={form.tlPassword}
                onChange={handleChange}
                minLength={8}
                required
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <IconEyeOff size={15} /> : <IconEye size={15} />}
                <span>{showPassword ? 'Hide' : 'Show'}</span>
              </button>
            </div>
          </div>

          <button
            className="btn btn-intel"
            type="submit"
            disabled={recommending || submitting}
          >
            <IconSpark size={15} />
            <span>
              {recommending ? 'Generating recommendations...' : 'Get AI team recommendations'}
            </span>
          </button>
        </form>
      </section>

      {/* Step 2: Team Verification */}
      {(hasRecommended || ragMembers.length > 0 || selectedMembers.length > 0) && (
        <section className="panel panel-intel">
          <div className="panel-header">
            <div className="panel-title">
              <IconUsers size={16} />
              <span>Verify and assign team</span>
              <span className="intel-tag">RAG Matched</span>
            </div>
            <span className="panel-meta tabular-nums">
              {selectedMembers.length} {selectedMembers.length === 1 ? 'member' : 'members'} selected
            </span>
          </div>

          <p className="panel-meta" style={{ marginBottom: '16px' }}>
            Review the recommended candidates and add or remove team members before finalizing.
          </p>

          <div className="team-review-grid">
            {selectedMembers.map((name) => (
              <div key={name} className="member-tag">
                <span>{name}</span>
                <button
                  type="button"
                  className="member-remove-btn"
                  onClick={() => handleRemoveMember(name)}
                  aria-label={`Remove ${name}`}
                >
                  <IconClose size={14} />
                </button>
              </div>
            ))}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="add-member-select">Add member manually</label>
            <select
              id="add-member-select"
              className="form-select"
              onChange={handleAddMember}
              value=""
            >
              <option value="">Choose an employee...</option>
              {employees
                .filter((e) => e.name !== form.tl && !selectedMembers.includes(e.name))
                .map((emp) => (
                  <option key={emp._id} value={emp.name}>
                    {emp.name} ({emp.role || 'Member'})
                  </option>
                ))}
            </select>
          </div>

          {assignError && (
            <div className="alert alert-error" role="alert">
              <IconAlert size={16} />
              <span>{assignError}</span>
            </div>
          )}

          <button
            className="btn btn-primary btn-full"
            type="button"
            onClick={handleAssignTeam}
            disabled={submitting}
          >
            {submitting ? 'Creating project...' : 'Assign team and create project'}
          </button>
        </section>
      )}
    </AdminLayout>
  );
}
