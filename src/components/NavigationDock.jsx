import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  CheckSquare,
  Command,
  GitBranch,
  History,
  LayoutDashboard,
  Mail,
  Settings,
  Users,
} from 'lucide-react';
import { useTasks } from '../context/TasksContext';
import { useAuth } from '../context/AuthContext';
import { useEmail } from '../context/EmailContext';

export default function NavigationDock() {
  const { tasks } = useTasks();
  const { user } = useAuth();
  const { live } = useEmail();
  const count = tasks.filter((t) => t.assignedTo === user.id && t.status !== 'completed').length;
  const items = [
    ['/', LayoutDashboard, 'Overview'],
    ['/leads', Users, 'Leads'],
    ['/pipeline', GitBranch, 'Pipeline'],
    ['/tasks', CheckSquare, 'Tasks', count],
    ['/email/templates', Mail, 'Email'],
    ['/email/history', History, 'History'],
    ['/settings', Settings, 'Settings'],
  ];
  return (
    <nav aria-label='Primary Navigation' className='workspace-nav'>
      <div className='nav-caption'>Workspace</div>
      {items.map(([path, Icon, label, badge]) => (
        <NavLink
          key={path}
          to={path}
          end={path === '/'}
          className={({ isActive }) =>
            'workspace-link' + (isActive ? ' current' : '') + (label === 'History' ? ' history' : '')}
        >
          <Icon size={18} strokeWidth={1.8} />
          <span>{label}</span>
          {badge > 0 && <span className='nav-count'>{badge}</span>}
        </NavLink>
      ))}
      <div className='mt-auto hidden lg:block text-xs text-slate-500 dark:text-slate-400 px-3 pb-3'>
        <p className='flex gap-2 items-center mb-3'>
          <Command size={14} /> Ctrl / ⌘ K to search
        </p>
        <p className='flex items-center gap-2'>
          <span className={'h-2 w-2 rounded-full ' + (live ? 'bg-emerald-500' : 'bg-amber-500')} />
          {live ? 'Live email' : 'Log-only email'}
        </p>
      </div>
    </nav>
  );
}
