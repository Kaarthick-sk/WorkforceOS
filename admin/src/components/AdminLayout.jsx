import { useState } from 'react';
import Sidebar from './Sidebar';
import { IconMenu } from './Icons';

export default function AdminLayout({ topbarTitle, topbarRight, children }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="admin-layout">
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />

      <main className="admin-main">
        <header className="admin-topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <IconMenu size={18} />
            </button>
            <span className="topbar-title">{topbarTitle}</span>
          </div>
          {topbarRight && <div className="topbar-right">{topbarRight}</div>}
        </header>

        <div className="admin-content">{children}</div>
      </main>
    </div>
  );
}
