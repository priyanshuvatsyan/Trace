// Purpose: Renders desktop workspace navigation, V.A.R.N.A status, and the collapsible sidebar.
import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Activity, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import workspaceLinks from './navigation'
import './Sidebar.css'

export default function Sidebar() {
  const [collapsed, setCollapsed] = useState(false)
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose
  return (
    <aside className={`sidebar ${collapsed ? 'sidebar-collapsed' : ''}`}>
      <div className="brand">
        <span className="brand-icon"><Activity size={21} /></span>
        {!collapsed && <strong>Trace.</strong>}
      </div>
      {!collapsed && <p className="tagline">Small steps. Visible<br />progress.</p>}
      <div className="nav-heading">{collapsed ? '—' : 'WORKSPACE'}</div>
      <nav aria-label="Workspace">
        {workspaceLinks.map(({ label, path, icon: Icon }) => (
          <NavLink key={path} to={path} title={collapsed ? label : undefined} aria-label={label} className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>
            <Icon size={16} strokeWidth={1.7} />
            {!collapsed && <span>{label}</span>}
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="workspace-status" title="V.A.R.N.A not Connected">
          <i aria-hidden="true" />
          <p>V.A.R.N.A not Connected</p>
        </div>
        <button className="collapse-button" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
          <ToggleIcon size={16} />{!collapsed && 'Collapse sidebar'}
        </button>
      </div>
    </aside>
  )
}
