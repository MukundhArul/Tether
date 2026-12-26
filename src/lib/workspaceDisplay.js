export const currencies = ['INR', 'USD', 'EUR', 'GBP', 'CAD', 'AUD'];

export function workspaceDisplay(org) {
  const currency = currencies.includes(org?.currency) ? org.currency : 'INR';
  const formatter = new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return {
    currency,
    money: formatter.format,
    symbol: formatter.formatToParts(1).find((part) => part.type === 'currency').value,
    stageName: (stage, fallback = stage) => org?.stage_labels?.[stage] || fallback,
  };
}

export const salesStages = [
  { id: 'New', label: 'New' },
  { id: 'Contacted', label: 'Contacted' },
  { id: 'Demo/Help Scheduled', label: 'Demo scheduled' },
  { id: 'Negotiating', label: 'Negotiating' },
  { id: 'Bought', label: 'Bought' },
  { id: 'Lost', label: 'Lost' },
];
