export const FEATURE_FLAGS = {
  ENABLE_PRO_TIER: false,
} as const;

export interface CheckoutSessionResponse {
  url?: string;
  error?: string;
}

export async function createProCheckoutSession(): Promise<CheckoutSessionResponse> {
  if (!FEATURE_FLAGS.ENABLE_PRO_TIER) {
    return { error: 'Pro tier checkout is disabled in this MVP release.' };
  }
  const response = await fetch('/api/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  return (await response.json()) as CheckoutSessionResponse;
}
