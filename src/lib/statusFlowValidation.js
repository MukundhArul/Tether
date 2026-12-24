/**
 * Valid status transitions for CRM leads
 * Defines which statuses can follow which statuses
 */
export const VALID_STATUS_FLOWS = {
  'New': ['Contacted', 'Lost'],
  'Contacted': ['Demo/Help Scheduled', 'Negotiating', 'Lost'],
  'Demo/Help Scheduled': ['Negotiating', 'Bought', 'Lost'],
  'Negotiating': ['Bought', 'Lost'],
  'Bought': ['Lost'], // Can mark as lost if deal fell through
  'Lost': ['Contacted', 'New'], // Can revive a lost lead
};

/**
 * Check if a status transition is valid
 * @param {string} currentStatus - Current lead status
 * @param {string} newStatus - Desired new status
 * @returns {Object} {isValid: boolean, reason?: string}
 */
export const isValidStatusTransition = (currentStatus, newStatus) => {
  if (currentStatus === newStatus) {
    return { isValid: true };
  }

  const allowedTransitions = VALID_STATUS_FLOWS[currentStatus];

  if (!allowedTransitions) {
    return { isValid: false, reason: `Unknown status: ${currentStatus}` };
  }

  const isValid = allowedTransitions.includes(newStatus);

  if (!isValid) {
    return {
      isValid: false,
      reason: `Cannot transition from "${currentStatus}" to "${newStatus}". Valid options: ${allowedTransitions.join(', ')}`
    };
  }

  return { isValid: true };
};

/**
 * Get valid next statuses for a given status
 */
export const getValidNextStatuses = (currentStatus) => {
  return VALID_STATUS_FLOWS[currentStatus] || [];
};

/**
 * Get transition hint/reason message
 */
export const getTransitionHint = (currentStatus, newStatus) => {
  const hints = {
    'New->Contacted': 'Lead has been reached',
    'Contacted->Demo/Help Scheduled': 'Demo or help session arranged',
    'Contacted->Negotiating': 'Ready to discuss terms',
    'Demo/Help Scheduled->Negotiating': 'Moving to negotiation phase',
    'Demo/Help Scheduled->Bought': 'Lead has purchased',
    'Negotiating->Bought': 'Deal closed successfully',
    'New->Lost': 'Lead not interested',
    'Contacted->Lost': 'Lead no longer interested',
    'Demo/Help Scheduled->Lost': 'Lead lost after demo',
    'Negotiating->Lost': 'Deal fell through',
    'Bought->Lost': 'Marking deal as lost after issues',
    'Lost->Contacted': 'Reaching out to revive lead',
    'Lost->New': 'Resetting lead status',
  };

  return hints[`${currentStatus}->${newStatus}`] || '';
};
