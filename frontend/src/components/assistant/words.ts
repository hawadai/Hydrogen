/** Everything Cyber Sathi AI says on screen, English beside Nepali so neither can be forgotten. */
import { AudioLines, Banknote, BookOpen, DatabaseZap, Eraser, FileWarning, Gauge, KeyRound, ScanSearch, Siren, type LucideIcon } from 'lucide-react';
import type { Lang } from '../../types/api';

export type Pair = readonly [en: string, ne: string];
export const pick = (pair: Pair, lang: Lang) => pair[lang === 'ne' ? 1 : 0];
/** Numbers the way the language writes them. */
export const digits = (value: string | number, lang: Lang) => (lang === 'ne' ? String(value).replace(/\d/g, (d) => '०१२३४५६७८९'[Number(d)]) : String(value));

export const W = {
  name: ['Cyber Sathi AI', 'साइबर साथी AI'],
  tagline: ['Your Personal Digital Safety Companion', 'तपाईंको डिजिटल सुरक्षाको साथी'],
  welcome: [
    'Namaste! How can I help?',
    'नमस्ते! कसरी सहयोग गरौँ?',
  ],
  placeholder: ['Ask anything…', 'जे पनि सोध्नुहोस्…'],
  independent: [
    'Independent AI, not the police. Never type an OTP or PIN.',
    'स्वतन्त्र AI, प्रहरी होइन। OTP वा PIN नलेख्नुहोस्।',
  ],

  // header
  online: ['Online', 'अनलाइन'],
  offline: ['You are offline', 'इन्टरनेट छैन'],
  unavailable: ['AI is off, guides work', 'AI बन्द छ, मार्गदर्शन चल्छ'],
  connecting: ['Connecting…', 'जोडिँदै…'],
  free: ['Free', 'निःशुल्क'],
  standard: ['Standard', 'Standard'],
  premium: ['Premium', 'Premium'],
  language: ['Language', 'भाषा'],
  settings: ['Settings', 'सेटिङ'],
  fresh: ['New conversation', 'नयाँ कुराकानी'],
  close: ['Close', 'बन्द गर्नुहोस्'],
  back: ['Back to chat', 'कुराकानीमा फर्कनुहोस्'],
  freshSure: ['Start again? This conversation will be cleared.', 'नयाँ सुरु गर्ने? यो कुराकानी मेटिन्छ।'],
  yes: ['Yes, start again', 'हो, नयाँ सुरु गर्नुहोस्'],
  no: ['Keep it', 'राख्नुहोस्'],

  // chat
  menu: ['Add or open', 'थप्नुहोस् वा खोल्नुहोस्'],
  more: ['All tools', 'सबै साधन'],
  you: ['You', 'तपाईं'],
  thinking: ['Cyber Sathi is thinking', 'साइबर साथी सोच्दैछ'],
  send: ['Send', 'पठाउनुहोस्'],
  stopAnswer: ['Stop the answer', 'जवाफ रोक्नुहोस्'],
  mic: ['Speak your message', 'बोलेर लेख्नुहोस्'],
  picture: ['Add a screenshot', 'स्क्रिनसट राख्नुहोस्'],
  pictureReady: ['Screenshot added', 'स्क्रिनसट राखियो'],
  pictureNote: ['It is sent to Google’s AI to be read, then dropped here. Hide private details first.', 'पढ्नका लागि Google को AI मा पठाइन्छ, यहाँ राखिँदैन। पहिले गोप्य विवरण छोप्नुहोस्।'],
  remove: ['Remove', 'हटाउनुहोस्'],
  voiceMode: ['Voice conversation', 'आवाजमा कुराकानी'],
  copy: ['Copy', 'कपी गर्नुहोस्'],
  copied: ['Copied', 'कपी भयो'],
  copyFailed: ['Copying did not work', 'कपी गर्न सकिएन'],
  listen: ['Listen', 'सुन्नुहोस्'],
  helpful: ['Helpful', 'उपयोगी'],
  unhelpful: ['Not helpful', 'उपयोगी भएन'],
  thanks: ['Thank you.', 'धन्यवाद।'],
  sorry: ['Sorry about that. Try asking in other words, or contact the Cyber Bureau directly.', 'माफ गर्नुहोस्। अर्को तरिकाले सोध्नुहोस् वा साइबर ब्यूरोमा सिधै सम्पर्क गर्नुहोस्।'],
  retry: ['Try again', 'फेरि प्रयास गर्नुहोस्'],
  hidden: ['Private details were hidden before this went to the AI.', 'AI मा पठाउनुअघि गोप्य विवरण लुकाइयो।'],
  stopped: ['You stopped this answer.', 'तपाईंले जवाफ रोक्नुभयो।'],
  locked: ['Standard or Premium', 'Standard वा Premium'],
  lockedPremium: ['Premium', 'Premium'],

  // problems
  eOffline: ['You are offline. Emergency help still works. Your message is kept, so try again when you are back.', 'इन्टरनेट छैन। आपतकालीन सहयोग चल्छ। तपाईंको सन्देश सुरक्षित छ, इन्टरनेट आएपछि फेरि प्रयास गर्नुहोस्।'],
  eNetwork: ['The server could not be reached. Try again.', 'सर्भरमा पुग्न सकिएन। फेरि प्रयास गर्नुहोस्।'],
  eCut: ['The answer stopped halfway. Try again. It will not be counted twice.', 'जवाफ बीचमै रोकियो। फेरि प्रयास गर्नुहोस्। दोहोरो गनिँदैन।'],
  eBusy: ['Too many messages at once. Wait a minute, then try again.', 'एकै पटक धेरै सन्देश भए। एक मिनेट पर्खेर फेरि प्रयास गर्नुहोस्।'],
  eServer: ['Something went wrong on our side. Try again.', 'हाम्रोतर्फ समस्या आयो। फेरि प्रयास गर्नुहोस्।'],
  ePicture: ['Use a JPG, PNG or WEBP picture.', 'JPG, PNG वा WEBP तस्बिर राख्नुहोस्।'],

  // free messages
  left6: ['{n} of {m} free messages remaining', '{m} मध्ये {n} वटा निःशुल्क सन्देश बाँकी छन्।'],
  last: ['Your last free AI message for today.', 'आजका लागि तपाईंको अन्तिम निःशुल्क AI सन्देश बाँकी छ।'],
  soon: ['Only {n} left today.', 'आज {n} वटा मात्र बाँकी।'],
  unlimited: ['No daily message limit', 'सन्देशको दैनिक सीमा छैन'],
  again: ['New messages in {t}', '{t} मा नयाँ सन्देश'],
  usedUp: ['Today’s free messages are used.', 'आजका निःशुल्क सन्देश सकिए।'],
  options: ['See options', 'विकल्प हेर्नुहोस्'],
  limitTitle: ['That was today’s 6 messages', 'आजका ६ सन्देश सकिए'],
  limitText: [
    'Paid plans have no message limit.',
    'सशुल्क योजनामा सन्देशको सीमा छैन।',
  ],
  plans: ['See plans', 'योजना हेर्नुहोस्'],
  emergency: ['Emergency Help', 'आपतकालीन सहयोग'],
  emergencyShort: ['Emergency', 'आपतकालीन'],
  lockTitle: ['Part of a paid plan', 'यो सशुल्क योजनामा पर्छ'],
  lockVoice: ['Voice in Nepali and English comes with Standard and Premium.', 'नेपाली र अङ्ग्रेजी आवाज Standard र Premium मा पाइन्छ।'],
  lockPremium: ['This comes with Premium.', 'यो Premium मा पाइन्छ।'],
  lockOther: ['This comes with Standard and Premium.', 'यो Standard र Premium मा पाइन्छ।'],
  notNow: ['Not now', 'अहिले होइन'],

  // voice
  micTitle: ['Use your microphone?', 'माइक्रोफोन प्रयोग गर्ने?'],
  micText: [
    'It listens only while you see the listening sign, and stops when you press stop. Google turns the speech into text. We do not keep the recording. Your browser will ask for permission next.',
    '‘सुन्दैछ’ देखिँदा मात्र यसले सुन्छ र रोक्नुभएपछि बन्द हुन्छ। Google ले बोलीलाई अक्षरमा बदल्छ। हामी रेकर्डिङ राख्दैनौँ। अब ब्राउजरले अनुमति माग्नेछ।',
  ],
  micYes: ['Continue', 'अगाडि बढ्नुहोस्'],
  listening: ['Listening…', 'सुन्दैछ…'],
  writing: ['Writing it down…', 'लेख्दैछ…'],
  thinkingShort: ['Thinking…', 'सोच्दैछ…'],
  speaking: ['Speaking…', 'बोल्दैछ…'],
  ready: ['Tap the circle and speak', 'गोलो थिचेर बोल्नुहोस्'],
  tapStop: ['Tap when you finish', 'बोलिसकेपछि थिच्नुहोस्'],
  tapInterrupt: ['Tap to interrupt', 'बीचमा बोल्न थिच्नुहोस्'],
  endTalk: ['End conversation', 'कुराकानी अन्त्य गर्नुहोस्'],
  handsFreeText: ['Keep listening after each answer', 'हरेक जवाफपछि सुनिरहने'],
  micOff: ['Microphone off', 'माइक बन्द'],
  micOn: ['Microphone on', 'माइक खुला'],
  soundOff: ['Mute the voice', 'आवाज बन्द गर्नुहोस्'],
  soundOn: ['Turn the voice on', 'आवाज खोल्नुहोस्'],
  play: ['Play', 'बजाउनुहोस्'],
  pause: ['Pause', 'रोक्नुहोस्'],
  resume: ['Resume', 'जारी राख्नुहोस्'],
  replay: ['Play from the start', 'सुरुदेखि बजाउनुहोस्'],
  stop: ['Stop', 'बन्द गर्नुहोस्'],
  preparing: ['Preparing the voice…', 'आवाज तयार हुँदैछ…'],
  mDenied: ['The microphone is blocked. Allow it for this website in your browser settings, or type your message.', 'माइक्रोफोन रोकिएको छ। ब्राउजर सेटिङमा यो वेबसाइटलाई अनुमति दिनुहोस्, वा सन्देश लेख्नुहोस्।'],
  mMissing: ['No microphone was found. You can type instead.', 'माइक्रोफोन भेटिएन। लेखेर पठाउन सक्नुहुन्छ।'],
  mSilent: ['Nothing was heard. Speak a little closer and try again.', 'केही सुनिएन। अलि नजिकबाट फेरि बोल्नुहोस्।'],
  mUnsupported: ['This browser cannot use the microphone here. You can type instead.', 'यो ब्राउजरमा माइक्रोफोन चल्दैन। लेखेर पठाउन सक्नुहुन्छ।'],
  vBusy: ['The voice is busy right now. Try again later. The answer is written here.', 'अहिले आवाज व्यस्त छ। केही समयपछि फेरि प्रयास गर्नुहोस्। जवाफ यहीँ लेखिएको छ।'],
  vFailed: ['The voice is not available right now. The answer is written here.', 'अहिले आवाज उपलब्ध छैन। जवाफ यहीँ लेखिएको छ।'],

  // settings
  sReply: ['Reply in', 'जवाफको भाषा'],
  sAuto: ['The language I write in', 'मैले लेखेको भाषामा'],
  sVoice: ['Voice', 'आवाज'],
  sFemale: ['female', 'महिला'],
  sMale: ['male', 'पुरुष'],
  sSpeed: ['Speaking speed', 'बोल्ने गति'],
  sAutoRead: ['Read answers aloud', 'जवाफ आफैँ पढेर सुनाउने'],
  sTest: ['Try this voice', 'यो आवाज सुन्नुहोस्'],
  sTestText: ['Namaste! I am Cyber Sathi. I am here to keep you safe online.', 'नमस्ते! म साइबर साथी हुँ। तपाईंलाई अनलाइनमा सुरक्षित राख्न म यहाँ छु।'],
  sHistory: ['Save my conversations', 'मेरो कुराकानी सुरक्षित राख्ने'],
  sHistoryText: ['Off unless you turn it on. Saved encrypted for your plan, with numbers, links and passwords taken out. Turning it off deletes them.', 'तपाईंले नखोलेसम्म बन्द हुन्छ। नम्बर, लिंक र पासवर्ड हटाएर इन्क्रिप्ट गरी राखिन्छ। बन्द गर्दा सबै मेटिन्छ।'],
  sSaved: ['Saved conversations', 'सुरक्षित कुराकानी'],
  sNoSaved: ['Nothing saved yet.', 'अहिलेसम्म केही सुरक्षित छैन।'],
  sErase: ['Delete everything saved', 'सुरक्षित सबै मेटाउनुहोस्'],
  sEraseText: ['Deletes your settings, checklists, removal requests, scores and conversations, here and on our server.', 'सेटिङ, सूची, हटाउने अनुरोध, स्कोर र कुराकानी यहाँ र हाम्रो सर्भरबाट मेटिन्छ।'],
  sErased: ['Everything was deleted.', 'सबै मेटियो।'],
  sAbout: ['Independent AI assistant, not the police or government. It can make mistakes.', 'स्वतन्त्र AI सहायक, प्रहरी वा सरकार होइन। यसले गल्ती गर्न सक्छ।'],
  sPrivacy: ['How your words are used', 'तपाईंको कुरा कसरी प्रयोग हुन्छ'],
  sPrivacyList: [
    'Your messages go through our server to Google’s AI, which writes the answer. Google may keep them and use them to improve its products.|Passwords, codes, phone numbers, emails and full links we recognise are hidden first.|We do not keep conversations, recordings or screenshots unless you turn saving on. Recordings and screenshots are never kept.|Free messages are counted with a daily scramble of your browser name, device type and network. Two identical phones on one Wi-Fi can share the same six messages.',
    'तपाईंको सन्देश हाम्रो सर्भर हुँदै Google को AI मा जान्छ र उसैले जवाफ लेख्छ। Google ले त्यो राख्न र आफ्ना सेवा सुधार्न प्रयोग गर्न सक्छ।|हामीले चिनेका पासवर्ड, कोड, फोन नम्बर, इमेल र पूरा लिंक पहिले नै लुकाइन्छ।|तपाईंले नखोलेसम्म कुराकानी राखिँदैन। रेकर्डिङ र स्क्रिनसट कहिल्यै राखिँदैन।|निःशुल्क सन्देश ब्राउजर, यन्त्रको प्रकार र नेटवर्कबाट बनेको दैनिक गोप्य कोडले गनिन्छ। एउटै Wi-Fi का उस्तै दुई फोनले तिनै छ सन्देश बाँड्न सक्छन्।',
  ],
} as const satisfies Record<string, Pair>;
export type Word = keyof typeof W;

export const QUICK = [
  { id: 'scam', icon: ScanSearch, name: ['Check a Scam', 'ठगी जाँच गर्नुहोस्'] },
  { id: 'breach', icon: DatabaseZap, name: ['Check Data Breach', 'डेटा लिक जाँच गर्नुहोस्'] },
  { id: 'report', icon: FileWarning, name: ['Report Cybercrime', 'साइबर अपराधको उजुरी गर्नुहोस्'] },
  { id: 'recover', icon: KeyRound, name: ['Recover Hacked Account', 'ह्याक भएको अकाउन्ट फिर्ता पाउनुहोस्'] },
  { id: 'remove', icon: Eraser, name: ['Remove Personal Information', 'व्यक्तिगत विवरण हटाउनुहोस्'] },
  { id: 'money', icon: Banknote, name: ['I Lost Money', 'मेरो पैसा चोरी भयो'] },
  { id: 'talk', icon: AudioLines, name: ['Talk to Cyber Sathi', 'साइबर साथीसँग बोल्नुहोस्'], needs: 'live' },
  { id: 'score', icon: Gauge, name: ['Cyber Safety Score', 'साइबर सुरक्षा स्कोर'], needs: 'score' },
  { id: 'learn', icon: BookOpen, name: ['Learn Cyber Safety', 'साइबर सुरक्षा सिक्नुहोस्'] },
] as const satisfies readonly { id: string; icon: LucideIcon; name: Pair; needs?: string }[];

/** What the first screen offers. Everything else is one press away, under All tools. */
export const FIRST = QUICK.filter((item) => item.id === 'scam' || item.id === 'recover');
export const SCAMMED: Pair = ["I've Been Scammed", 'मलाई ठगी भयो'];

/** Buttons the AI can put under an answer. */
export const ACTION_NAMES = {
  rescue: ['Emergency steps', 'आपतकालीन कदम'],
  scam: ['Check a Scam', 'ठगी जाँच गर्नुहोस्'],
  breach: ['Check Data Breach', 'डेटा लिक जाँच गर्नुहोस्'],
  report: ['Report Cybercrime', 'साइबर अपराधको उजुरी गर्नुहोस्'],
  recover: ['Recover Hacked Account', 'ह्याक भएको अकाउन्ट फिर्ता पाउनुहोस्'],
  remove: ['Remove Personal Information', 'व्यक्तिगत विवरण हटाउनुहोस्'],
  score: ['Cyber Safety Score', 'साइबर सुरक्षा स्कोर'],
  learn: ['Learn Cyber Safety', 'साइबर सुरक्षा सिक्नुहोस्'],
} as const satisfies Record<string, Pair>;

export const ACTION_ICONS: Record<keyof typeof ACTION_NAMES, LucideIcon> = {
  rescue: Siren, scam: ScanSearch, breach: DatabaseZap, report: FileWarning, recover: KeyRound, remove: Eraser, score: Gauge, learn: BookOpen,
};

export const RISK = {
  low: { name: ['LOW RISK', 'कम जोखिम'], tone: 'var(--low)' },
  suspicious: { name: ['SUSPICIOUS', 'शंकास्पद'], tone: 'var(--moderate)' },
  high: { name: ['HIGH RISK', 'उच्च जोखिम'], tone: 'var(--s-orange)' },
  critical: { name: ['CRITICAL RISK', 'गम्भीर जोखिम'], tone: 'var(--high)' },
  insufficient: { name: ['INSUFFICIENT INFORMATION', 'जानकारी पुगेन'], tone: 'var(--unknown)' },
} as const satisfies Record<string, { name: Pair; tone: string }>;
