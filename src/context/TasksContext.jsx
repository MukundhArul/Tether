import React, { createContext, useContext } from 'react';
import { useAuth } from './AuthContext';
import { useWorkspaceRows } from '../lib/workspace';

const TasksContext = createContext();

function hydrateTask(record) {
  return {
    id: record.id,
    orgId: record.org_id,
    title: record.title,
    description: record.description,
    status: record.status,
    priority: record.priority,
    dueDate: record.due_date,
    assignedTo: record.assigned_to,
    leadId: record.lead_id,
    createdBy: record.created_by,
    createdAt: record.created_at,
    updatedAt: record.updated_at,
  };
}

export function TasksProvider({ children }) {
  const { user, currentOrg, orgRole } = useAuth();
  const store = useWorkspaceRows('tasks', currentOrg.id);
  const tasks = React.useMemo(() => store.rows.map(hydrateTask), [store.rows]);
  const canDeleteTask = (task) => ['admin', 'owner'].includes(orgRole) || task.createdBy === user.id;
  const canEditTask = (task) => canDeleteTask(task) || task.assignedTo === user.id;
  const original = (id) => store.rows.find((row) => row.id === id);
  function fields(data) {
    const { title, description, status, priority, dueDate, assignedTo, leadId } = data;
    return {
      title,
      description,
      status,
      priority,
      due_date: dueDate,
      assigned_to: assignedTo,
      lead_id: leadId,
    };
  }
  async function addTask(data) {
    const result = await store.write('insert', {
      ...fields(data),
      org_id: currentOrg.id,
      created_by: user.id,
    });
    return result && hydrateTask(result);
  }
  const updateTask = (id, data) => original(id) && store.write('update', fields(data), original(id));
  const deleteTask = (id) => original(id) && store.write('delete', undefined, original(id));
  return (
    <TasksContext.Provider
      value={{
        tasks,
        addTask,
        updateTask,
        deleteTask,
        canEditTask,
        canDeleteTask,
        isLoading: store.isLoading,
        syncError: store.syncError,
        clearSyncError: store.clearSyncError,
      }}
    >
      {children}
    </TasksContext.Provider>
  );
}
export const useTasks = () => useContext(TasksContext);
