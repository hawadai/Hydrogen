import type { Category, Indicator } from '../types/api';

/** Best-guess category to pre-select on the report form. */
export function categoryFor(indicators: Indicator[]): Category {
  const codes = new Set(indicators.map((i) => i.code));
  const rules: [string, Category][] = [
    ['otp_request', 'otp'], ['job_offer', 'employment'], ['investment_scheme', 'investment'], ['unexpected_reward', 'wallet_reward'],
    ['qr_payment', 'qr_payment'], ['payment_claim', 'fake_screenshot'], ['brand_impersonation', 'impersonation'],
    ['lookalike_domain', 'impersonation'], ['misinformation_hook', 'misinformation'], ['credential_request', 'banking'],
  ];
  return rules.find(([code]) => codes.has(code))?.[1] ?? 'other';
}
