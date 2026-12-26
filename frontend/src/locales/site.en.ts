/** Words for the site frame, the home page and the information pages. Messages marked *like this* are highlighted. */
export const siteEn = {
  nav: { main: 'Main menu', home: 'Home', dashboard: 'Scam Dashboard', learn: 'Learn', report: 'Report a Scam', more: 'More', search: 'Search', tools: 'Tools menu' },
  hero: {
    line1: 'Stay Aware.', line2: 'Stay Safe.',
    lead: 'Recognise scams, protect your information and help make Nepal safer online.',
    primary: 'Explore Scam Alerts', secondary: 'Learn How Scams Work', note: 'Free to start. No account needed.',
  },
  alerts: {
    title: 'Latest Scam Alerts', note: 'Warnings our moderators have checked.', verified: 'Verified', news: 'News report',
    none: 'No verified warnings have been published yet.', fromNews: 'Meanwhile, in the news', fromNewsNote: 'Stories from news sites. We have not verified them ourselves.',
    details: 'View details', source: 'Read at the source', all: 'View all alerts', unavailable: 'Alerts could not be loaded just now.',
  },
  types: {
    title: 'How Scammers Can Trick You', note: 'Choose one to see how it works. Every message here is made up.',
    how: 'How it works', message: 'A made-up message', fake: 'For learning only. The links do not work.', signs: 'Warning signs', protect: 'How to protect yourself', after: 'If it already happened',
    emergency: 'Get recovery steps',
    items: {
      phishing: { title: 'Phishing links and fake websites', line: 'A link that looks real but steals what you type.', message: 'Your account is *blocked*. *Verify today* at *hxxp://bank-verify[.]example*', after: 'Change the password on the real site. If you typed bank or card details, call your bank at once.' },
      lottery: { title: 'Fake giveaways and free rewards', line: 'You “won” something, but must pay or share a code first.', message: '*Congratulations!* You won Rs 25,000 in our lucky draw. *Pay Rs 500 tax first* to receive it.', after: 'Stop paying. Keep screenshots and report the number or page.' },
      impersonation: { title: 'Impersonation scams', line: 'Someone pretends to be a relative, officer or company.', message: 'It’s me, *my phone broke* and this is a new number. *Send Rs 5,000 now*, I’ll explain later.', after: 'Call the real person on the number you already had, and warn your family.' },
      otp: { title: 'Password and code theft', line: 'They ask for the code that opens your account.', message: '*I sent a code to your phone by mistake.* Please *tell me the number* quickly.', after: 'Change your password and PIN now, and ask your bank or wallet to secure the account.' },
      loan_refund: { title: 'Fake payment and refund scams', line: 'A refund or loan that asks you to pay or scan first.', message: 'Your *refund of Rs 3,200* is ready. *Scan this QR and enter your PIN* to receive it.', after: 'Call your wallet or bank at once and give them the transaction ID.' },
      trading: { title: 'Fake trades and middleman scams', line: 'A “trusted agent” takes your item or money and disappears.', message: 'Send the item to *my agent*. He has *already received my payment*, see this screenshot.', after: 'Keep the chat and screenshots, report the profile and tell the police.' },
      social: { title: 'Pressure and manipulation', line: 'Fear, secrecy or kindness used to rush your decision.', message: '*Don’t tell anyone.* This offer is *only for you* and closes *in 10 minutes*.', after: 'Stop replying and tell someone you trust. It is not your fault.' },
      account_suspension: { title: 'Fake account suspension warnings', line: 'A threat to close your account unless you act now.', message: 'Your account will be *suspended in 24 hours*. *Confirm your password* at *hxxp://secure-login[.]example*', after: 'Change your password in the official app and turn on two-step verification.' },
      wallet_reward: { title: 'eSewa and Khalti scams', line: 'Fake cashback or “sent to you by mistake” stories.', message: 'Dear user, you got *Rs 5,000 cashback*. *Send your OTP and MPIN* to claim.', after: 'Call eSewa or Khalti support to secure the wallet, then change your MPIN.' },
      foreign_employment: { title: 'Fake foreign job offers', line: 'Quick visas and high salaries, after a deposit.', message: '*Europe work visa in 30 days, guaranteed.* *Deposit Rs 50,000 today* to book your seat.', after: 'Keep the receipts and report it to the Department of Foreign Employment and the police.' },
      shopping: { title: 'Online shopping scams', line: 'Very cheap goods that never arrive.', message: 'Latest phone *only Rs 9,999 today*. *Pay the full amount now* to book.', after: 'Report the page, keep proof of payment and contact your bank or wallet.' },
      banking: { title: 'Banking and financial fraud', line: 'A fake bank message asks for card or login details.', message: 'Dear customer, your card will be *closed today*. Reply with your *card number and CVV*.', after: 'Call your bank on the number printed on your card and ask them to block it.' },
    },
    social: {
      how: 'They build trust or panic so that you act before you think.',
      signs: ['Asks you to keep it secret', 'Strong hurry or fear', 'Small requests that slowly grow'],
      tips: ['Pause and talk to someone you trust', 'Real organisations give you time to check'],
    },
  },
  quiz: {
    title: 'Can You Spot the Scam?', note: 'Read the made-up message and decide.', safe: 'Looks Safe', suspicious: 'Looks Suspicious',
    correct: 'Correct', wrong: 'Not quite', wasScam: 'This one is a scam.', wasSafe: 'This one is safe.', tip: 'Tip',
    progress: 'Message {{n}} of {{total}}', score: 'Score: {{score}}', next: 'Next Question', finish: 'See result',
    result: 'You spotted {{score}} of {{total}}', good: 'Sharp eyes. Keep checking before you act.', more: 'Look for hurry, money and requests for codes.', retry: 'Retry Quiz',
    rounds: [
      { scam: true, text: 'Congratulations! Your wallet number *won Rs 10,000*. *Send the OTP* you just received to claim it.', why: 'No wallet gives money in exchange for a code.', tip: 'Never share an OTP with anyone.' },
      { scam: false, text: 'You paid Rs 450 to Sagarmatha Mart. The balance is shown in your app.', why: 'It only informs you. It asks for no code, money or click.', tip: 'You can still confirm it in your own app.' },
      { scam: true, text: 'Your parcel is held. *Pay Rs 200 today* at *hxxp://post-fee[.]example* or it will be *returned*.', why: 'A small fee, a strange link and a deadline.', tip: 'Open the courier’s real website yourself.' },
      { scam: false, text: 'Your electricity bill for this month is ready. You can check it in your usual payment app.', why: 'No link and no pressure. It sends you to your own app.', tip: 'Open apps yourself rather than from messages.' },
      { scam: true, text: '*Europe job, no interview.* Salary Rs 3 lakh. *Deposit Rs 50,000 today*, only 2 seats left.', why: 'Guaranteed work for a quick deposit is a common trap.', tip: 'Check the agency’s licence before paying anything.' },
      { scam: false, text: 'Never share your OTP with anyone. Our staff will never ask for it.', why: 'This is safety advice. It asks for nothing.', tip: 'That rule protects you everywhere.' },
    ],
  },
  stats: {
    title: 'Scams at a Glance', note: 'Counted from reports sent to this site. They are not official national figures.',
    total: 'Total scam reports', week: 'Reports this week', warnings: 'Verified warnings', loss: 'Reported losses', hidden: 'Not shown',
    news: 'Scam stories in the news, last 12 months: {{total}}', open: 'Open the Scam Dashboard', unavailable: 'The figures could not be loaded just now.',
  },
  tips: {
    title: 'Four Habits That Keep You Safer',
    items: [
      { title: 'Keep codes to yourself', text: 'No bank or wallet will ask for your OTP or PIN.' },
      { title: 'Check in your own app', text: 'A screenshot of a payment is not proof.' },
      { title: 'Read the web address', text: 'Type official addresses yourself.' },
      { title: 'Slow down', text: 'Hurry is the scammer’s favourite tool.' },
    ],
  },
  report: { title: 'Seen a scam? Warn others.', text: 'Report it without giving your name. It takes about two minutes.', help: 'Already sent money or shared a code?' },
  footer: {
    links: 'Footer', mission: 'Helping people in Nepal spot scams before they cost them.',
    disclaimer: 'An independent scam awareness platform helping people across Nepal stay informed and protected online.',
    resources: 'Official Resources', privacy: 'Privacy Policy', terms: 'Terms and Conditions', contact: 'Contact', online: 'Service online', unreachable: 'Service not reachable',
  },
  search: {
    title: 'Search', label: 'Search pages, scam types and news', pages: 'Pages', types: 'Scam types', news: 'In the news',
    none: 'Nothing found for “{{q}}”.', hint: 'Type at least 2 letters.',
  },
  provinceNews: {
    title: 'Scam News by Province', note: 'Stories that name a place in the province. It shows where the news is, not how many scams happen there.',
    stories_one: '{{count}} story', stories_other: '{{count}} stories', none: 'No story in this view names a place in this province.',
    located: '{{located}} of {{total}} stories name a place.', legend: 'Stories',
  },
  board: {
    community: 'Community reports', communityNote: 'Sent by visitors and unconfirmed unless marked verified. Open this for charts, map, names and messages.',
    more: 'Alerts, practice and data sources',
  },
  form: { steps: ['What happened?', 'Additional details', 'Review and submit'], more: 'More details (optional)' },
  contact: {
    title: 'Contact', lead: 'Ask for something to be corrected or removed, or tell us about a problem.',
    about: 'What is it about?', message: 'Your message', send: 'Send', sent: 'Received. A moderator will read it.', short: 'Say what it is about and write at least 10 characters.',
    private: 'Do not include passwords, OTPs or bank details. We cannot reply here, so do not wait for an answer in an emergency.',
    official: 'Official Resources', officialNote: 'For money lost or threats, contact these directly. Checked on {{date}}.', visit: 'Official site',
  },
  privacy: {
    title: 'Privacy Policy', updated: 'Last updated 27 December 2026',
    sections: [
      { h: 'In short', p: ['You do not need an account. There are no advertising or tracking scripts.'] },
      { h: 'What you check', p: ['Links, QR codes and screenshots are analysed and not stored. Words in a screenshot are read on your own device.', 'Photo Privacy Scanner reads your photo on your own device. The photo and its results are never saved. If you press one of the Google AI buttons, a smaller copy without hidden details goes through our server to Google, which may keep it and use it to improve its products, and the place name it finds goes to OpenStreetMap. If you press Show the address, the coordinates go through our server to OpenStreetMap. A Google Maps link sends a place to Google only if you open it.'] },
      { h: 'Cyber Sathi AI', p: ['What you type, say or add as a screenshot goes through our server to Google’s AI, which writes the answer, turns speech into text and makes the voice. Google may keep it and use it to improve its products. Passwords, codes, phone numbers, emails and full links we recognise in text are hidden first; what is inside a screenshot or recording is not, so cover private details yourself. On a computer with Chrome or Edge, your browser’s own speech service may do the listening instead.', 'We do not keep conversations unless you turn saving on, and never keep recordings or screenshots. On a paid plan your settings, checklists, removal requests and any score you choose to keep are stored encrypted for your plan key. You can delete all of it in the assistant’s settings, and it is deleted after a year without use.', 'Free messages are counted with a one-way code made from your browser name, device type and network address. It changes every day and is removed after about two days. We also count how many answers were marked helpful, without the question or the person.'] },
      { h: 'Kept on your device', p: ['Language, colour theme, quiz progress and, only if you turn it on, scan history. History keeps the result, never what you checked. You can erase it all in Settings.'] },
      { h: 'Plans and payment', p: ['A plan belongs to a random key kept in your browser. We store a one-way code of that key, the plan, its end date, the amount and the payment number. We do not store your name, card, eSewa ID or password. You pay on eSewa’s own site.', 'If you share Premium with your family, we keep the nickname you type and a one-way code of each person’s key until you remove them. Neither of you can see the other’s checks.', 'To count daily checks we keep a number beside a one-way code made from a random browser name and your network address. The code changes every day, and the counts are removed after about two days.'] },
      { h: 'Reports you send', p: ['Numbers, emails, links, codes and names we recognise are removed from your text before it is saved. A number or link you report is masked and matched using a keyed code.', 'A screenshot can be seen only by moderators, has its location data removed and is deleted after 180 days. A one-way code made from your network address limits spam and repeat reports.', 'Our team also shows reports, without the screenshot, on a password-protected demonstration of a case desk. It is not a police system, and a report sent here is not a police complaint.'] },
      { h: 'Other services', p: ['Online link checks send only the website name to the security services listed beside the option. Google Safe Browsing gets only short scrambled codes.', 'If you ask Google AI for a second opinion on a message, its words, and a smaller copy of the screenshot if you added one, go through our server to Google, which may keep them.', 'Data Breach Check sends your email address to XposedOrNot, and through our server to Orelys, ProjectDiscovery and InfoSearch. LeakCheck receives a shortened scrambled code of it.', 'The screenshot comparison with scamdb.dev happens only if you tick it. The site is hosted on Vercel and its database on Neon, which may keep technical logs.'] },
      { h: 'Privacy Cleanup and alerts', p: ['Cleanup progress and alert subscriptions are saved only if you agree, and you can remove them.'] },
      { h: 'Correction or removal', p: ['Use the Contact page to ask for something to be corrected or removed.'] },
    ],
  },
  terms: {
    title: 'Terms and Conditions', updated: 'Last updated 27 December 2026',
    sections: [
      { h: 'What this is', p: ['An independent awareness website with a free plan and paid plans. It is not the police, a bank, a wallet or a government service.'] },
      { h: 'Results are guidance', p: ['A check shows warning signs. It cannot prove that something is fraud or that it is safe. You decide what to do.'] },
      { h: 'Paid plans', p: ['A plan is one payment for 30 days. It does not renew by itself. It adds features and checks, but cannot promise that every leak or scam is found.', 'Keep your plan key safe: we cannot recover a lost one. If you paid and the plan did not start, or something went wrong, tell us on the Contact page with your eSewa payment number.'] },
      { h: 'Reporting', p: ['Report only what you believe is true. Do not include private details about yourself or others. Moderators may edit, hide or remove reports.', 'Sending a report here is not a police complaint.'] },
      { h: 'News and other sources', p: ['Headlines belong to their publishers and link to the original. A news story is not a finding of guilt.'] },
      { h: 'Emergencies', p: ['If money is at risk, call your bank or wallet first. In immediate danger, call the police on 100.'] },
      { h: 'Changes', p: ['The site and these terms may change. Continuing to use it means you accept the current version.'] },
    ],
  },
};
export type SiteMessages = typeof siteEn;
