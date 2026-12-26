/**
 * Deletion request letters. Built in the browser, so the name and email typed here are never sent to
 * our server. Letters are in English, which is what most organisations accept.
 */
export const LETTERS = ['general', 'gdpr', 'uk_gdpr', 'ccpa', 'broker', 'account', 'search'] as const;
export type Letter = (typeof LETTERS)[number];

export interface LetterInput {
  type: Letter;
  organisation: string;
  name: string;
  email: string;
  data: string[];
  links: string;
}

const SUBJECT: Record<Letter, string> = {
  general: 'Request to delete my personal data',
  gdpr: 'Erasure request under Article 17 GDPR',
  uk_gdpr: 'Erasure request under Article 17 UK GDPR',
  ccpa: 'Request to delete my personal information under the CCPA/CPRA',
  broker: 'Opt-out and deletion request',
  account: 'Request to delete my account and data',
  search: 'Request to remove a search result',
};

const ASK: Record<Letter, string> = {
  general: 'Please delete the personal data you hold about me that is listed below.',
  gdpr: 'Under Article 17 of the General Data Protection Regulation, I ask you to erase the personal data listed below. Please also tell the recipients you shared it with, as Article 19 requires.',
  uk_gdpr: 'Under Article 17 of the UK General Data Protection Regulation, I ask you to erase the personal data listed below. Please also tell the recipients you shared it with, as Article 19 requires.',
  ccpa: 'Under the California Consumer Privacy Act, as amended by the CPRA, I ask you to delete the personal information listed below and to direct your service providers and contractors to do the same.',
  broker: 'Please remove my record from your service, stop selling or sharing my information, and delete the items listed below.',
  account: 'Please close my account and delete the personal data connected to it, including the items listed below.',
  search: 'Please remove the pages below from search results for my name, because they show the personal information listed.',
};

export function buildLetter(input: LetterInput): { subject: string; body: string } {
  const to = input.organisation.trim() || '[organisation]';
  const lines = [`To: ${to}`, '', 'Hello,', '', ASK[input.type], ''];
  if (input.data.length) lines.push('Information concerned:', ...input.data.map((d) => `- ${d}`), '');
  if (input.links.trim()) lines.push('Pages concerned:', ...input.links.trim().split(/\s+/).map((l) => `- ${l}`), '');
  if (input.email.trim()) lines.push(`The account or contact email is: ${input.email.trim()}`, '');
  lines.push(
    'If you need to confirm my identity, please ask only for what is necessary. I will not send passwords or full financial details.',
    'Please reply to confirm what you have done, or explain why you cannot, within the period the applicable law requires.',
    '', 'Thank you,', input.name.trim() || '[your name]',
  );
  return { subject: SUBJECT[input.type], body: lines.join('\n') };
}
