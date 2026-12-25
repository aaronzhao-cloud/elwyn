export type PlanKey = 'single' | 'pack3' | 'monthly' | 'yearly' | 'couple';

/** Fixed USD prices for the four multi-report products (Single Report uses each test's own price). */
export const PLAN_PRICES_USD: Record<Exclude<PlanKey, 'single'>, number> = {
  pack3: 14.9,
  monthly: 9.9,
  yearly: 49.9,
  couple: 9.9,
};

export const EXIT_OFFER_USD = 4.9;
export const EXIT_OFFER_MINUTES = 15;
