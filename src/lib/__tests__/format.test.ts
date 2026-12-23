import {
  formatCurrency,
  formatTokenAmount,
  formatDate,
  formatDateTime,
  formatAddress,
  formatPercentage,
} from '../format';

describe('formatCurrency', () => {
  it('converts raw Stellar stroops (10^-7) to USD currency by default', () => {
    expect(formatCurrency(10_000_000)).toBe('$1.00');
    expect(formatCurrency(25_500_000)).toBe('$2.55');
    expect(formatCurrency('1000000000')).toBe('$100.00');
  });

  it('formats pre-calculated USD amounts when isRaw is false', () => {
    expect(formatCurrency(1234.5, false)).toBe('$1,234.50');
    expect(formatCurrency('99.99', false)).toBe('$99.99');
  });

  it('handles zero, negative numbers, and extremely large numbers', () => {
    expect(formatCurrency(0)).toBe('$0.00');
    expect(formatCurrency(0, false)).toBe('$0.00');
    expect(formatCurrency(-50_000_000)).toBe('-$5.00');
    expect(formatCurrency(-42.5, false)).toBe('-$42.50');
    expect(formatCurrency(10_000_000_000_000_000)).toBe('$1,000,000,000.00');
  });

  it('returns $0.00 for NaN or invalid numeric strings', () => {
    expect(formatCurrency(NaN)).toBe('$0.00');
    expect(formatCurrency('not-a-number')).toBe('$0.00');
    expect(formatCurrency('')).toBe('$0.00');
  });
});

describe('formatTokenAmount', () => {
  it('converts Stellar stroops (10^-7) to whole XLM and fractional amounts', () => {
    expect(formatTokenAmount(10_000_000)).toBe('1');
    expect(formatTokenAmount(1)).toBe('0.0000001');
    expect(formatTokenAmount(123_456_789)).toBe('12.3456789');
    expect(formatTokenAmount('50000000')).toBe('5');
  });

  it('supports custom decimal precisions', () => {
    expect(formatTokenAmount(1_500_000, 6)).toBe('1.5');
    expect(formatTokenAmount(250, 2)).toBe('2.5');
    expect(formatTokenAmount(42, 0)).toBe('42');
  });

  it('handles zero, negative numbers, and extremely large numbers', () => {
    expect(formatTokenAmount(0)).toBe('0');
    expect(formatTokenAmount(-25_000_000)).toBe('-2.5');
    expect(formatTokenAmount(10_000_000_000_000_000)).toBe('1,000,000,000');
  });

  it('returns 0 for NaN or invalid string inputs', () => {
    expect(formatTokenAmount(NaN)).toBe('0');
    expect(formatTokenAmount('invalid')).toBe('0');
  });
});

describe('formatDate', () => {
  it('formats 10-digit Unix timestamps (seconds) and 13-digit timestamps (milliseconds)', () => {
    const expected = new Date(1700000000 * 1000).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    expect(formatDate(1700000000)).toBe(expected);
    expect(formatDate('1700000000')).toBe(expected);
    expect(formatDate(1700000000000)).toBe(expected);
    expect(formatDate('1700000000000')).toBe(expected);
  });

  it('returns Invalid Date for NaN, invalid strings, or out-of-range timestamps', () => {
    expect(formatDate(NaN)).toBe('Invalid Date');
    expect(formatDate('not-a-date')).toBe('Invalid Date');
    expect(formatDate(Number.MAX_SAFE_INTEGER)).toBe('Invalid Date');
  });
});

describe('formatDateTime', () => {
  it('formats 10-digit and 13-digit timestamps with date and time', () => {
    const expected = new Date(1700000000 * 1000).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    expect(formatDateTime(1700000000)).toBe(expected);
    expect(formatDateTime('1700000000000')).toBe(expected);
  });

  it('returns Invalid Date for NaN, invalid strings, or out-of-range timestamps', () => {
    expect(formatDateTime(NaN)).toBe('Invalid Date');
    expect(formatDateTime('invalid')).toBe('Invalid Date');
    expect(formatDateTime(Number.MAX_SAFE_INTEGER)).toBe('Invalid Date');
  });
});

describe('formatAddress', () => {
  it('truncates Stellar and Ethereum addresses to first 6 and last 4 characters', () => {
    expect(formatAddress('GABCDEFGHIJKLMNOPQRSTUVWXYZ')).toBe('GABCDE...WXYZ');
    expect(formatAddress('GBBD67IF633ZHJ2CCYBT6RILOY7Y6S6M5SOW2S2ZQRAGI7XRYB2TOC6S')).toBe(
      'GBBD67...OC6S'
    );
    expect(formatAddress('0x1234567890abcdef1234567890abcdef12345678')).toBe('0x1234...5678');
  });

  it('truncates at the 12-character boundary and preserves shorter or empty strings', () => {
    expect(formatAddress('123456789012')).toBe('123456...9012');
    expect(formatAddress('12345678901')).toBe('12345678901');
    expect(formatAddress('GABC')).toBe('GABC');
    expect(formatAddress('')).toBe('');
  });
});

describe('formatPercentage', () => {
  it('formats APY and fractional yield percentages with default and custom decimals', () => {
    expect(formatPercentage(5.5)).toBe('5.5%');
    expect(formatPercentage('12.345', 2)).toBe('12.35%');
    expect(formatPercentage(8.75, 0)).toBe('9%');
  });

  it('handles zero, negative yields, extremely large numbers, and NaN', () => {
    expect(formatPercentage(0)).toBe('0.0%');
    expect(formatPercentage(-2.34, 2)).toBe('-2.34%');
    expect(formatPercentage(1000000, 1)).toBe('1000000.0%');
    expect(formatPercentage(NaN)).toBe('0%');
    expect(formatPercentage('invalid')).toBe('0%');
  });
});
