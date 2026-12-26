import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  CheckSquare,
  PanelLeftClose, PanelLeftOpen,
  Kanban,
  History,
  LayoutDashboard,
  Mail,
  Settings,
  Users,
} from 'lucide-react';
import { useTasks } from '../context/TasksContext';
import { useAuth } from '../context/AuthContext';
import { useEmail } from '../context/EmailContext';

export default function NavigationDock({ collapsed, onToggle }) {
  const { tasks } = useTasks();
  const { user } = useAuth();
  const { live, gmail } = useEmail();
  const count = tasks.filter((t) => t.assignedTo === user.id && t.status !== 'completed').length;
  const items = [
    ['/', LayoutDashboard, 'Overview'],
    ['/leads', Users, 'Leads'],
    ['/pipeline', Kanban, 'Pipeline'],
    ['/tasks', CheckSquare, 'Tasks', count],
    ['/email/templates', Mail, 'Email'],
    ['/email/history', History, 'History'],
    ['/settings', Settings, 'Settings'],
  ];
  return (
    <nav aria-label='Primary Navigation' className='workspace-nav'>
      <div className="rail-head">
        <NavLink to="/" aria-label="Tether home" className="wordmark"><img src="/logo.svg" width="34" alt=""/><span>Tether</span></NavLink>
        <button onClick={onToggle} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed}>
          {collapsed ? <PanelLeftOpen size={18}/> : <PanelLeftClose size={18}/>}
        </button>
      </div>
      {items.map(([path, Icon, label, badge], index) => (
        <React.Fragment key={path}>
          {index === 0 && <div className="nav-caption">Sales</div>}
          {index === 4 && <div className="nav-caption">Communication</div>}
          {index === 6 && <div className="nav-divider"/>}
          <NavLink to={path} end={path === '/'} aria-label={label} title={label}
            className={({ isActive }) =>
              'workspace-link' + (isActive ? ' current' : '') + (label === 'History' ? ' history' : '')}>
            <Icon size={19} strokeWidth={1.75} />
            <span>{label}</span>
            {badge > 0 && <span className="nav-count">{badge}</span>}
          </NavLink>
        </React.Fragment>
      ))}
      <NavLink to="/email/templates" className="rail-foot" aria-label="Email connection" title={gmail ? gmail.address || 'Connect Gmail in Email' : live ? 'Live email' : 'Emails are logged without sending'}>
        <span className={'h-2 w-2 rounded-full ' + ((gmail ? gmail.address : live) ? 'bg-emerald-400' : 'bg-amber-300')} />
        <span>{gmail ? (gmail.address ? 'Gmail connected' : 'Connect Gmail') : live ? 'Live email' : 'Log-only email'}</span>
      </NavLink>
    </nav>
  );
}
