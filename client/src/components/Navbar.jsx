import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BrandMark, IconLogOut } from './Icons';

export default function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const displayName = user.fullName || user.username || 'Team Lead';
  const initial = displayName[0]?.toUpperCase() || 'T';

  const handleLogout = () => {
    localStorage.clear();
    navigate('/');
  };

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="topbar-left">
          <Link className="brand-link" to="/dashboard">
            <span className="brand-mark">
              <BrandMark size={18} />
            </span>
            <span className="brand-wordmark">WorkforceOS</span>
          </Link>

          <nav className="topbar-nav" aria-label="Workspace navigation">
            <Link
              to="/dashboard"
              className={`topbar-nav-link ${location.pathname === '/dashboard' ? 'is-active' : ''}`}
            >
              Projects
            </Link>
          </nav>
        </div>

        <div className="topbar-right">
          <div className="user-chip" title={displayName}>
            <span className="user-avatar" aria-hidden="true">{initial}</span>
            <span className="user-meta">
              <span className="user-name">{displayName}</span>
              <span className="user-role">Team Lead</span>
            </span>
          </div>
          <button
            id="logout-btn"
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleLogout}
          >
            <IconLogOut size={15} />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
