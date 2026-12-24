/**
 * Check for duplicate leads by email or phone
 * @param {Array} leads - All leads
 * @param {string} email - Email to check
 * @param {string} phone - Phone to check
 * @param {number} excludeLeadId - Lead ID to exclude from check (for edit scenarios)
 * @returns {Object} {hasDuplicate: boolean, duplicates: Array<{lead, matchType}>}
 */
export const findDuplicateLeads = (leads, email, phone, excludeLeadId = null) => {
  const duplicates = [];
  const emailNorm = email?.toLowerCase().trim();
  const phoneNorm = phone?.trim();

  for (const lead of leads) {
    // Skip the lead being edited
    if (excludeLeadId && lead.id === excludeLeadId) continue;

    // Check email match
    if (emailNorm && lead.email?.toLowerCase().trim() === emailNorm) {
      duplicates.push({ lead, matchType: 'email' });
    }
    // Check phone match
    else if (phoneNorm && lead.phone?.trim() === phoneNorm) {
      duplicates.push({ lead, matchType: 'phone' });
    }
  }

  return {
    hasDuplicate: duplicates.length > 0,
    duplicates: duplicates
  };
};

/**
 * Format duplicate warning message
 */
export const getDuplicateWarningMessage = (duplicates) => {
  if (duplicates.length === 0) return '';

  const emails = duplicates.filter(d => d.matchType === 'email').map(d => d.lead.name);
  const phones = duplicates.filter(d => d.matchType === 'phone').map(d => d.lead.name);

  let message = 'Potential duplicate found:\n';
  if (emails.length > 0) {
    message += `• Email match: ${emails.join(', ')}\n`;
  }
  if (phones.length > 0) {
    message += `• Phone match: ${phones.join(', ')}`;
  }

  return message;
};
