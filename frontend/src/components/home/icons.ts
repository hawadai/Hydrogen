import { ArrowLeftRight, Gift, KeyRound, Landmark, MessagesSquare, MousePointerClick, Plane, ReceiptText, ShieldAlert, ShoppingBag, UserRound, Wallet, type LucideIcon } from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  phishing: MousePointerClick, lottery: Gift, impersonation: UserRound, otp: KeyRound, loan_refund: ReceiptText, trading: ArrowLeftRight,
  social: MessagesSquare, account_suspension: ShieldAlert, wallet_reward: Wallet, foreign_employment: Plane, shopping: ShoppingBag, banking: Landmark,
};
export const iconFor = (slug: string) => ICONS[slug] ?? ShieldAlert;
