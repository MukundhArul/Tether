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
