/** Step-by-step help. It is part of the page, so it works for everyone: with no AI messages left, without the AI, and offline.
 * Contacts were read on the organisations' own pages on 27 December 2026. */
import { Banknote, Briefcase, DatabaseZap, KeyRound, Link as LinkIcon, LockKeyhole, MessagesSquare, QrCode, ShieldAlert, ShoppingBag, Smartphone, UserRoundX, type LucideIcon } from 'lucide-react';
import type { Pair } from './words';

export const CHECKED_ON = '2026-12-27';
export const BUREAU = {
  site: 'https://cyberbureau.nepalpolice.gov.np/',
  forms: 'https://cyberbureau.nepalpolice.gov.np/report-cyber-crime/',
  contact: 'https://cyberbureau.nepalpolice.gov.np/about-us/contact-us/',
  hotline: '01-5319044',
  duty: '+977 9851286770',
  email: 'cyberbureau@nepalpolice.gov.np',
  police: '100',
} as const;
export const tel = (number: string) => `tel:${number.replace(/[\s-]/g, '')}`;

export interface Help {
  name: Pair;
  url: string;
}
const H = {
  forms: { name: ['Official complaint forms', 'आधिकारिक उजुरी फारम'], url: BUREAU.forms },
  facebook: { name: ['Facebook: hacked account', 'Facebook: ह्याक भएको खाता'], url: 'https://www.facebook.com/hacked' },
  instagram: { name: ['Instagram: hacked account', 'Instagram: ह्याक भएको खाता'], url: 'https://www.instagram.com/hacked/' },
  google: { name: ['Google: recover account', 'Google: खाता फिर्ता पाउने'], url: 'https://accounts.google.com/signin/recovery' },
  googleCheck: { name: ['Google security check-up', 'Google सुरक्षा जाँच'], url: 'https://myaccount.google.com/security-checkup' },
  googleDevices: { name: ['Google: signed-in devices', 'Google: लगइन भएका यन्त्र'], url: 'https://myaccount.google.com/device-activity' },
  whatsapp: { name: ['WhatsApp: stolen account', 'WhatsApp: चोरिएको खाता'], url: 'https://faq.whatsapp.com/1131652977717250' },
  tiktok: { name: ['TikTok: hacked account', 'TikTok: ह्याक भएको खाता'], url: 'https://support.tiktok.com/en/log-in-troubleshoot/log-in/my-account-has-been-hacked' },
  microsoft: { name: ['Microsoft: recover account', 'Microsoft: खाता फिर्ता पाउने'], url: 'https://account.live.com/acsr' },
  fakeFacebook: { name: ['Facebook: report a fake profile', 'Facebook: नक्कली प्रोफाइल रिपोर्ट'], url: 'https://www.facebook.com/help/174210519303259' },
  fakeInstagram: { name: ['Instagram: report a fake profile', 'Instagram: नक्कली प्रोफाइल रिपोर्ट'], url: 'https://help.instagram.com/446663175382270' },
  ncii: { name: ['StopNCII.org, for adults', 'StopNCII.org, वयस्कका लागि'], url: 'https://stopncii.org/' },
  takeItDown: { name: ['Take It Down, if you were under 18', 'Take It Down, १८ वर्षमुनिको तस्बिर भए'], url: 'https://takeitdown.ncmec.org/' },
  hibp: { name: ['Have I Been Pwned', 'Have I Been Pwned'], url: 'https://haveibeenpwned.com/' },
  resultsAboutYou: { name: ['Google: Results about you', 'Google: Results about you'], url: 'https://myactivity.google.com/results-about-you' },
  googleRemove: { name: ['Google: remove private information', 'Google: निजी जानकारी हटाउने'], url: 'https://support.google.com/websearch/answer/9673730' },
  googleImage: { name: ['Google: remove a picture', 'Google: तस्बिर हटाउने'], url: 'https://support.google.com/websearch/answer/4628134' },
  googleOld: { name: ['Google: remove outdated results', 'Google: पुरानो नतिजा हटाउने'], url: 'https://search.google.com/search-console/remove-outdated-content' },
  whois: { name: ['Find who runs a website (ICANN)', 'वेबसाइट कसको हो खोज्ने (ICANN)'], url: 'https://lookup.icann.org/' },
  deleteFacebook: { name: ['Delete a Facebook account', 'Facebook खाता मेटाउने'], url: 'https://www.facebook.com/help/224562897555674' },
  deleteInstagram: { name: ['Delete an Instagram account', 'Instagram खाता मेटाउने'], url: 'https://help.instagram.com/370452623149242' },
  deleteGoogle: { name: ['Delete a Google account or service', 'Google खाता वा सेवा मेटाउने'], url: 'https://myaccount.google.com/delete-services-or-account' },
  deleteTiktok: { name: ['Delete a TikTok account', 'TikTok खाता मेटाउने'], url: 'https://support.tiktok.com/en/account-and-privacy/deleting-an-account/deleting-an-account' },
  facebookPrivacy: { name: ['Facebook privacy check-up', 'Facebook गोपनीयता जाँच'], url: 'https://www.facebook.com/privacy/checkup' },
} as const satisfies Record<string, Help>;

export interface Guide {
  icon: LucideIcon;
  name: Pair;
  /** The most urgent things, first. */
  now: Pair[];
  then: Pair[];
  links: Help[];
  /** Show the wallet's own support number as well. */
  wallet?: boolean;
  /** Kind words, where the person may feel shame or fear. */
  note?: Pair;
}

export const NO_PROMISE: Pair = [
  'Nobody can promise to get your money or account back. Anyone who asks for a fee to recover it is another scammer.',
  'पैसा वा खाता फिर्ता हुन्छ भनेर कसैले ग्यारेन्टी दिन सक्दैन। फिर्ता गराइदिन शुल्क माग्ने मान्छे अर्को ठग हो।',
];

export const RESCUE = {
  money: {
    icon: Banknote, name: ['I Lost Money', 'मेरो पैसा गयो'], wallet: true,
    now: [
      ['Stop talking to them and do not send any more money.', 'उनीहरूसँग कुरा बन्द गर्नुहोस् र थप पैसा नपठाउनुहोस्।'],
      ['Call your bank or wallet now, on the number in its official app. Ask them to stop or trace the payment.', 'अहिले नै बैंक वा वालेटको आधिकारिक एपमा भएको नम्बरमा फोन गर्नुहोस्। भुक्तानी रोक्न वा खोज्न भन्नुहोस्।'],
      ['If you shared a PIN, code or password, change it in the official app.', 'PIN, कोड वा पासवर्ड दिनुभएको भए आधिकारिक एपबाट फेर्नुहोस्।'],
    ],
    then: [
      ['Save the transaction ID, amount, time, phone number, profile link and screenshots. Do not delete the chat.', 'कारोबार ID, रकम, समय, फोन नम्बर, प्रोफाइल लिंक र स्क्रिनसट राख्नुहोस्। च्याट नमेटाउनुहोस्।'],
      ['Report to the Cyber Bureau or your nearest police office, today if you can.', 'सके आजै साइबर ब्यूरो वा नजिकको प्रहरी कार्यालयमा उजुरी दिनुहोस्।'],
      ['Ask the bank for a written record of your complaint.', 'बैंकसँग तपाईंको उजुरीको लिखित प्रमाण माग्नुहोस्।'],
    ],
    links: [H.forms],
  },
  account: {
    icon: LockKeyhole, name: ['My Account Was Hacked', 'मेरो अकाउन्ट ह्याक भयो'],
    now: [
      ['Open the official recovery page of that service below. Do not use a link someone sent you.', 'तलबाट त्यस सेवाको आधिकारिक रिकभरी पृष्ठ खोल्नुहोस्। अरूले पठाएको लिंक नचलाउनुहोस्।'],
      ['Secure the email connected to it first: new password, then sign out other devices.', 'पहिले त्यससँग जोडिएको इमेल सुरक्षित गर्नुहोस्: नयाँ पासवर्ड, अनि अन्य यन्त्रबाट लगआउट।'],
      ['Tell friends and family by phone not to send money to messages from your account.', 'तपाईंको खाताबाट आएको सन्देशमा पैसा नपठाउन साथी र परिवारलाई फोनमा भन्नुहोस्।'],
    ],
    then: [
      ['Once you are in, turn on two-step sign-in and remove devices, emails and phones you do not know.', 'भित्र पसेपछि दुई-चरण प्रमाणीकरण खोल्नुहोस्, नचिनेका यन्त्र, इमेल र फोन हटाउनुहोस्।'],
      ['Change the same password everywhere else you used it.', 'त्यही पासवर्ड भएका अन्य सबै ठाउँमा पनि फेर्नुहोस्।'],
      ['Keep screenshots of what the hacker posted or asked for.', 'ह्याकरले के पोस्ट गर्‍यो वा माग्यो, त्यसको स्क्रिनसट राख्नुहोस्।'],
    ],
    links: [H.facebook, H.instagram, H.google, H.whatsapp, H.tiktok],
  },
  otp: {
    icon: KeyRound, name: ['I Shared an OTP', 'मैले OTP दिएँ'], wallet: true,
    now: [
      ['Open the official app yourself and change your password and MPIN now.', 'आधिकारिक एप आफैँ खोलेर अहिले नै पासवर्ड र MPIN फेर्नुहोस्।'],
      ['Call the bank or wallet and ask them to block payments for now.', 'बैंक वा वालेटमा फोन गरी अहिलेलाई कारोबार रोक्न भन्नुहोस्।'],
      ['Check your latest transactions and tell them about any you did not make.', 'पछिल्ला कारोबार हेर्नुहोस् र आफूले नगरेको भए तुरुन्त भन्नुहोस्।'],
    ],
    then: [
      ['If it was a WhatsApp code, open WhatsApp and register your number again. That signs the other person out.', 'WhatsApp को कोड भए WhatsApp खोलेर आफ्नो नम्बर फेरि दर्ता गर्नुहोस्। यसले अर्को मान्छेलाई बाहिर निकाल्छ।'],
      ['Sign out other devices and turn on two-step sign-in.', 'अन्य यन्त्रबाट लगआउट गर्नुहोस् र दुई-चरण प्रमाणीकरण खोल्नुहोस्।'],
      ['Save the number and message that asked for the code.', 'कोड माग्ने नम्बर र सन्देश सुरक्षित राख्नुहोस्।'],
    ],
    links: [H.whatsapp, H.forms],
  },
  link: {
    icon: LinkIcon, name: ['I Clicked a Suspicious Link', 'मैले शंकास्पद लिंक खोलेँ'],
    now: [
      ['Close the page. Do not type anything and do not install what it offers.', 'पृष्ठ बन्द गर्नुहोस्। केही नलेख्नुहोस् र त्यहाँबाट केही इन्स्टल नगर्नुहोस्।'],
      ['If you typed a password, change it now in the official app or website.', 'पासवर्ड लेख्नुभएको भए अहिले नै आधिकारिक एप वा वेबसाइटमा फेर्नुहोस्।'],
      ['If you typed card, wallet or bank details, call the bank or wallet now.', 'कार्ड, वालेट वा बैंकको विवरण लेख्नुभएको भए तुरुन्त बैंक वा वालेटमा फोन गर्नुहोस्।'],
    ],
    then: [
      ['If something was downloaded, do not open it. Delete it and remove new apps you do not know.', 'केही डाउनलोड भएको भए नखोल्नुहोस्। मेटाउनुहोस् र नचिनेका नयाँ एप हटाउनुहोस्।'],
      ['Only opening a page, without typing or installing, is usually less serious. Keep your phone updated.', 'केही नलेखी वा इन्स्टल नगरी पृष्ठ मात्र खोल्नु प्रायः कम गम्भीर हुन्छ। फोन अपडेट राख्नुहोस्।'],
      ['Watch your accounts for a few days and warn whoever sent the link: their account may be hacked.', 'केही दिन आफ्ना खाता हेर्नुहोस्। लिंक पठाउनेलाई पनि भन्नुहोस्, उसको खाता ह्याक भएको हुन सक्छ।'],
    ],
    links: [H.googleCheck],
  },
  leak: {
    icon: DatabaseZap, name: ['My Personal Information Was Leaked', 'मेरो व्यक्तिगत विवरण लिक भयो'],
    now: [
      ['Change the password of the affected account, and anywhere else you used it.', 'सम्बन्धित खाताको र त्यही पासवर्ड भएका अन्य खाताको पासवर्ड फेर्नुहोस्।'],
      ['If bank or card details leaked, call the bank now.', 'बैंक वा कार्डको विवरण लिक भए तुरुन्त बैंकमा फोन गर्नुहोस्।'],
      ['Take screenshots with the page address before you ask for removal.', 'हटाउन भन्नुअघि पृष्ठको ठेगाना देखिने गरी स्क्रिनसट लिनुहोस्।'],
    ],
    then: [
      ['Ask the website or app to take it down, then ask Google to hide it from search.', 'वेबसाइट वा एपलाई हटाउन भन्नुहोस्, अनि Google लाई खोजबाट लुकाउन अनुरोध गर्नुहोस्।'],
      ['If a copy of your ID leaked, tell your bank and keep a police record.', 'परिचयपत्रको प्रतिलिपि लिक भए बैंकलाई भन्नुहोस् र प्रहरीमा अभिलेख राख्नुहोस्।'],
      ['Expect scam calls that use your real details. Do not trust a caller because they know your name.', 'तपाईंको साँचो विवरण प्रयोग गरेर ठगी फोन आउन सक्छ। नाम थाहा छ भन्दैमा नपत्याउनुहोस्।'],
    ],
    links: [H.googleRemove, H.hibp, H.forms],
  },
  blackmail: {
    icon: ShieldAlert, name: ['Someone Is Blackmailing Me', 'कसैले मलाई ब्ल्याकमेल गर्दैछ'],
    note: ['This is not your fault and you are not alone. Many people get through this.', 'यो तपाईंको गल्ती होइन र तपाईं एक्लो हुनुहुन्न। धेरै जना यसबाट बाहिर निस्केका छन्।'],
    now: [
      ['Do not pay and do not send more pictures. Paying usually brings more demands.', 'पैसा नदिनुहोस् र थप तस्बिर नपठाउनुहोस्। पैसा दिए प्रायः थप माग आउँछ।'],
      ['Screenshot the threats, the profile and its link. Then block them.', 'धम्की, प्रोफाइल र त्यसको लिंकको स्क्रिनसट लिनुहोस्। त्यसपछि ब्लक गर्नुहोस्।'],
      ['Tell one person you trust now. If you are in danger, call 100.', 'अहिले नै विश्वास लागेको एक जनालाई भन्नुहोस्। खतरा छ भने १०० मा फोन गर्नुहोस्।'],
    ],
    then: [
      ['Report the account inside the app and make your friends list private.', 'एपभित्रै त्यो खाता रिपोर्ट गर्नुहोस् र साथीहरूको सूची गोप्य राख्नुहोस्।'],
      ['Free services below can stop private pictures from spreading on many apps. You do not upload the picture itself.', 'तलका निःशुल्क सेवाले निजी तस्बिर धेरै एपमा फैलिन रोक्न सक्छन्। तस्बिर नै अपलोड गर्नु पर्दैन।'],
      ['Report to the Cyber Bureau. You can take someone with you.', 'साइबर ब्यूरोमा उजुरी दिनुहोस्। साथमा कसैलाई लैजान सक्नुहुन्छ।'],
    ],
    links: [H.ncii, H.takeItDown, H.forms],
  },
  phone: {
    icon: Smartphone, name: ['My Phone May Be Compromised', 'मेरो फोनमा गडबडी हुन सक्छ'],
    now: [
      ['Turn off Wi-Fi and mobile data.', 'Wi-Fi र मोबाइल डाटा बन्द गर्नुहोस्।'],
      ['If a bank or wallet app is on it, call them from another phone and ask them to block payments.', 'फोनमा बैंक वा वालेट एप छ भने अर्को फोनबाट फोन गरी कारोबार रोक्न भन्नुहोस्।'],
      ['Remove the app you suspect, and any screen-sharing app someone told you to install.', 'शंका लागेको एप र कसैले राख्न लगाएको स्क्रिन सेयर गर्ने एप हटाउनुहोस्।'],
    ],
    then: [
      ['If it cannot be removed, first switch off its “accessibility” and “device admin” permission in Settings.', 'हट्दैन भने पहिले Settings मा त्यसको Accessibility र Device admin अनुमति बन्द गर्नुहोस्।'],
      ['Install updates and run Play Protect from the Play Store.', 'अपडेट गर्नुहोस् र Play Store बाट Play Protect चलाउनुहोस्।'],
      ['From another device, change your email, bank and social media passwords.', 'अर्को यन्त्रबाट इमेल, बैंक र सामाजिक सञ्जालका पासवर्ड फेर्नुहोस्।'],
      ['If problems continue, save your photos and reset the phone.', 'समस्या रहे फोटो सुरक्षित राखेर फोन रिसेट गर्नुहोस्।'],
    ],
    links: [H.googleDevices],
  },
  fake: {
    icon: UserRoundX, name: ['Someone Is Impersonating Me', 'कसैले मेरो नक्कल गर्दैछ'],
    now: [
      ['Copy the link of the fake profile and take screenshots before you report it.', 'रिपोर्ट गर्नुअघि नक्कली प्रोफाइलको लिंक र स्क्रिनसट राख्नुहोस्।'],
      ['Report it in the app as “pretending to be me”. Ask friends to report it too.', 'एपमा “मेरो नक्कल गरेको” भनी रिपोर्ट गर्नुहोस्। साथीहरूलाई पनि रिपोर्ट गर्न भन्नुहोस्।'],
      ['Post from your real account that the other one is fake and that nobody should send money.', 'आफ्नो साँचो खाताबाट अर्को खाता नक्कली हो र कसैले पैसा नपठाउनू भनी लेख्नुहोस्।'],
    ],
    then: [
      ['Make your photos and friends list visible to friends only.', 'फोटो र साथीहरूको सूची साथीहरूले मात्र देख्ने बनाउनुहोस्।'],
      ['If it asked for money or posted something harmful, report to the Cyber Bureau.', 'त्यसले पैसा मागेको वा हानिकारक कुरा राखेको भए साइबर ब्यूरोमा उजुरी दिनुहोस्।'],
    ],
    links: [H.fakeFacebook, H.fakeInstagram, H.forms],
  },
} as const satisfies Record<string, Guide>;
export type RescueId = keyof typeof RESCUE;

// ---------------------------------------------------------------- hacked account
export const RECOVER = {
  facebook: { name: 'Facebook', links: [H.facebook], first: ['Open the page below on a phone or computer you have used with this account before.', 'पहिले यो खाता चलाएको फोन वा कम्प्युटरबाट तलको पृष्ठ खोल्नुहोस्।'] },
  instagram: { name: 'Instagram', links: [H.instagram], first: ['Look for an email from Instagram about a changed email address. It has a link to undo the change.', 'इमेल फेरिएको भन्ने Instagram को इमेल खोज्नुहोस्। त्यसमा परिवर्तन उल्टाउने लिंक हुन्छ।'] },
  whatsapp: { name: 'WhatsApp', links: [H.whatsapp], first: ['Open WhatsApp, enter your number and the code sent by SMS. This signs the other person out. Never share that code.', 'WhatsApp खोलेर नम्बर र SMS मा आएको कोड हाल्नुहोस्। अर्को मान्छे बाहिर निस्कन्छ। त्यो कोड कसैलाई नदिनुहोस्।'] },
  google: { name: 'Gmail / Google', links: [H.google, H.googleCheck], first: ['Use your usual device and place, and answer as many questions as you can.', 'सधैँ चलाउने यन्त्र र ठाउँबाट प्रयास गर्नुहोस्, सकेसम्म सबै प्रश्नको उत्तर दिनुहोस्।'] },
  tiktok: { name: 'TikTok', links: [H.tiktok], first: ['Try to reset the password with your phone number or email first.', 'पहिले फोन नम्बर वा इमेलबाट पासवर्ड रिसेट गरेर हेर्नुहोस्।'] },
  microsoft: { name: 'Outlook / Microsoft', links: [H.microsoft], first: ['Fill in the recovery form with old passwords and people you emailed recently.', 'रिकभरी फारममा पुराना पासवर्ड र हालै इमेल गरेका मान्छे लेख्नुहोस्।'] },
  money: { name: 'eSewa / Khalti / Bank', links: [], first: ['Call the bank or wallet now on the number in its official app and ask them to lock the account.', 'आधिकारिक एपमा भएको नम्बरमा अहिले नै फोन गरी खाता रोक्का गर्न भन्नुहोस्।'] },
} as const satisfies Record<string, { name: string; links: readonly Help[]; first: Pair }>;
export const RECOVER_THEN: Pair[] = [
  ['Set a new, long password you use nowhere else.', 'अरू कतै प्रयोग नगरेको नयाँ, लामो पासवर्ड राख्नुहोस्।'],
  ['Check the recovery email and phone. Remove any that are not yours.', 'रिकभरी इमेल र फोन हेर्नुहोस्। आफ्नो नभएको हटाउनुहोस्।'],
  ['Sign out every other device.', 'अन्य सबै यन्त्रबाट लगआउट गर्नुहोस्।'],
  ['Turn on two-step sign-in and save the backup codes on paper.', 'दुई-चरण प्रमाणीकरण खोल्नुहोस् र ब्याकअप कोड कागजमा लेखेर राख्नुहोस्।'],
  ['Remove connected apps you do not know.', 'नचिनेका जोडिएका एप हटाउनुहोस्।'],
  ['Look at messages and posts sent while it was hacked, and tell the people who got them.', 'ह्याक भएको बेला पठाइएका सन्देश र पोस्ट हेर्नुहोस्, पाउनेहरूलाई भन्नुहोस्।'],
];

// ---------------------------------------------------------------- data breach checklist
export const BREACH: Pair[] = [
  ['Change the leaked password', 'लिक भएको पासवर्ड फेर्नुहोस्'],
  ['Change it everywhere you used the same one', 'त्यही पासवर्ड भएका सबै ठाउँमा फेर्नुहोस्'],
  ['Turn on two-step sign-in', 'दुई-चरण प्रमाणीकरण खोल्नुहोस्'],
  ['Secure your main email account', 'मुख्य इमेल सुरक्षित गर्नुहोस्'],
  ['Look at signed-in devices', 'लगइन भएका यन्त्र हेर्नुहोस्'],
  ['Sign out devices you do not know', 'नचिनेका यन्त्रबाट लगआउट गर्नुहोस्'],
  ['Review connected apps', 'जोडिएका एप हेर्नुहोस्'],
  ['Check the recovery phone and email', 'रिकभरी फोन र इमेल जाँच्नुहोस्'],
  ['Watch your bank and wallet payments', 'बैंक र वालेटका कारोबार हेरिरहनुहोस्'],
  ['Review your social media privacy', 'सामाजिक सञ्जालको गोपनीयता हेर्नुहोस्'],
];
/** What a kind of leaked data means. The first word found in the kind decides. */
export const LEAKED: { match: RegExp; risk: Pair }[] = [
  { match: /password/i, risk: ['Passwords: others can try them on your accounts. Change them first.', 'पासवर्ड: अरूले तपाईंका खातामा प्रयास गर्न सक्छन्। सबैभन्दा पहिले फेर्नुहोस्।'] },
  { match: /card|bank|payment|financial|credit/i, risk: ['Money details: tell your bank and watch your payments.', 'पैसासम्बन्धी विवरण: बैंकलाई भन्नुहोस् र कारोबार हेरिरहनुहोस्।'] },
  { match: /phone/i, risk: ['Phone numbers: expect scam calls and messages.', 'फोन नम्बर: ठगी फोन र सन्देश आउन सक्छ।'] },
  { match: /address|location|geo/i, risk: ['Addresses: someone can use them to sound trustworthy.', 'ठेगाना: कसैले पत्यार दिलाउन प्रयोग गर्न सक्छ।'] },
  { match: /passport|government|citizen|identity|licen[cs]e|social security/i, risk: ['Identity papers: someone can pretend to be you. Keep a police record.', 'परिचयपत्र: कसैले तपाईंको नक्कल गर्न सक्छ। प्रहरीमा अभिलेख राख्नुहोस्।'] },
  { match: /birth|dob/i, risk: ['Birth dates: often used to answer security questions.', 'जन्ममिति: सुरक्षा प्रश्नको उत्तर दिन प्रयोग हुन्छ।'] },
  { match: /email/i, risk: ['Email addresses: expect fake emails. Do not open their links.', 'इमेल: नक्कली इमेल आउन सक्छ। त्यसका लिंक नखोल्नुहोस्।'] },
];

// ---------------------------------------------------------------- remove my data
export const REMOVE_NOTE: Pair = [
  'Removing a search result does not necessarily delete the original page. Nobody can promise to erase leaked databases, dark web copies or anything criminals hold.',
  'खोज नतिजा हटाउँदैमा मूल पृष्ठ मेटिँदैन। लिक भएको डेटाबेस, डार्क वेबका प्रतिलिपि वा अपराधीसँग भएको जानकारी पूरै मेटाउँछु भनेर कसैले वाचा गर्न सक्दैन।',
];
export const REMOVE = {
  search: {
    name: ['Google search results', 'Google खोज नतिजा'], links: [H.resultsAboutYou, H.googleRemove, H.googleImage, H.googleOld],
    steps: [
      ['Search for your name, phone number and email. Copy the address of each page that shows them.', 'आफ्नो नाम, फोन नम्बर र इमेल खोज्नुहोस्। देखिने हरेक पृष्ठको ठेगाना कपी गर्नुहोस्।'],
      ['Ask Google to remove results that show your phone, address, ID or private pictures.', 'फोन, ठेगाना, परिचयपत्र वा निजी तस्बिर देखाउने नतिजा हटाउन Google लाई अनुरोध गर्नुहोस्।'],
      ['Then ask the website itself, because the page is still there.', 'त्यसपछि वेबसाइटलाई नै भन्नुहोस्, किनभने पृष्ठ त्यहीँ रहन्छ।'],
    ],
  },
  website: {
    name: ['A website or blog', 'वेबसाइट वा ब्लग'], links: [H.whois],
    steps: [
      ['Take a screenshot with the page address and date.', 'पृष्ठको ठेगाना र मिति देखिने स्क्रिनसट लिनुहोस्।'],
      ['Look for “Contact”, “Privacy” or “Report” at the bottom of the page.', 'पृष्ठको तल “Contact”, “Privacy” वा “Report” खोज्नुहोस्।'],
      ['Send a short, polite removal request. If there is no contact, look up who runs the website.', 'छोटो र विनम्र अनुरोध पठाउनुहोस्। सम्पर्क नभेटिए वेबसाइट कसको हो खोज्नुहोस्।'],
      ['No answer after two weeks? Write again, then ask Google to hide the page.', 'दुई हप्तासम्म जवाफ नआए फेरि लेख्नुहोस्, अनि Google लाई पृष्ठ लुकाउन भन्नुहोस्।'],
    ],
  },
  account: {
    name: ['Old accounts and profiles', 'पुराना खाता र प्रोफाइल'], links: [H.deleteFacebook, H.deleteInstagram, H.deleteGoogle, H.deleteTiktok],
    steps: [
      ['Search your email for “welcome” and “verify” to find accounts you forgot.', 'बिर्सिएका खाता भेट्न इमेलमा “welcome” र “verify” खोज्नुहोस्।'],
      ['Download anything you want to keep.', 'राख्नुपर्ने कुरा डाउनलोड गर्नुहोस्।'],
      ['Choose Delete, not only Deactivate. Deactivated accounts keep your data.', 'Deactivate मात्र होइन, Delete छान्नुहोस्। Deactivate गरेको खाताले डेटा राख्छ।'],
    ],
  },
  company: {
    name: ['A company or app that has my data', 'मेरो डेटा भएको कम्पनी वा एप'], links: [],
    steps: [
      ['Find the privacy email in its app or privacy policy.', 'एप वा गोपनीयता नीतिमा इमेल खोज्नुहोस्।'],
      ['Say which data you want deleted and which account it belongs to. Do not send your password.', 'कुन डेटा र कुन खाताको हो लेख्नुहोस्। पासवर्ड नपठाउनुहोस्।'],
      ['Ask for a written confirmation. A bank or wallet must keep some records.', 'लिखित पुष्टि माग्नुहोस्। बैंक वा वालेटले केही अभिलेख राख्नैपर्ने हुन्छ।'],
    ],
  },
  fake: {
    name: ['A fake profile of me', 'मेरो नक्कली प्रोफाइल'], links: [H.fakeFacebook, H.fakeInstagram, H.forms],
    steps: [
      ['Save its link and screenshots first.', 'पहिले लिंक र स्क्रिनसट राख्नुहोस्।'],
      ['Report it as “pretending to be me”.', '“मेरो नक्कल गरेको” भनी रिपोर्ट गर्नुहोस्।'],
      ['If it harms you or asks for money, report to the Cyber Bureau.', 'हानि गरेको वा पैसा मागेको भए साइबर ब्यूरोमा उजुरी दिनुहोस्।'],
    ],
  },
  photo: {
    name: ['Photos or posts without my consent', 'अनुमतिबिना राखिएका फोटो वा पोस्ट'], links: [H.ncii, H.takeItDown, H.googleImage, H.forms],
    steps: [
      ['Save the link and a screenshot as proof.', 'प्रमाणका लागि लिंक र स्क्रिनसट राख्नुहोस्।'],
      ['Report the post in the app. For private pictures use the services below.', 'एपमा पोस्ट रिपोर्ट गर्नुहोस्। निजी तस्बिर भए तलका सेवा प्रयोग गर्नुहोस्।'],
      ['Report to the Cyber Bureau. Publishing private pictures to harm someone is serious.', 'साइबर ब्यूरोमा उजुरी दिनुहोस्। हानि गर्न निजी तस्बिर राख्नु गम्भीर कुरा हो।'],
    ],
  },
  document: {
    name: ['An ID or document online', 'अनलाइनमा भएको परिचयपत्र वा कागजात'], links: [H.googleRemove, H.forms],
    steps: [
      ['Ask the website to remove it at once, and Google to hide it.', 'वेबसाइटलाई तुरुन्त हटाउन र Google लाई लुकाउन भन्नुहोस्।'],
      ['Tell your bank and wallet that a copy of your ID is out.', 'परिचयपत्रको प्रतिलिपि बाहिर गएको बैंक र वालेटलाई भन्नुहोस्।'],
      ['Keep a police record in case someone uses it.', 'कसैले प्रयोग गरे काम लाग्ने गरी प्रहरीमा अभिलेख राख्नुहोस्।'],
    ],
  },
  privacy: {
    name: ['What strangers can see', 'अपरिचितले देख्ने कुरा'], links: [H.facebookPrivacy, H.googleCheck],
    steps: [
      ['Set old posts, photos and your friends list to Friends only.', 'पुराना पोस्ट, फोटो र साथीहरूको सूची Friends मात्र बनाउनुहोस्।'],
      ['Take your phone number, address and birthday off your profile.', 'प्रोफाइलबाट फोन नम्बर, ठेगाना र जन्ममिति हटाउनुहोस्।'],
      ['Turn off “let search engines link to my profile”.', '“Search engine ले मेरो प्रोफाइल देखाउने” विकल्प बन्द गर्नुहोस्।'],
    ],
  },
} as const satisfies Record<string, { name: Pair; links: readonly Help[]; steps: Pair[] }>;
export type RemoveId = keyof typeof REMOVE;

/** Letters are made in the browser. The blanks are for the person to fill in. */
export const TEMPLATE = {
  en: (what: string, where: string) => `Subject: Please remove my personal information

Hello,

Your website or service shows my personal information without my consent.

What: ${what || '[what is shown, for example my phone number]'}
Where: ${where || '[page address]'}

Please remove it, delete the copies you hold, and confirm to me in writing when this is done. If you cannot remove it, please tell me why.

If you must check who I am, please ask only for what is needed. I will not send passwords or full financial details.

Thank you,
[your name]
[your email]`,
  ne: (what: string, where: string) => `विषय: मेरो व्यक्तिगत विवरण हटाइदिनुहुन अनुरोध

नमस्कार,

तपाईंको वेबसाइट वा सेवामा मेरो अनुमतिबिना मेरो व्यक्तिगत विवरण देखिएको छ।

के: ${what || '[देखिएको कुरा, जस्तै मेरो फोन नम्बर]'}
कहाँ: ${where || '[पृष्ठको ठेगाना]'}

कृपया यो हटाइदिनुहोस्, तपाईंसँग भएका प्रतिलिपि मेटाउनुहोस् र काम भएपछि मलाई लिखित रूपमा जानकारी दिनुहोस्। हटाउन नमिल्ने भए कारण बताइदिनुहोस्।

मेरो पहिचान जाँच्नुपर्ने भए आवश्यक कुरा मात्र माग्नुहोस्। म पासवर्ड वा पूरा आर्थिक विवरण पठाउँदिनँ।

धन्यवाद,
[तपाईंको नाम]
[तपाईंको इमेल]`,
};

// ---------------------------------------------------------------- reporting
export const REPORT_STEPS: { title: Pair; text: Pair }[] = [
  { title: ['Name what happened', 'के भयो छुट्याउनुहोस्'], text: ['Money fraud, hacked or fake account, private pictures, or something else. The Cyber Bureau has a form for each.', 'आर्थिक ठगी, ह्याक वा नक्कली खाता, निजी तस्बिर, वा अन्य। साइबर ब्यूरोमा हरेकको फारम छ।'] },
  { title: ['Keep the evidence', 'प्रमाण जोगाउनुहोस्'], text: ['Do not delete chats, emails or call records, even if you feel ashamed.', 'लाज लागे पनि च्याट, इमेल वा कल विवरण नमेटाउनुहोस्।'] },
  { title: ['Save screenshots and payment records', 'स्क्रिनसट र भुक्तानी विवरण राख्नुहोस्'], text: ['Include the profile link or number, the transaction ID and the amount.', 'प्रोफाइल लिंक वा नम्बर, कारोबार ID र रकम देखिने गरी राख्नुहोस्।'] },
  { title: ['Write down dates and times', 'मिति र समय लेख्नुहोस्'], text: ['When they first wrote, when you paid, when you noticed.', 'पहिलो सन्देश कहिले आयो, कहिले तिर्नुभयो, कहिले थाहा पाउनुभयो।'] },
  { title: ['Prepare the complaint', 'उजुरी तयार गर्नुहोस्'], text: ['Download the official form, or write the same facts by hand or on a computer, in Nepali or English.', 'आधिकारिक फारम डाउनलोड गर्नुहोस्, वा त्यही विवरण हातले वा कम्प्युटरमा, नेपाली वा अङ्ग्रेजीमा लेख्नुहोस्।'] },
  { title: ['Take it to the right office', 'सही कार्यालयमा बुझाउनुहोस्'], text: ['Your nearest police office, or the Cyber Bureau in Bhotahiti, Kathmandu. If you cannot come in person, you can email it.', 'नजिकको प्रहरी कार्यालय, वा काठमाडौँ भोटाहिटीको साइबर ब्यूरो। आफैँ जान नसके इमेल गर्न सकिन्छ।'] },
  { title: ['Follow up', 'फलोअप गर्नुहोस्'], text: ['Ask for your registration number and keep it. For news, call 01-5319044 in office hours.', 'दर्ता नम्बर माग्नुहोस् र जोगाउनुहोस्। पछि बुझ्न कार्यालय समयमा 01-5319044 मा फोन गर्नुहोस्।'] },
];
export const EVIDENCE: Pair[] = [
  ['A copy of your citizenship, national ID, passport or licence. For a child, the birth certificate. (required)', 'नागरिकता, राष्ट्रिय परिचयपत्र, राहदानी वा लाइसेन्सको प्रतिलिपि। बालबालिकाको हकमा जन्मदर्ता। (अनिवार्य)'],
  ['The links (URLs) of the profile, page or post, and clear screenshots. (required)', 'प्रोफाइल, पेज वा पोस्टको लिंक (URL) र स्पष्ट स्क्रिनसट। (अनिवार्य)'],
  ['For money: the statement or receipt with the transaction ID, date and amount.', 'पैसाको हकमा: कारोबार ID, मिति र रकम भएको विवरण वा रसिद।'],
  ['Phone numbers, emails and account names that were used.', 'प्रयोग भएका फोन नम्बर, इमेल र खाताका नाम।'],
  ['For an organisation: its official letterhead and stamp.', 'संस्थाको हकमा: आधिकारिक लेटरहेड र छाप।'],
  ['Never include a password, OTP or PIN.', 'पासवर्ड, OTP वा PIN कहिल्यै नराख्नुहोस्।'],
];

// ---------------------------------------------------------------- learning
export const LESSONS: { icon: LucideIcon; name: Pair; points: Pair[] }[] = [
  { icon: KeyRound, name: ['Codes and PINs', 'कोड र PIN'], points: [
    ['A bank, wallet or the police will never ask for your OTP or PIN.', 'बैंक, वालेट वा प्रहरीले OTP वा PIN कहिल्यै माग्दैनन्।'],
    ['You never need a PIN or a code to receive money.', 'पैसा पाउन PIN वा कोड कहिल्यै चाहिँदैन।'],
    ['If someone hurries you for a code, hang up.', 'कसैले कोडका लागि हतार गराए फोन राख्नुहोस्।'] ] },
  { icon: LinkIcon, name: ['Links and fake websites', 'लिंक र नक्कली वेबसाइट'], points: [
    ['Read the name just before .com or .com.np. esewa-gift.xyz is not eSewa.', '.com वा .com.np अघिको नाम पढ्नुहोस्। esewa-gift.xyz भनेको eSewa होइन।'],
    ['Open banks and wallets from their app, not from a message.', 'बैंक र वालेट सन्देशबाट होइन, आफ्नै एपबाट खोल्नुहोस्।'],
    ['Nepal government websites end in .gov.np, but still type the address yourself.', 'नेपाल सरकारका वेबसाइट .gov.np मा टुङ्गिन्छन्, तैपनि ठेगाना आफैँ लेख्नुहोस्।'] ] },
  { icon: QrCode, name: ['QR codes and payments', 'QR कोड र भुक्तानी'], points: [
    ['Scanning a QR code sends money. It never brings money to you.', 'QR स्क्यान गर्दा पैसा जान्छ, आउँदैन।'],
    ['Check the name on the screen before you confirm.', 'पक्का गर्नुअघि स्क्रिनमा आएको नाम हेर्नुहोस्।'],
    ['A payment screenshot is not proof. Look in your own app.', 'भुक्तानीको स्क्रिनसट प्रमाण होइन। आफ्नै एपमा हेर्नुहोस्।'] ] },
  { icon: Briefcase, name: ['Jobs and visas', 'जागिर र भिसा'], points: [
    ['Do not pay a fee to get a job or an online task.', 'जागिर वा अनलाइन काम पाउन शुल्क नतिर्नुहोस्।'],
    ['Check a foreign job agency with the Department of Foreign Employment: dofe.gov.np.', 'वैदेशिक रोजगार एजेन्सी वैदेशिक रोजगार विभाग dofe.gov.np मा जाँच्नुहोस्।'],
    ['Never hand your passport to someone you met online.', 'अनलाइनमा भेटेको मान्छेलाई राहदानी नदिनुहोस्।'] ] },
  { icon: ShoppingBag, name: ['Buying and selling', 'किनमेल'], points: [
    ['Pay when you have the thing in your hands, if you can.', 'सकेसम्म सामान हातमा आएपछि तिर्नुहोस्।'],
    ['A price far below normal is the bait.', 'असाध्यै सस्तो मूल्य नै पासो हो।'],
    ['Look at the age and comments of the page, not only its followers.', 'पेजका फलोअर मात्र होइन, कति पुरानो र कस्ता कमेन्ट छन् हेर्नुहोस्।'] ] },
  { icon: MessagesSquare, name: ['Friends, love and family', 'साथी, प्रेम र परिवार'], points: [
    ['If a friend asks for money by message, call them first.', 'साथीले सन्देशमा पैसा मागे पहिले फोन गर्नुहोस्।'],
    ['Someone you never met who needs money is a warning sign.', 'कहिल्यै नभेटेको मान्छेलाई पैसा चाहिनु खतराको संकेत हो।'],
    ['Never send pictures you would not want others to see.', 'अरूले देख्दा असजिलो हुने तस्बिर कहिल्यै नपठाउनुहोस्।'] ] },
];
