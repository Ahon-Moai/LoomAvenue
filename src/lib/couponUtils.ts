import { CartItem, Coupon, Product } from '../types';

export interface CouponEvaluationResult {
  valid: boolean;
  coupon?: Coupon;
  discountAmount: number;
  eligibleSubtotal: number;
  eligibleProductIds: string[];
  error?: string;
}

export function getCartItemFinalAmount(item: CartItem): number {
  const offer = item.selectedOffer;
  if (!offer) {
    return item.product.price * item.quantity;
  }
  const offerQty = offer.quantity > 0 ? offer.quantity : 1;
  const sets = Math.max(1, Math.floor(item.quantity / offerQty));
  let singleSetOriginal = item.product.price;
  const bundles = item.bundleSelections || [];
  for (let b = 0; b < offerQty - 1; b++) {
    singleSetOriginal += bundles[b] ? bundles[b].price : item.product.price;
  }
  const originalTotal = singleSetOriginal * sets;
  let savings = 0;
  if (offer.fixedDiscount) {
    savings = offer.fixedDiscount * sets;
  } else if (offer.discountPercentage) {
    savings = (singleSetOriginal * (offer.discountPercentage / 100)) * sets;
  }
  return Math.max(0, originalTotal - savings);
}

export function isCouponExpired(coupon: Coupon): boolean {
  if (!coupon.expiresAt) return false;
  const expiry = new Date(coupon.expiresAt);
  if (isNaN(expiry.getTime())) return false;
  // Treat expiresAt date as valid through the end of that day
  expiry.setHours(23, 59, 59, 999);
  return Date.now() > expiry.getTime();
}

export function isCouponAvailable(coupon: Coupon): boolean {
  if (!coupon.isActive) return false;
  if (isCouponExpired(coupon)) return false;
  if (coupon.maxUses !== undefined && coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) {
    return false;
  }
  return true;
}

export function evaluateCouponForCart(
  rawCode: string,
  coupons: Coupon[],
  cart: CartItem[],
  allProducts: Product[]
): CouponEvaluationResult {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return { valid: false, discountAmount: 0, eligibleSubtotal: 0, eligibleProductIds: [], error: 'Please enter a coupon code.' };
  }

  const coupon = coupons.find(c => c.code.trim().toUpperCase() === code);
  if (!coupon) {
    return { valid: false, discountAmount: 0, eligibleSubtotal: 0, eligibleProductIds: [], error: 'Invalid coupon code.' };
  }

  if (!coupon.isActive) {
    return { valid: false, coupon, discountAmount: 0, eligibleSubtotal: 0, eligibleProductIds: [], error: 'This coupon is currently paused.' };
  }

  if (isCouponExpired(coupon)) {
    return { valid: false, coupon, discountAmount: 0, eligibleSubtotal: 0, eligibleProductIds: [], error: 'This coupon has expired.' };
  }

  if (coupon.maxUses !== undefined && coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) {
    return { valid: false, coupon, discountAmount: 0, eligibleSubtotal: 0, eligibleProductIds: [], error: 'This coupon has reached its maximum usage limit.' };
  }

  if (cart.length === 0) {
    return { valid: false, coupon, discountAmount: 0, eligibleSubtotal: 0, eligibleProductIds: [], error: 'Add items to your basket before applying a coupon.' };
  }

  const isStorewide = !coupon.applicableProductIds || coupon.applicableProductIds.length === 0;
  const matchingItems = isStorewide
    ? cart
    : cart.filter(item => coupon.applicableProductIds.includes(item.product.id));

  if (matchingItems.length === 0) {
    const targetedNames = (coupon.applicableProductIds || [])
      .map(id => allProducts.find(p => p.id === id)?.name)
      .filter((n): n is string => Boolean(n));

    const namesText = targetedNames.length > 0
      ? targetedNames.slice(0, 3).join(', ') + (targetedNames.length > 3 ? ` +${targetedNames.length - 3} more` : '')
      : 'specific products';

    return {
      valid: false,
      coupon,
      discountAmount: 0,
      eligibleSubtotal: 0,
      eligibleProductIds: [],
      error: `Coupon ${coupon.code} is only valid for: ${namesText}.`
    };
  }

  const eligibleSubtotal = matchingItems.reduce((sum, item) => sum + getCartItemFinalAmount(item), 0);

  if (coupon.minOrderAmount && coupon.minOrderAmount > 0 && eligibleSubtotal < coupon.minOrderAmount) {
    return {
      valid: false,
      coupon,
      discountAmount: 0,
      eligibleSubtotal,
      eligibleProductIds: matchingItems.map(i => i.product.id),
      error: `Requires minimum TK ${coupon.minOrderAmount.toFixed(0)} on eligible items.`
    };
  }

  let discountAmount = 0;
  if (coupon.discountType === 'percentage') {
    const pct = Math.min(100, Math.max(0, coupon.discountValue));
    discountAmount = eligibleSubtotal * (pct / 100);
  } else {
    discountAmount = Math.min(eligibleSubtotal, Math.max(0, coupon.discountValue));
  }

  // Round to 2 decimal places cleanly
  discountAmount = Math.round(discountAmount * 100) / 100;

  return {
    valid: true,
    coupon,
    discountAmount,
    eligibleSubtotal,
    eligibleProductIds: Array.from(new Set(matchingItems.map(i => i.product.id)))
  };
}
