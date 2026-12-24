export const STAGE_PROBABILITIES = {
  New: 0.1,
  Contacted: 0.25,
  'Demo/Help Scheduled': 0.5,
  Negotiating: 0.75,
  Bought: 1,
  Lost: 0,
};

export const LOST_REASONS = [
  'Budget / Pricing',
  'Timing / Not Ready',
  'Chose Competitor',
  'No Response / Ghosted',
  'Missing Feature / Fit',
];

export function getClosedTime(lead) {
  const action = lead.status === 'Bought' ? 'Deal Closed' : 'Lead Marked Lost';
  const event = lead.timeline?.findLast(item => item.action === action);
  return Date.parse(lead.closedAt || event?.createdAt || '');
}

/**
 * Computes stage-weighted open forecast, open pipeline value, and current-month closed revenue.
 */
export function computeWeightedForecast(leads = [], now = new Date()) {
  const activeLeads = (leads || []).filter((l) => !l.archived);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

  let openPipelineRevenue = 0;
  let weightedOpenRevenue = 0;
  let closedWonRevenue = 0;
  let wonThisMonthRevenue = 0;
  const byStage = {};

  activeLeads.forEach((lead) => {
    const status = lead.status || 'New';
    const revenue = Math.max(0, Number(lead.revenue) || 0);
    const weight = STAGE_PROBABILITIES[status] ?? 0;

    if (!byStage[status]) {
      byStage[status] = { count: 0, raw: 0, weighted: 0, weight };
    }
    byStage[status].count += 1;
    byStage[status].raw += revenue;
    byStage[status].weighted += revenue * weight;

    if (status === 'Bought') {
      closedWonRevenue += revenue;
      if (getClosedTime(lead) >= monthStart && getClosedTime(lead) <= now.getTime()) {
        wonThisMonthRevenue += revenue;
      }
    } else if (status !== 'Lost') {
      openPipelineRevenue += revenue;
      weightedOpenRevenue += revenue * weight;
    }
  });

  return {
    openPipelineRevenue: Math.round(openPipelineRevenue),
    weightedOpenRevenue: Math.round(weightedOpenRevenue),
    closedWonRevenue: Math.round(closedWonRevenue),
    wonThisMonthRevenue: Math.round(wonThisMonthRevenue),
    byStage,
  };
}

/**
 * Aggregates Lost leads by lostReason with deal counts and lost revenue totals.
 */
export function computeLostReasonBreakdown(leads = []) {
  const lostLeads = (leads || []).filter((l) => !l.archived && l.status === 'Lost');
  const map = new Map();

  lostLeads.forEach((lead) => {
    const reason = (lead.lostReason || '').trim() || 'Unspecified';
    const current = map.get(reason) || { reason, count: 0, value: 0 };
    current.count += 1;
    current.value += Math.max(0, Number(lead.revenue) || 0);
    map.set(reason, current);
  });

  return Array.from(map.values()).sort((a, b) => b.count - a.count || b.value - a.value);
}
