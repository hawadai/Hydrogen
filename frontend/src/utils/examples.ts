/** Fictional examples. Every one goes through the real detection engine. */
export const EXAMPLES = {
  url: 'https://nepal-bank-verify.example/login',
  messages: [
    'Congratulations! You have received Rs. 25,000 eSewa cashback.\nSend your OTP immediately to claim your reward.',
    'Tapailai Rs 50000 ko lottery pareko cha.\nPrize lina Rs 1000 processing fee pathaunuhos.',
    'तपाईंले रु ५०,००० जित्नुभएको छ।\nपुरस्कार प्राप्त गर्न आफ्नो OTP पठाउनुहोस्।',
    'Work from home and earn Rs. 8,000 daily.\nPay Rs. 1,500 registration fee to activate your job.',
  ],
  email: {
    sender: 'eSewa Support <esewa.support.team@gmail.com>',
    subject: 'Urgent: your wallet will be suspended',
    body: 'Dear customer,\n\nYour account will be suspended within 24 hours. Verify your password now:\nhttp://esewa-kyc-verify.example/login\n\nSupport Team',
    attachments: 'KYC_form.pdf.exe',
  },
  phone: '9800000000',
  qr: '/examples/demo-qr.png',
  media: '/examples/simulated-ai-sample.png',
};
