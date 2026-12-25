// Purpose: Shows the date, theme and notification controls, and compact workspace navigation.
import { useState } from 'react'
import { Bell, CalendarDays, Menu, Moon, Sun, UserRound, X } from 'lucide-react'
import { NavLink, useLocation } from 'react-router-dom'
import useAppPreferences from '../../hooks/preferences'
import workspaceLinks from '../Sidebar/navigation'
import './Header.css'

export default function Header() {
  const { preferences, updatePreferences } = useAppPreferences()
  const { pathname } = useLocation()
  const [mobileMenuState, setMobileMenuState] = useState({ pathname, open: false })
  const mobileMenuOpen = mobileMenuState.pathname === pathname && mobileMenuState.open
  const [now] = useState(() => new Date())
  const darkMode = preferences.theme === 'dark'
  const currentPage = workspaceLinks.find((link) => link.path === pathname)?.label ?? 'Today'
  const dateOptions = {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...(preferences.timezone !== 'device' ? { timeZone: preferences.timezone } : {}),
  }
  const today = new Intl.DateTimeFormat('en-US', {
    ...dateOptions,
  }).format(now)

  return (
    <header className="top-header">
      <div className="header-mobile-title">
        <button
          type="button"
          className="header-menu-button"
          aria-label={mobileMenuOpen ? 'Close workspace navigation' : 'Open workspace navigation'}
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-workspace-navigation"
          onClick={() => setMobileMenuState({ pathname, open: !mobileMenuOpen })}
        >
          {mobileMenuOpen ? <X size={19} /> : <Menu size={19} />}
        </button>
        <strong>{currentPage}</strong>
      </div>
      <div className="header-date">
        <CalendarDays size={14} strokeWidth={1.7} />
        <span>{today}</span>
      </div>
      <div className="header-actions">
        <button
          type="button"
          className="header-action"
          aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
          onClick={() => updatePreferences({ theme: darkMode ? 'light' : 'dark' })}
        >
          {darkMode ? <Sun size={16} strokeWidth={1.7} /> : <Moon size={16} strokeWidth={1.7} />}
        </button>
        <button type="button" className="header-action" aria-label="Notifications">
          <Bell size={16} strokeWidth={1.7} />
        </button>
        <span className="header-profile" aria-hidden="true">
          <UserRound size={16} strokeWidth={1.7} />
        </span>
      </div>
      <nav
        className={`mobile-workspace-navigation${mobileMenuOpen ? ' is-open' : ''}`}
        id="mobile-workspace-navigation"
        aria-label="Workspace"
        aria-hidden={!mobileMenuOpen}
      >
        {workspaceLinks.map(({ label, path, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            className={({ isActive }) => `mobile-nav-link${isActive ? ' active' : ''}`}
            onClick={() => setMobileMenuState({ pathname, open: false })}
            tabIndex={mobileMenuOpen ? 0 : -1}
          >
            <Icon size={17} strokeWidth={1.8} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </header>
  )
}
