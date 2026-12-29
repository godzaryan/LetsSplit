export function money(symbol: string, value: number) {
  return symbol + value.toLocaleString(symbol === '₹' ? 'en-IN' : 'en-US', {
    maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
  });
}

export function symbolFor(currency: string) {
  return ({ INR: '₹', USD: '$', EUR: '€', GBP: '£' } as Record<string,string>)[currency] ?? currency + ' ';
}

// Keep historical ledger rows and labels. Retire only the old tracking templates.
export function isTrackingTemplate(name: string) {
  return /^(maid|cylinder)$/i.test(name.trim());
}
