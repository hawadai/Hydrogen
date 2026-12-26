/** The visitor's plan. It belongs to a private key kept in this browser: no name, email or card is asked for. */
import axios from 'axios';
import { load, save } from '../utils/storage';

export type PlanName = 'free' | 'standard' | 'premium';
export type PaidPlan = Exclude<PlanName, 'free'>;

export interface PlanInfo {
  plan: PlanName;
  /** The server knows this browser's key. */
  known: boolean;
  expired: boolean;
  expires_at: string | null;
  /** Checks a day; null means no limit. */
  limit: number | null;
  used: number;
  left: number | null;
  prices: Record<PaidPlan, number>;
  limits: Record<PlanName, number | null>;
  days: number;
  mode: 'demo' | 'esewa-test' | 'esewa';
  /** Orders that were started but not confirmed yet. */
  waiting: string[];
  /** The owner of a Premium plan, or someone they share it with. */
  family: 'owner' | 'member' | null;
  /** How many people an owner can add. */
  family_size: number;
}

export interface FamilyMember {
  id: string;
  name: string;
  added: string;
}

interface Order {
  order: string;
  key: string | null;
  checkout: { url: string; fields: Record<string, string> } | null;
}

const KEY = 'cs.planKey';
const VISITOR = 'cs.visitor';
export const getPlanKey = () => load<string>(KEY, '');
export const setPlanKey = (key: string) => save(KEY, key);

/** A random name for this browser, so people who share a network do not use up each other's free checks. */
let visitor = load<string>(VISITOR, '');
export function planHeaders(): Record<string, string> {
  if (!visitor) {
    visitor = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('');
    save(VISITOR, visitor);
  }
  const key = getPlanKey();
  return { 'X-Visitor': visitor, ...(key ? { 'X-Plan-Key': key } : {}) };
}

/** Told to the rest of the page after a check, so the number of checks left stays right. */
export const USED = 'cs:check-used';
export const checkUsed = () => window.dispatchEvent(new Event(USED));

const client = axios.create({ baseURL: `${import.meta.env.VITE_API_URL ?? ''}/api/plans`, timeout: 30_000 });
client.interceptors.request.use((config) => {
  for (const [name, value] of Object.entries(planHeaders())) if (!config.headers.has(name)) config.headers.set(name, value);
  return config;
});

export const plansApi = {
  me: () => client.get<PlanInfo>('/me').then((r) => r.data),
  /** Looks a key up before it replaces the one in this browser. */
  try: (key: string) => client.get<PlanInfo>('/me', { headers: { 'X-Plan-Key': key } }).then((r) => r.data),
  async order(plan: PaidPlan) {
    const order = (await client.post<Order>('/order', { plan })).data;
    if (order.key) setPlanKey(order.key);
    return order;
  },
  family: () => client.get<{ members: FamilyMember[] }>('/family').then((r) => r.data.members),
  addMember: (name: string) => client.post<{ member: FamilyMember; key: string }>('/family', { name }).then((r) => r.data),
  removeMember: (id: string) => client.delete(`/family/${id}`),
  confirm: (order: string, data = '') => client.post<PlanInfo>('/confirm', { order, data }).then((r) => r.data),
};

/** Opens eSewa's own payment page. The visitor signs in and pays there; this site never sees those details. */
export function openCheckout({ url, fields }: NonNullable<Order['checkout']>) {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = url;
  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value;
    form.append(input);
  }
  document.body.append(form);
  form.submit();
}

/** The order number inside the note eSewa adds to the address. The server checks the note itself. */
export function orderIn(note: string): string {
  try {
    const { transaction_uuid } = JSON.parse(atob(note.replace(/ /g, '+'))) as { transaction_uuid?: unknown };
    return typeof transaction_uuid === 'string' ? transaction_uuid.slice(0, 36) : '';
  } catch {
    return '';
  }
}
