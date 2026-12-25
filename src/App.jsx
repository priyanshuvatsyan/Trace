// Purpose: Defines the application shell and route-to-page mapping.
import { Navigate, Route, Routes } from 'react-router-dom'
import Sidebar from './components/Sidebar/Sidebar'
import Header from './components/Header/Header'
import Today from './pages/Today/Today'
import WeeklyTracker from './pages/WeeklyTracker/WeeklyTracker'
import Activity from './pages/Activity/Activity'
import Templates from './pages/Templates/Templates'
import History from './pages/History/History'
import Settings from './pages/Settings/Settings'
import { AppPreferencesProvider } from './hooks/preferences'
import './App.css'

export default function App() {
  return (
    <AppPreferencesProvider>
      <div className="app-shell">
        <Sidebar />
        <main className="main-content">
          <Header />
          <div className="page-area">
            <Routes>
              <Route path="/" element={<Navigate to="/today" replace />} />
              <Route path="/today" element={<Today />} />
              <Route path="/weekly-tracker" element={<WeeklyTracker />} />
              <Route path="/activity" element={<Activity />} />
              <Route path="/templates" element={<Templates />} />
              <Route path="/history" element={<History />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="*" element={<Navigate to="/today" replace />} />
            </Routes>
          </div>
        </main>
      </div>
    </AppPreferencesProvider>
  )
}
