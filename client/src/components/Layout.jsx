import { Outlet, NavLink } from 'react-router-dom';
import { Home, BookOpen, PenTool, CheckCircle, Settings, Clock } from 'lucide-react';
import { useAgent } from '../context/AgentContext';
import StatusBadge from './StatusBadge';

const navItems = [
  { to: '/',           icon: Home,        label: 'Home' },
  { to: '/onboarding', icon: BookOpen,     label: 'Knowledge Sync' },
  { to: '/generate',   icon: PenTool,      label: 'Writer Studio' },
  { to: '/approve',    icon: CheckCircle,  label: 'Launch Gate' },
  { to: '/history',    icon: Clock,        label: 'Post History' },
  { to: '/settings',   icon: Settings,     label: 'LinkedIn Settings' },
];

export default function Layout() {
  const { agentState, threadId } = useAgent();

  return (
    <div className="flex h-screen bg-surface-secondary">
      <aside className="w-64 bg-white border-r border-gray-200 flex flex-col">
        <div className="p-6 border-b border-gray-200">
          <h1 className="text-xl font-bold text-linkedin">LinkedIn Agent</h1>
          <p className="text-xs text-gray-500 mt-1">AI Content Ghostwriter</p>
        </div>
        <nav className="flex-1 p-4 space-y-1">
          {navItems.map(({ to, icon: Icon, label }) => (
            <NavLink key={to} to={to} end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors
                 ${isActive
                   ? 'bg-linkedin/10 text-linkedin'
                   : 'text-gray-600 hover:bg-gray-100'}`
              }>
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        {agentState && (
          <div className="p-4 border-t border-gray-200 text-xs text-gray-500">
            <StatusBadge status={agentState.status} />
            <p className="mt-1 truncate font-mono">{threadId?.slice(0,12)}...</p>
          </div>
        )}
      </aside>
      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}
