import { describe, it, expect } from 'vitest';
import { sanitizeUserError } from './error-sanitizer';

describe('sanitizeUserError', () => {
  it('preserves clean user-facing validation and payment messages', () => {
    expect(sanitizeUserError('Coupon code has expired.')).toBe('Coupon code has expired.');
    expect(sanitizeUserError(new Error('Your card was declined.'))).toBe('Your card was declined.');
    expect(sanitizeUserError({ error: 'Invalid username or password.' })).toBe('Invalid username or password.');
  });

  it('strips WordPress HTML tags and leading Error prefix', () => {
    expect(
      sanitizeUserError('<strong>Error:</strong> The password you entered is incorrect.')
    ).toBe('The password you entered is incorrect.');
  });

  it('masks network and timeout failures with a friendly connection message', () => {
    expect(sanitizeUserError(new TypeError('Failed to fetch'))).toBe(
      "We're having trouble connecting right now. Please check your connection and try again."
    );
    expect(sanitizeUserError(new Error('Request timed out after 8000ms'))).toBe(
      "We're having trouble connecting right now. Please check your connection and try again."
    );
  });

  it('hides HTML pages, JSON parse errors, stack traces, and internal backend details', () => {
    const fallback = 'Unable to complete checkout. Please try again.';
    expect(sanitizeUserError('<!DOCTYPE html><html><body>502 Bad Gateway</body></html>', fallback)).toBe(
      "We're having trouble connecting right now. Please check your connection and try again."
    );
    expect(sanitizeUserError('Unexpected token < in JSON at position 0', fallback)).toBe(fallback);
    expect(sanitizeUserError('Failed to upload logo files to WordPress: 500', fallback)).toBe(fallback);
    expect(sanitizeUserError('WooCommerce order creation failed at Object.<anonymous> (order.ts:10)', fallback)).toBe(
      fallback
    );
    expect(sanitizeUserError('Missing sessionId', fallback)).toBe(fallback);
    expect(sanitizeUserError('{"code":"rest_forbidden"}', fallback)).toBe(fallback);
  });

  it('replaces overly long raw messages with the fallback', () => {
    const longTrace = 'x'.repeat(250);
    expect(sanitizeUserError(longTrace, 'Please try again.')).toBe('Please try again.');
  });
});
