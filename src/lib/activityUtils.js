/**
 * Calculate days since last activity
 * @param {Array} timeline - Lead timeline array
 * @returns {number} Days since last activity, or -1 if no timeline
 */
export const getDaysSinceLastActivity = (timeline) => {
  if (!timeline || timeline.length === 0) return -1;

  const lastActivity = timeline[timeline.length - 1];
  if (!lastActivity.createdAt) return -1;

  const lastActivityDate = new Date(lastActivity.createdAt);
  const now = new Date();
  const diffTime = Math.abs(now - lastActivityDate);
  const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

  return diffDays;
};

/**
 * Get activity reminder status
 * @param {number} daysSince - Days since last activity
 * @returns {Object} {status: 'hot'|'warm'|'cold', label: string, color: string}
 */
export const getActivityReminderStatus = (daysSince) => {
  if (daysSince === -1) {
    return { status: 'no-activity', label: 'No activity', color: 'gray' };
  }

  if (daysSince <= 3) {
    return { status: 'hot', label: 'Recently contacted', color: 'green' };
  } else if (daysSince <= 7) {
    return { status: 'warm', label: `${daysSince} days since contact`, color: 'amber' };
  } else if (daysSince <= 14) {
    return { status: 'cold', label: `${daysSince} days since contact`, color: 'orange' };
  } else {
    return { status: 'freezing', label: `⚠️ ${daysSince} days - Follow up needed`, color: 'red' };
  }
};

/**
 * Get color classes for activity status
 */
export const getActivityColorClasses = (status) => {
  const colorMap = {
    'green': { bg: 'bg-green-50', text: 'text-green-700', border: 'border-green-200' },
    'amber': { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
    'orange': { bg: 'bg-orange-50', text: 'text-orange-700', border: 'border-orange-200' },
    'red': { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200' },
    'gray': { bg: 'bg-gray-50', text: 'text-gray-700', border: 'border-gray-200' },
  };
  return colorMap[status] || colorMap['gray'];
};
