// Purpose: Shares workspace destinations between desktop and compact navigation.
import { CalendarDays, History, House, Layers, LayoutGrid, Settings } from 'lucide-react'

const workspaceLinks = [
  { label: 'Today', path: '/today', icon: House },
  { label: 'Weekly Tracker', path: '/weekly-tracker', icon: CalendarDays },
  { label: 'Activity', path: '/activity', icon: LayoutGrid },
  { label: 'Templates', path: '/templates', icon: Layers },
  { label: 'History', path: '/history', icon: History },
  { label: 'Settings', path: '/settings', icon: Settings },
]

export default workspaceLinks
