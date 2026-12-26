import type { Category, Indicator } from '../types/api';

/** Best-guess category to pre-select on the report form. */
export function categoryFor(indicators: Indicator[]): Category {
  const codes = new Set(indicators.map((i) => i.code));
  const rules: [string, Category][] = [
    ['login_qr', 'otp'], ['code_trick', 'otp'], ['card_details', 'banking'], ['parcel_fee', 'delivery'], ['loan_fee', 'loan_refund'],
    ['refund_trick', 'loan_refund'], ['romance_story', 'romance'], ['official_threat', 'government'], ['service_cutoff', 'government'],
    ['family_emergency', 'impersonation'], ['page_threat', 'account_suspension'], ['prepaid_only', 'shopping'], ['job_fee', 'employment'],
    ['task_job', 'employment'], ['fast_profit', 'investment'], ['blackmail', 'other'], ['crypto_payment', 'investment'],
    ['otp_request', 'otp'], ['job_offer', 'employment'], ['investment_scheme', 'investment'], ['unexpected_reward', 'wallet_reward'],
    ['qr_payment', 'qr_payment'], ['payment_claim', 'fake_screenshot'], ['brand_impersonation', 'impersonation'],
    ['lookalike_domain', 'impersonation'], ['misinformation_hook', 'misinformation'], ['credential_request', 'banking'],
  ];
  return rules.find(([code]) => codes.has(code))?.[1] ?? 'other';
}
