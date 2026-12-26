/** Mirrors backend/app/schemas and docs/API.md. */
export type Lang = 'en' | 'ne';
export type RiskLevel = 'low' | 'moderate' | 'high' | 'unknown';
export type Severity = 'info' | 'low' | 'moderate' | 'high';
export type ScanType = 'url' | 'message' | 'email' | 'phone' | 'media' | 'qr';

export const CATEGORIES = [
  'phishing', 'wallet_reward', 'banking', 'otp', 'employment', 'foreign_employment', 'shopping', 'delivery', 'investment',
  'lottery', 'social_media', 'impersonation', 'romance', 'support_call', 'trading', 'gaming', 'loan_refund',
  'account_suspension', 'qr_payment', 'government', 'misinformation', 'fake_screenshot', 'other',
] as const;
export type Category = (typeof CATEGORIES)[number];

export const PROVINCES = ['koshi', 'madhesh', 'bagmati', 'gandaki', 'lumbini', 'karnali', 'sudurpashchim'] as const;
export type Province = (typeof PROVINCES)[number];

export const REPORT_TYPES = ['phone', 'url', 'email', 'social', 'payment', 'other'] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export type IncidentType = 'money' | 'otp' | 'password' | 'malware' | 'account' | 'impersonation' | 'blackmail';

export interface Indicator {
  code: string;
  title: string;
  severity: Severity;
  evidence: string;
  description: string;
}

export interface ScanResult {
  success: true;
  scan_type: ScanType;
  risk_score: number | null;
  risk_level: RiskLevel;
  summary: string;
  indicators: Indicator[];
  recommendations: string[];
  analysis_method: string;
  limitations: string[];
  is_demo: boolean;
  ai_status: 'not_requested' | 'used' | 'unavailable';
  ai: { explanation: string; category: string; recommendations: string[] } | null;
  details: Record<string, unknown>;
}

/** One line of the link scanner's live answer. */
export interface LinkStep {
  step: 'read' | 'service' | 'result';
  domain?: string;
  tests?: unknown[];
  phishing_lists?: unknown[];
  services?: string[];
  source?: string;
  state?: string;
  ms?: number | null;
  result?: ScanResult;
}

export interface Report {
  id: number;
  scam_type: ReportType;
  scam_category: Category;
  masked_identifier: string | null;
  description: string;
  province: Province | null;
  created_at: string;
  verification_status: string;
  is_demo: boolean;
}

export interface Stats {
  total: number;
  by_category: { key: Category; count: number }[];
  by_province: { key: Province; count: number }[];
  trend: { date: string; count: number }[];
  is_demo: boolean;
}

export interface Question {
  id: string;
  module: 'scams' | 'otp' | 'phishing' | 'links' | 'payments';
  difficulty: 'easy' | 'medium' | 'hard';
  xp: number;
  question: string;
  choices: string[];
}

export interface QuizResult {
  id: string;
  correct: boolean;
  answer: number;
  explanation: string;
}

export interface EmergencyPlan {
  incident_type: IncidentType;
  title: string;
  steps: string[];
  evidence: string[];
  contacts: { name: string; phones: string[]; email: string | null; url: string }[];
  contacts_checked_on: string;
}

export interface Health {
  status: string;
  ai_available: boolean;
  reputation_available: boolean; temporary_storage: boolean; max_upload_mb: number;
}

/** The separate detector service (detector/). A null score means "not scored", never zero. */
export type ModelStatus = 'scored' | 'unavailable' | 'error';

export interface DetectorHealth {
  models: { pixel: boolean; face: boolean };
  /** Sent by the hosted detector, which accepts smaller uploads. */
  max_upload_mb?: number;
}

export interface DeepFrame {
  frame: number;
  seconds: number | null;
  watermark: { status: 'exact_match' | 'no_exact_match' | 'too_small' };
  pixel: { status: ModelStatus; score?: number };
  deepfake: { status: ModelStatus | 'no_face' | 'partial'; faces: { status: ModelStatus; score?: number }[] };
  visible: { status: 'matched' | 'no_match' | 'error' | 'unavailable'; matches: { labels: string[] }[] };
}

export interface DeepReport {
  kind: 'image' | 'video';
  frames_checked: number;
  model_ready: { pixel: boolean; face: boolean };
  /** Unverified clues read from the file itself. */
  metadata: {
    status: 'scanned' | 'partial';
    keywords: string[];
    source_markers: string[];
    c2pa_hint: boolean;
    matched_locations: string[];
    raw_scan_truncated: boolean;
  };
  summary: {
    visible: { labels: string[]; frames_read: number; matched_frames: number[] };
    watermark_frames: number[];
    pixel: { scored: number; median: number | null };
    deepfake: { scored: number; peak: number | null };
  };
  frames: DeepFrame[];
}
