export const plansEn = {
  title: 'Plans', lead: 'Start free. Pay only if you want to see where your data leaked, or need more checks.',
  names: { free: 'Free', standard: 'Standard', premium: 'Premium' },
  yours: 'Your plan', zero: 'Rs 0', forever: 'No end date', price: 'Rs {{price}}', period: 'for {{days}} days',
  unlimited: 'No daily limit', daily: '{{limit}} checks a day', not: 'Not included:',
  features: [
    'Link, QR code and screenshot checks',
    'Photo scanner, scam news, alerts and practice',
    'See if your email was in a data breach',
    'See which sites leaked it, when and what',
    'Privacy Cleanup: remove your data step by step',
  ],
  choose: 'Choose {{plan}}', renew: 'Add 30 more days', included: 'Included in Premium',
  current: 'You have {{plan}} until {{date}}.', expired: 'Your plan has ended, so you are on Free. Choose a plan to continue.',
  mode: {
    demo: 'Demo: online payment is not switched on yet. You can try a paid plan without paying. No money is taken.',
    'esewa-test': 'Test mode: this opens eSewa’s test site. No real money is taken.',
  },
  pay: {
    demo: 'This is a demo. The plan starts at once and nothing is charged.',
    'esewa-test': 'You go to eSewa’s test site. Use only eSewa’s test account there, not your own.',
    esewa: 'You go to eSewa to pay. We never see your eSewa ID, password or MPIN.',
  },
  go: { demo: 'Try it, no payment', 'esewa-test': 'Continue to eSewa test', esewa: 'Continue to eSewa' },
  once: 'One payment for {{days}} days. It does not renew by itself.', upgrade: 'What is left of your Standard plan is counted towards Premium by value.',
  agree: 'By continuing you accept the', busy: 'One moment…', started: '{{plan}} has started.',
  notes: [
    'One link, QR code, screenshot, email breach check or online photo search is one check. The count starts again at midnight, Nepal time.',
    'Checking a photo on your own device, reading news and reporting a scam are never counted.',
    'A failed check is not counted. A short pause against automated misuse applies to every plan.',
  ],
  left_one: '{{count}} check left today.', left_other: '{{count}} checks left today.', see: 'See plans',
  limitReached: 'You have used today’s checks. They start again at midnight, Nepal time, or choose a bigger plan.',
  needed: 'This is part of the Standard and Premium plans.',
  key: {
    title: 'Your plan key', text: 'Your plan belongs to this private key, not to a name or email. Save it. We cannot recover it if you clear this browser.',
    copy: 'Copy key', copied: 'Key copied', save: 'Save as file', file: 'CyberSaathi plan key. Keep it private: anyone who has it can use your plan.',
    other: 'Have a key already?', enter: 'Plan key', use: 'Use this key', used: 'Plan key added.', unknown: 'This key was not found. Check that you copied all of it.',
    replaces: 'It replaces the key in this browser, so save yours first.',
  },
  free: {
    back: 'Go back to Free', done: 'This browser is on Free now.',
    confirm: 'This takes the plan off this browser. To use the plan again, you need its key, so copy or save the key below first. Money already paid is not returned.',
  },
  return: {
    asking: 'Checking your payment with eSewa…', paid: 'Payment received. {{plan}} is on.', paidText: 'Save your plan key below, so you can use the plan on another device.',
    unknown: 'No payment is waiting in this browser. If you paid in another browser, open this page there.',
    failed: 'The payment was not completed', failedText: 'Your plan has not changed. You can choose a plan again below.',
  },
  breach: {
    title: 'Your data was found. Which sites leaked it is locked.', text: 'Standard and Premium show each site, the date and what it leaked, so you know which passwords to change.',
    kinds: 'Kinds of data found: {{list}}', passwords: 'Passwords are among them. Change yours now, starting with your email account.',
    atLeast_one: 'Found in at least {{count}} place', atLeast_other: 'Found in at least {{count}} places', step1: 'Change your most important passwords, and any you use on more than one site.',
  },
  cleanup: {
    title: 'Privacy Cleanup is part of Standard and Premium', text: 'It turns your breach check into a plan and keeps track of it.',
    list: ['Your own list of steps, most urgent first', 'Ready-made letters asking sites to delete your data', 'Links to opt out of sites that sell personal data', 'Reminders for requests that got no answer'],
    saved: 'Your saved cleanup data', savedText: 'It is still yours. You can download or delete it without a plan.', download: 'Download',
    deleteTitle: 'Delete your cleanup data?', deleteText: 'Your steps, requests and notes are deleted for good. This cannot be undone.', deleted: 'Cleanup data deleted.',
  },
};
export type PlansMessages = typeof plansEn;
