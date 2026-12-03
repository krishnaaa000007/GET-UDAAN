/**
 * Site-wide facts (functionality brief §1). Prices are NOT here: they live in the database
 * (Admin → Pricing) so a price change never needs a code change.
 */
export const SITE = {
  /** Masterclass coupon: a normal coupon (not a partner coupon), so it never removes a partner's credit. */
  masterclassCoupon: { code: "FIRST100", percent: 10 },
  /** Buyer refund guarantee, in days (separate from when partners get their commission). */
  refundGuaranteeDays: 7,
  /** Public media files: Cloudflare R2 bucket "g-media" on our own domain (the r2.dev address is rate-limited, testing only). */
  mediaBaseUrl: "https://media.getudaan.com",
} as const;
