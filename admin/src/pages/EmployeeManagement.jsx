import { useEffect, useState } from 'react';
import AdminLayout from '../components/AdminLayout';
import ConfirmDialog from '../components/ConfirmDialog';
import api from '../services/api';
import {
  IconAlert,
  IconCheckCircle,
  IconPlus,
  IconSearch,
  IconTrash,
  IconUsers,
} from '../components/Icons';

const defaultForm = {
  name: '',
  email: '',
  skills: '',
  experience: '',
  role: '',
  availability: 'Available',
  past_projects: '',
};

export default function EmployeeManagement() {
  const [form, setForm] = useState(defaultForm);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState('All');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const user = JSON.parse(localStorage.getItem('adminUser') || '{"role": "PM"}');
  const userRole = user.role || 'PM';

  useEffect(() => {
    fetchEmployees();
  }, []);

  const fetchEmployees = async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/employees');
      setEmployees(res.data || []);
    } catch {
      setEmployees([]);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    if (!form.name.trim() || !form.email.trim()) {
      setMessage({ type: 'error', text: 'Enter both full name and email address.' });
      return;
    }

    setSubmitting(true);
    setMessage(null);
    try {
      await api.post('/api/employees', {
        ...form,
        name: form.name.trim(),
        email: form.email.trim(),
        experience: Number(form.experience || 0),
      });
      setMessage({ type: 'success', text: `Employee "${form.name.trim()}" added to the directory.` });
      setForm(defaultForm);
      fetchEmployees();
    } catch (err) {
      setMessage({
        type: 'error',
        text: err.response?.data?.message || 'Failed to add employee.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/api/employees/${deleteTarget._id}`);
      setEmployees((prev) => prev.filter((e) => e._id !== deleteTarget._id));
      setMessage({ type: 'success', text: `Employee "${deleteTarget.name}" removed.` });
      setDeleteTarget(null);
    } catch {
      setMessage({ type: 'error', text: 'Failed to remove employee.' });
    } finally {
      setDeleting(false);
    }
  };

  const getAvailBadge = (a) =>
    a === 'Available' ? 'badge-success' : a === 'Busy' ? 'badge-warning' : 'badge-danger';

  const filteredEmployees = employees.filter((emp) => {
    const matchesAvailability =
      availabilityFilter === 'All' || emp.availability === availabilityFilter;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return matchesAvailability;
    const haystack = [emp.name, emp.email, emp.role, emp.skills]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return matchesAvailability && haystack.includes(q);
  });

  return (
    <AdminLayout
      topbarTitle="Employee Directory"
      topbarRight={
        <span className="role-pill tabular-nums">
          {employees.length} {employees.length === 1 ? 'employee' : 'employees'}
        </span>
      }
    >
      <div className="page-header">
        <div>
          <h1 className="page-title">Employee Management</h1>
          <p className="page-subtitle">
            {userRole === 'HR'
              ? 'Onboard talent, maintain skill profiles, and manage workforce availability.'
              : 'Browse employee skill profiles and current availability across teams.'}
          </p>
        </div>
      </div>

      {message && (
        <div
          className={`alert ${message.type === 'success' ? 'alert-success' : 'alert-error'}`}
          role="status"
        >
          {message.type === 'success' ? <IconCheckCircle size={16} /> : <IconAlert size={16} />}
          <span>{message.text}</span>
        </div>
      )}

      {/* Add Employee Form (HR Only) */}
      {userRole === 'HR' && (
        <section className="panel" style={{ marginBottom: '20px' }}>
          <div className="panel-header">
            <h2 className="panel-title">Add employee</h2>
            <span className="panel-meta">Indexed for project team matching</span>
          </div>

          <form onSubmit={handleSubmit} noValidate>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="emp-name">Full name *</label>
                <input
                  id="emp-name"
                  className="form-input"
                  type="text"
                  name="name"
                  placeholder="e.g. Priya Nair"
                  value={form.name}
                  onChange={handleChange}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="emp-email">Email address *</label>
                <input
                  id="emp-email"
                  className="form-input"
                  type="email"
                  name="email"
                  placeholder="e.g. priya@company.com"
                  value={form.email}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="emp-skills">Skills</label>
                <input
                  id="emp-skills"
                  className="form-input"
                  type="text"
                  name="skills"
                  placeholder="e.g. React, Node.js, Python, PostgreSQL"
                  value={form.skills}
                  onChange={handleChange}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="emp-experience">Experience (years)</label>
                <input
                  id="emp-experience"
                  className="form-input"
                  type="number"
                  name="experience"
                  placeholder="e.g. 4"
                  min="0"
                  max="50"
                  value={form.experience}
                  onChange={handleChange}
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="emp-role">Role / Designation</label>
                <input
                  id="emp-role"
                  className="form-input"
                  type="text"
                  name="role"
                  placeholder="e.g. Senior Backend Engineer"
                  value={form.role}
                  onChange={handleChange}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="emp-availability">Availability</label>
                <select
                  id="emp-availability"
                  className="form-select"
                  name="availability"
                  value={form.availability}
                  onChange={handleChange}
                >
                  <option>Available</option>
                  <option>Busy</option>
                  <option>On Leave</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="emp-past-projects">Past projects</label>
              <textarea
                id="emp-past-projects"
                className="form-textarea"
                name="past_projects"
                placeholder="Summarize previous project deliveries and domains..."
                value={form.past_projects}
                onChange={handleChange}
                rows={3}
              />
            </div>

            <button
              id="add-employee-btn"
              className="btn btn-primary"
              type="submit"
              disabled={submitting}
            >
              <IconPlus size={15} />
              <span>{submitting ? 'Adding employee...' : 'Add employee'}</span>
            </button>
          </form>
        </section>
      )}

      {/* Employee Directory */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <IconUsers size={16} />
            <span>Directory</span>
            <span className="panel-meta tabular-nums">({filteredEmployees.length})</span>
          </h2>

          <div className="toolbar-row">
            <div className="search-field">
              <span className="search-icon">
                <IconSearch size={14} />
              </span>
              <input
                type="search"
                className="form-input"
                placeholder="Search name, skill, or role..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search employees"
              />
            </div>

            <select
              className="form-select filter-select"
              value={availabilityFilter}
              onChange={(e) => setAvailabilityFilter(e.target.value)}
              aria-label="Filter by availability"
            >
              <option value="All">All statuses</option>
              <option value="Available">Available</option>
              <option value="Busy">Busy</option>
              <option value="On Leave">On Leave</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="loading">
            <div className="spinner" />
          </div>
        ) : filteredEmployees.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">
              <IconUsers size={20} />
            </div>
            <p>
              {employees.length === 0
                ? 'No employees added yet.'
                : 'No employees match the current search or availability filter.'}
            </p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Skills</th>
                  <th>Experience</th>
                  <th>Role</th>
                  <th>Availability</th>
                  {userRole === 'HR' && <th>Action</th>}
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.map((emp, i) => (
                  <tr key={emp._id}>
                    <td className="tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                      {i + 1}
                    </td>
                    <td style={{ fontWeight: 600 }}>{emp.name}</td>
                    <td style={{ color: 'var(--ink-secondary)' }}>{emp.email}</td>
                    <td>
                      <div className="skill-list">
                        {emp.skills
                          ? emp.skills
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean)
                              .slice(0, 3)
                              .map((s, idx) => (
                                <span key={idx} className="skill-chip">
                                  {s}
                                </span>
                              ))
                          : <span style={{ color: 'var(--ink-muted)' }}>—</span>}
                      </div>
                    </td>
                    <td className="tabular-nums">
                      {emp.experience} yr{emp.experience !== 1 ? 's' : ''}
                    </td>
                    <td>{emp.role || '—'}</td>
                    <td>
                      <span className={`badge ${getAvailBadge(emp.availability)}`}>
                        {emp.availability}
                      </span>
                    </td>
                    {userRole === 'HR' && (
                      <td>
                        <button
                          id={`delete-emp-${emp._id}`}
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => setDeleteTarget(emp)}
                        >
                          <IconTrash size={14} />
                          <span>Remove</span>
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove employee"
        description={
          deleteTarget
            ? `Remove "${deleteTarget.name}" from the employee directory? This action cannot be undone.`
            : ''
        }
        confirmLabel="Remove employee"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
        busy={deleting}
      />
    </AdminLayout>
  );
}
