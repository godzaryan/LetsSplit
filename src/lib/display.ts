export function money(symbol: string, value: number) {
  return symbol + value.toLocaleString(symbol === '₹' ? 'en-IN' : 'en-US', {
    maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
  });
}

export function symbolFor(currency: string) {
  return ({ INR: '₹', USD: '$', EUR: '€', GBP: '£' } as Record<string,string>)[currency] ?? currency + ' ';
}

export function errorMessage(error: unknown, fallback: string) {
  return error && typeof error === 'object' && 'message' in error && typeof error.message === 'string' && error.message
    ? error.message : fallback;
}
