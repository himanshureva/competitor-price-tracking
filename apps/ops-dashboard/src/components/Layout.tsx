import { NavLink, Outlet } from 'react-router-dom'

const nav = [
  { to: '/', label: 'Coverage', end: true },
  { to: '/gaps', label: 'Price gaps' },
  { to: '/matches', label: 'Match review' },
  { to: '/alerts', label: 'Alerts' },
]

export function Layout() {
  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-block">
          <span className="brand-mark" aria-hidden />
          <div>
            <p className="brand-name">Amzed Reva</p>
            <p className="brand-sub">Competitor price ops · Bengaluru pilot</p>
          </div>
        </div>
        <nav className="nav" aria-label="Primary">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="topbar-meta">
          <span className="env-chip">Mock API</span>
        </div>
      </header>
      <main className="main">
        <Outlet />
      </main>
    </div>
  )
}
