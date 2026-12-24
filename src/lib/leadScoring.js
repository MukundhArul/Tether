const HIGH_INTENT_SOURCES = new Set(['Referral', 'Google Ads', 'LinkedIn']);

/**
 * Compute a deterministic 1-10 lead quality score from profile completeness and channel intent.
 */
export function calculateLeadScore(leadData = {}) {
  let score = 4;

  if ((leadData.email || '').trim()) score += 2;
  if ((leadData.companyName || '').trim() && leadData.companyName !== 'Not specified') score += 1;
  if ((leadData.serviceType || '').trim() && leadData.serviceType !== 'Not specified') score += 1;
  if (Number(leadData.revenue) > 0) score += 1;
  if (HIGH_INTENT_SOURCES.has(leadData.source)) score += 1;

  return Math.max(1, Math.min(10, score));
}
