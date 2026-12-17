import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  BrandMark,
  IconClose,
  IconFolder,
  IconGrid,
  IconLogout,
  IconPlusSquare,
  IconUsers,
} from './Icons';

const allNavItems = [
  { to: '/dashboard', icon: IconGrid, label: 'Dashboard', roles: ['PM'] },
  { to: '/employees', icon: IconUsers, label: 'Employees', roles: ['PM', 'HR'] },
  { to: '/team-leads', icon: IconUsers, label: 'Team Leads', roles: ['PM', 'HR'] },
  { to: '/projects', icon: IconFolder, label: 'Projects', roles: ['PM'] },
  { to: '/create-project', icon: IconPlusSquare, label: 'New Project', roles: ['PM'] },
];

export default function Sidebar({ mobileOpen = false, onClose }) {
  const navigate = useNavigate();
  const location = useLocation();

  const user = JSON.parse(localStorage.getItem('adminUser') || '{"role": "PM"}');
  const userRole = user.role || 'PM';
  const navItems = allNavItems.filter((item) => item.roles.includes(userRole));
  const displayName = user.fullName || user.username || (userRole === 'HR' ? 'HR Manager' : 'Project Manager');

  const handleLogout = () => {
    localStorage.removeItem('adminToken');
    localStorage.removeItem('adminUser');
    navigate('/');
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="sidebar-backdrop"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside className={`sidebar ${mobileOpen ? 'is-open' : ''}`} aria-label="Primary navigation">
        <div className="sidebar-header">
          <div className="sidebar-brand">
            <span className="sidebar-logo">
              <BrandMark size={18} />
            </span>
            <div>
              <div className="sidebar-title">WorkforceOS</div>
              <div className="sidebar-subtitle">
                {userRole === 'HR' ? 'HR Workspace' : 'PM Control Plane'}
              </div>
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              className="sidebar-close-btn"
              onClick={onClose}
              aria-label="Close navigation"
            >
              <IconClose size={16} />
            </button>
          )}
        </div>

        <nav className="sidebar-nav">
          <div className="nav-section-label">Workspace</div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => onClose && onClose()}
                className={`nav-link ${active ? 'active' : ''}`}
                id={`nav-${item.label.toLowerCase().replace(/\s+/g, '-')}`}
              >
                <span className="nav-icon">
                  <Icon size={16} />
                </span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <span className="sidebar-user-avatar" aria-hidden="true">
              {displayName[0]?.toUpperCase() || 'A'}
            </span>
            <div className="sidebar-user-meta">
              <div className="sidebar-user-name">{displayName}</div>
              <div className="sidebar-user-role">
                {userRole === 'HR' ? 'Human Resources' : 'Project Manager'}
              </div>
            </div>
          </div>

          <button
            id="admin-logout-btn"
            type="button"
            className="btn-rail-logout"
            onClick={handleLogout}
          >
            <IconLogout size={15} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>
    </>
  );
}
