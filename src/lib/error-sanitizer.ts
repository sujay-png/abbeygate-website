const DEFAULT_FALLBACK = 'Something went wrong. Please try again.';
const NETWORK_FALLBACK =
  "We're having trouble connecting right now. Please check your connection and try again.";

const MAX_USER_MESSAGE_LENGTH = 220;

const NETWORK_PATTERNS: RegExp[] = [
  /\b(failed to fetch|fetch failed|networkerror|network error|load failed|network request failed)\b/i,
  /\b(timed?\s*out|timeout|econnrefused|econnreset|enotfound|etimedout|502|503|504)\b/i,
];

const TECHNICAL_PATTERNS: RegExp[] = [
  /<!doctype|<html|<head|<body|<script/i,
  /\b(fatal error|parse error|uncaught|stack trace|syntaxerror|typeerror|referenceerror|rangeerror)\b/i,
  /\b(econnrefused|econnreset|enotfound|etimedout|err_network|aborterror)\b/i,
  /\b(unexpected token|is not valid json|json\.parse|unexpected end of json)\b/i,
  /\b(wordpress|wp-json|woocommerce|wp_headless_secret|upstash|redis|sql|postgres|mysql|prisma|sentry|node_modules)\b/i,
  /\b(paymentintent|payment_intent|client_secret|sessionid|session_id|api[_ ]?key|secret|webhook)\b/i,
  /\b(internal server error|bad gateway|service unavailable|gateway timeout|invalid response from backend|failed to submit form to backend|server configuration error)\b/i,
  /\b(http|status(\s+code)?)\s*[45]\d{2}\b/i,
  /https?:\/\/[^\s]+/i,
  /\bat\s+[a-z0-9_$.]+\s*\(/i,
  /^\s*[\[{]/,
];

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&apos;|&rsquo;|&lsquo;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

function extractErrorMessage(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message || '';
  if (error && typeof error === 'object') {
    const record = error as Record<string, unknown>;
    if (typeof record.error === 'string') return record.error;
    if (typeof record.message === 'string') return record.message;
  }
  return '';
}

/**
 * Filters raw technical, backend, HTML, and stack-trace errors into clean,
 * customer-safe messages before displaying them in UI banners or API responses.
 */
export function sanitizeUserError(
  error: unknown,
  fallback: string = DEFAULT_FALLBACK,
): string {
  const raw = extractErrorMessage(error);
  if (!raw || !raw.trim()) return fallback;

  // Strip HTML tags (e.g. WordPress "<strong>Error:</strong> ..." or 502 HTML pages)
  const stripped = decodeHtmlEntities(raw.replace(/<[^>]*>/g, ' '))
    .replace(/^\s*error\s*:\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!stripped) return fallback;

  // Reject oversized dumps or technical traces/infra references first
  if (stripped.length > MAX_USER_MESSAGE_LENGTH) {
    return NETWORK_PATTERNS.some((re) => re.test(stripped)) ? NETWORK_FALLBACK : fallback;
  }

  if (TECHNICAL_PATTERNS.some((re) => re.test(stripped))) {
    return NETWORK_PATTERNS.some((re) => re.test(stripped)) ? NETWORK_FALLBACK : fallback;
  }

  if (NETWORK_PATTERNS.some((re) => re.test(stripped))) {
    return NETWORK_FALLBACK;
  }

  return stripped;
}
