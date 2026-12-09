import Purchases, { type CustomerInfo, type PurchasesPackage } from 'react-native-purchases';
import { Platform } from 'react-native';

import { useApp } from '@/data/store';
import type { Plan } from '@/domain/types';
import { config } from '@/lib/config';

export interface Offer {
  id: 'annual' | 'monthly';
  title: string;
  /** The amount actually charged each period, always shown first. */
  billed: string;
  period: 'year' | 'month';
  /** Secondary only, never larger than the billed amount. */
  perMonth?: string;
  trialDays?: number;
}

export class PurchaseCancelled extends Error {}

export interface Billing {
  readonly provider: 'demo' | 'revenuecat' | 'none';
  readonly canPurchase: boolean;
  offers(): Promise<Offer[]>;
  purchase(id: Offer['id']): Promise<Plan>;
  restore(): Promise<Plan>;
}

const DEMO_OFFERS: Offer[] = [
  { id: 'annual', title: 'Yearly', billed: '$39.99', period: 'year', perMonth: '$3.33', trialDays: 7 },
  { id: 'monthly', title: 'Monthly', billed: '$7.99', period: 'month' },
];

/** Demo: behaves like a store purchase so the flow can be tried end to end. Nothing is charged. */
const demoBilling: Billing = {
  provider: 'demo',
  canPurchase: true,
  offers: async () => DEMO_OFFERS,
  purchase: async () => {
    await new Promise((r) => setTimeout(r, 700));
    useApp.getState().setTier('pro');
    return 'pro';
  },
  restore: async () => useApp.getState().tier,
};

/**
 * StoreKit 2 and Play Billing through RevenueCat. The RevenueCat app user id is the Supabase user id,
 * so the revenuecat-webhook function keeps public.entitlements current. The server reads that table to
 * enforce AI limits, so editing the app gains nothing.
 */
function revenueCatBilling(apiKey: string, entitlement: string): Billing {
  let configured = false;
  const ensure = () => {
    if (!configured) Purchases.configure({ apiKey });
    configured = true;
  };
  const planOf = (info: CustomerInfo): Plan => (info.entitlements.active[entitlement] ? 'pro' : 'free');
  const toOffer = (pkg: PurchasesPackage, id: Offer['id']): Offer => {
    const intro = pkg.product.introPrice;
    const trialDays =
      intro && intro.price === 0
        ? intro.periodNumberOfUnits * (intro.periodUnit === 'WEEK' ? 7 : intro.periodUnit === 'MONTH' ? 30 : 1)
        : undefined;
    return {
      id,
      title: id === 'annual' ? 'Yearly' : 'Monthly',
      billed: pkg.product.priceString,
      period: id === 'annual' ? 'year' : 'month',
      perMonth: id === 'annual' ? (pkg.product.pricePerMonthString ?? undefined) : undefined,
      trialDays,
    };
  };
  const packages = async () => {
    ensure();
    const current = (await Purchases.getOfferings()).current;
    return { annual: current?.annual ?? null, monthly: current?.monthly ?? null };
  };
  return {
    provider: 'revenuecat',
    canPurchase: true,
    async offers() {
      const p = await packages();
      return [p.annual && toOffer(p.annual, 'annual'), p.monthly && toOffer(p.monthly, 'monthly')].filter((o): o is Offer => !!o);
    },
    async purchase(id) {
      const pkg = (await packages())[id];
      if (!pkg) throw new Error('This plan is not available right now.');
      try {
        const { customerInfo } = await Purchases.purchasePackage(pkg);
        const plan = planOf(customerInfo);
        useApp.getState().setTier(plan);
        return plan;
      } catch (e) {
        if ((e as { userCancelled?: boolean }).userCancelled) throw new PurchaseCancelled();
        throw e;
      }
    },
    async restore() {
      ensure();
      const plan = planOf(await Purchases.restorePurchases());
      useApp.getState().setTier(plan);
      return plan;
    },
  };
}

const noBilling: Billing = {
  provider: 'none',
  canPurchase: false,
  offers: async () => DEMO_OFFERS,
  purchase: () => Promise.reject(new Error('Subscribe from the iOS or Android app.')),
  restore: async () => useApp.getState().tier,
};

export const billing: Billing =
  config.mode === 'demo'
    ? demoBilling
    : Platform.OS !== 'web' && config.revenueCatKey
      ? revenueCatBilling(config.revenueCatKey, config.revenueCatEntitlement)
      : noBilling;
