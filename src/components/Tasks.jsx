import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus, Calendar, Link as LinkIcon, Trash2, CheckCircle2,
  Clock, Circle, X, Search, User
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTasks } from '../context/TasksContext';
import { useLeads } from '../context/LeadsContext';

const STATUSES = [
  { id: 'todo', label: 'To Do', icon: Circle, color: 'text-slate-500', bar: 'bg-slate-400' },
  { id: 'in_progress', label: 'In Progress', icon: Clock, color: 'text-primary-500', bar: 'bg-primary-500' },
  { id: 'completed', label: 'Completed', icon: CheckCircle2, color: 'text-emerald-500', bar: 'bg-emerald-500' }
];

const PRIORITIES = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' }
];

export default function Tasks() {
  const navigate = useNavigate();
  const { user, orgMembers = [] } = useAuth() || {};
  const { tasks, canEditTask, canDeleteTask, isLoading, addTask, updateTask, deleteTask } = useTasks();
  const { leads } = useLeads();

  const [draggedTask, setDraggedTask] = useState(null);
  const [dragOverStatus, setDragOverStatus] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [params, setParams] = useSearchParams();
  const selectedId = params.get('task');
  const [searchQuery, setSearchQuery] = useState('');
  const [due, setDue] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    priority: 'medium',
    status: 'todo',
    dueDate: '',
    leadId: '',
    assignedTo: ''
  });

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter(t => {
      if (selectedId) return String(t.id) === selectedId;
      const matchesQ = !q || t.title.toLowerCase().includes(q) || (t.description || '').toLowerCase().includes(q);
      const matchesPriority = priorityFilter === 'all' || t.priority === priorityFilter;
      const matchesAssignee =
        assigneeFilter === 'all'
          ? true
          : assigneeFilter === 'mine'
          ? Boolean(user?.id && t.assignedTo === user.id)
          : assigneeFilter === 'unassigned'
          ? !t.assignedTo
          : t.assignedTo === assigneeFilter;
      return matchesQ && matchesPriority && matchesAssignee;
    });
  }, [tasks, selectedId, searchQuery, priorityFilter, assigneeFilter, user?.id]);



  const handleDragStart = (e, taskId) => {
    setDraggedTask(taskId);
    e.dataTransfer.setData('taskId', taskId);
  };

  const handleDragOver = (e, status) => {
    e.preventDefault();
    setDragOverStatus(status);
  };

  const handleDrop = (e, newStatus) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('taskId');
    if (taskId) {
      updateTask(taskId, { status: newStatus });
    }
    setDraggedTask(null);
    setDragOverStatus(null);
  };

  const openModal = (task = null, defaultStatus = 'todo') => {
    if (task) {
      setEditingTask(task);
      setFormData({
        title: task.title,
        description: task.description || '',
        priority: task.priority || 'medium',
        status: task.status || 'todo',
        dueDate: task.dueDate ? new Date(task.dueDate).toISOString().split('T')[0] : '',
        leadId: task.leadId || '',
        assignedTo: task.assignedTo || ''
      });
    } else {
      setEditingTask(null);
      setFormData({
        title: '',
        description: '',
        priority: 'medium',
        status: defaultStatus,
        dueDate: '',
        leadId: '',
        assignedTo: ''
      });
    }
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const taskData = {
      ...formData,
      dueDate: formData.dueDate ? new Date(formData.dueDate+'T12:00:00').toISOString() : null,
      leadId: formData.leadId ? Number(formData.leadId) : null,
      assignedTo: formData.assignedTo || null
    };

    if (editingTask) {
      if (!await updateTask(editingTask.id, taskData)) return;
    } else {
      if (!await addTask(taskData)) return;
    }
    setIsModalOpen(false);
  };

  const getPriorityColor = (p) => {
    if (p === 'high') return 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/15';
    if (p === 'medium') return 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/15';
    return 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/15';
  };

  const isOverdue = (task) =>
    task.dueDate && task.status !== 'completed' && new Date(task.dueDate) < new Date(new Date().setHours(0, 0, 0, 0));

  const matchesDue = (task, filter) => {
    if (selectedId || filter === 'all') return true;
    if (filter === 'overdue') return isOverdue(task);
    return task.status !== 'completed' && task.dueDate && new Date(task.dueDate).toDateString() === new Date().toDateString();
  };
  const getTasksByStatus = status => filteredTasks.filter(t => t.status === status && matchesDue(t, due));

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-5"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Team tasks</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {tasks.filter(t => t.status !== 'completed').length} open · {tasks.filter(isOverdue).length} overdue
          </p>
        </div>

        <div className={selectedId ? "hidden" : "flex items-center gap-2.5 flex-wrap"}>
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Filter tasks" placeholder="Filter tasks..."
              className="h-9 pl-9 pr-3 text-xs tether-input w-44 sm:w-56"
            />
          </div>
          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="h-9 px-3 text-xs tether-input cursor-pointer"
          >
            <option value="all">All Priorities</option>
            <option value="high">High Priority</option>
            <option value="medium">Medium Priority</option>
            <option value="low">Low Priority</option>
          </select>
          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            aria-label="Filter by assignee"
            className="h-9 px-3 text-xs tether-input cursor-pointer"
          >
            <option value="all">All Assignees</option>
            {user && <option value="mine">Assigned to Me</option>}
            <option value="unassigned">Unassigned</option>
            {orgMembers.map((member) => (
              <option key={member.userId} value={member.userId}>
                {member.displayName}
              </option>
            ))}
          </select>
          <button
            onClick={() => openModal(null, 'todo')}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-xl shadow-sm shadow-primary-500/20 transition-colors"
          >
            <Plus size={15} />
            New Task
          </button>
        </div>
      </div>

      {selectedId ? <div className="board-tools">
        <span>{filteredTasks.length ? 'Showing the selected task' : 'Task unavailable'}</span>
        <button onClick={() => { setParams({}); setDue('all'); setSearchQuery(''); setPriorityFilter('all'); setAssigneeFilter('all'); }}>Show all tasks</button>
      </div> : <div className="board-tools">
        {['all', 'today', 'overdue'].map(key => (
          <button key={key} aria-pressed={due === key} onClick={() => setDue(key)}>
            {{all:'All tasks', today:'Due today', overdue:'Overdue'}[key]} · {filteredTasks.filter(task => matchesDue(task,key)).length}
          </button>
        ))}
      </div>}
      {/* Board */}
      <div className="kanban overflow-x-auto pb-3">
        <div className="task-board grid grid-cols-3 gap-4">
          {STATUSES.map((column) => {
            const columnTasks = getTasksByStatus(column.id);
            const StatusIcon = column.icon;

            return (
              <div key={column.id} className="board-lane flex flex-col">
                <div className="rounded-t-2xl bg-white dark:bg-[#080808] border border-b-0 border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
                  <div className={`h-1 w-full ${column.bar}`} />
                  <div className="px-4 py-3 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <StatusIcon size={16} className={column.color} />
                      <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-100">{column.label}</h3>
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-white/[0.06] px-2 py-0.5 rounded-full">
                        {columnTasks.length}
                      </span>
                    </div>
                    <button
                      onClick={() => openModal(null, column.id)}
                      className="p-1 rounded-lg text-slate-400 hover:text-primary-600 dark:hover:text-primary-400 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
                      title={`Add task to ${column.label}`}
                    >
                      <Plus size={15} />
                    </button>
                  </div>
                </div>

                <div
                  onDragOver={(e) => handleDragOver(e, column.id)}
                  onDrop={(e) => handleDrop(e, column.id)}
                  onDragLeave={() => setDragOverStatus(null)}
                  className={`flex-1 overflow-y-auto p-3 space-y-2.5 rounded-b-2xl border border-t border-slate-200/80 dark:border-white/[0.08] transition-colors ${
                    dragOverStatus === column.id
                      ? 'bg-primary-50/50 dark:bg-primary-500/10'
                      : 'bg-slate-100/60 dark:bg-[#030303]'
                  }`}
                >
                  {isLoading && columnTasks.length === 0 && (
                    <div className="text-center py-8 text-xs text-slate-400">Loading tasks...</div>
                  )}

                  {!isLoading && columnTasks.length === 0 && (
                    <div className="text-center py-10 text-xs text-slate-400 border-2 border-dashed border-slate-200/80 dark:border-white/[0.06] rounded-xl">
                      Drop tasks here
                    </div>
                  )}

                  {columnTasks.map(task => {
                    const linkedLead = leads.find(l => l.id === task.leadId);
                    const assignee = task.assignedTo
                      ? orgMembers.find(m => m.userId === task.assignedTo)
                      : null;
                    const overdue = isOverdue(task);
                    const isDone = task.status === 'completed';

                    return (
                      <div
                        key={task.id}
                        draggable={canEditTask(task)}
                        onDragStart={(e) => handleDragStart(e, task.id)}
                        onDragEnd={() => { setDraggedTask(null); setDragOverStatus(null); }}
                        onClick={() => canEditTask(task) && openModal(task)}
                        className={`bg-white dark:bg-[#0a0a0a] p-3.5 rounded-lg border border-slate-200/80 dark:border-white/[0.09] cursor-grab active:cursor-grabbing hover:border-primary-300 dark:hover:border-primary-500/40 transition-all group ${
                          draggedTask === task.id ? 'opacity-50' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 mb-1.5">
                          <div className="flex items-start gap-2 min-w-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateTask(task.id, { status: isDone ? 'todo' : 'completed' });
                              }}
                              className="mt-0.5 flex-shrink-0 text-slate-400 hover:text-emerald-500 transition-colors"
                              disabled={!canEditTask(task)} title={isDone ? 'Reopen task' : 'Mark completed'}
                            >
                              {isDone ? (
                                <CheckCircle2 size={15} className="text-emerald-500" />
                              ) : (
                                <Circle size={15} />
                              )}
                            </button>
                            <h4 className={`text-xs font-semibold leading-snug transition-colors ${
                              isDone
                                ? 'line-through text-slate-400'
                                : 'text-slate-900 dark:text-white group-hover:text-primary-600 dark:group-hover:text-primary-400'
                            }`}>
                              {task.title}
                            </h4>
                          </div>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-semibold capitalize flex-shrink-0 ${getPriorityColor(task.priority)}`}>
                            {task.priority}
                          </span>
                        </div>

                        {task.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mb-3">
                            {task.description}
                          </p>
                        )}

                        {(task.dueDate || linkedLead || assignee) && (
                          <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-slate-100 dark:border-white/[0.06] flex-wrap">
                            <div className="flex items-center gap-2.5 flex-wrap">
                              {task.dueDate && (
                                <div className={`flex items-center gap-1 text-[11px] font-medium ${
                                  overdue ? 'text-rose-500' : 'text-slate-500 dark:text-slate-400'
                                }`}>
                                  <Calendar size={11} />
                                  <span>{overdue ? 'Overdue · ' : ''}{new Date(task.dueDate).toLocaleDateString()}</span>
                                </div>
                              )}
                              {assignee && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.06] text-[10px] font-medium text-slate-600 dark:text-slate-300 max-w-[130px]">
                                  <User size={10} className="flex-shrink-0 text-slate-400" />
                                  <span className="truncate">{assignee.displayName}</span>
                                </span>
                              )}
                            </div>
                            {linkedLead && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigate(`/leads/${linkedLead.id}`);
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-primary-600 dark:text-primary-400 hover:underline max-w-[160px]"
                              >
                                <LinkIcon size={11} className="flex-shrink-0" />
                                <span className="truncate">{linkedLead.name}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Task Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div
            onClick={() => setIsModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#0a0a0a] rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 dark:border-white/10 flex flex-col max-h-[90vh]"
            >
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-white/10">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {editingTask ? 'Edit Task' : 'New Task'}
                </h3>
                <div className="flex items-center gap-1">
                  {editingTask && (
                    <button
                      disabled={!canDeleteTask(editingTask)} onClick={async () => { if (window.confirm("Delete this task?") && await deleteTask(editingTask.id)) setIsModalOpen(false); }}
                      className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15 rounded-xl transition-colors"
                      title="Delete task"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                  <button
                    onClick={() => setIsModalOpen(false)}
                    className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 rounded-xl transition-colors"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="p-6 overflow-y-auto">
                <form id="task-form" onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                      Task Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.title}
                      onChange={e => setFormData({ ...formData, title: e.target.value })}
                      className="w-full h-10 px-3.5 text-xs tether-input"
                      placeholder="e.g., Follow up with decision maker"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                      Description
                    </label>
                    <textarea
                      rows={3}
                      value={formData.description}
                      onChange={e => setFormData({ ...formData, description: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-xs tether-input resize-none"
                      placeholder="Add context or next steps..."
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                        Status
                      </label>
                      <select
                        value={formData.status}
                        onChange={e => setFormData({ ...formData, status: e.target.value })}
                        className="w-full h-9 px-3 text-xs tether-input"
                      >
                        {STATUSES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                        Priority
                      </label>
                      <select
                        value={formData.priority}
                        onChange={e => setFormData({ ...formData, priority: e.target.value })}
                        className="w-full h-9 px-3 text-xs tether-input"
                      >
                        {PRIORITIES.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                        Due Date
                      </label>
                      <input
                        type="date"
                        value={formData.dueDate}
                        onChange={e => setFormData({ ...formData, dueDate: e.target.value })}
                        className="w-full h-9 px-3 text-xs tether-input"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                        <User size={12} />
                        Assignee
                      </label>
                      <select
                        value={formData.assignedTo}
                        onChange={e => setFormData({ ...formData, assignedTo: e.target.value })}
                        className="w-full h-9 px-3 text-xs tether-input"
                      >
                        <option value="">Unassigned</option>
                        {orgMembers.map(member => (
                          <option key={member.userId} value={member.userId}>
                            {member.displayName} ({member.role})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                        <LinkIcon size={12} />
                        Link to Lead
                      </label>
                      <select
                        value={formData.leadId}
                        onChange={e => setFormData({ ...formData, leadId: e.target.value })}
                        className="w-full h-9 px-3 text-xs tether-input"
                      >
                        <option value="">-- No Lead --</option>
                        {leads.map(l => (
                          <option key={l.id} value={l.id}>
                            {l.name} ({l.companyName || l.email || l.phone})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </form>
              </div>

              <div className="px-6 py-4 border-t border-slate-100 dark:border-white/10 flex justify-end gap-2 bg-slate-50/50 dark:bg-white/[0.02]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="task-form"
                  className="px-5 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-xl shadow-sm"
                >
                  {editingTask ? 'Save Changes' : 'Create Task'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
