// api/ebay-policies.js
// One-time helper. Visit https://YOUR-APP.vercel.app/api/ebay-policies once,
// after EBAY_REFRESH_TOKEN is set, to see the IDs of your eBay Business
// Policies (shipping, payment, returns). eBay requires these on every offer.
// Copy the IDs you want to use into EBAY_FULFILLMENT_POLICY_ID,
// EBAY_PAYMENT_POLICY_ID, and EBAY_RETURN_POLICY_ID as Vercel env vars.
//
// Note: Business Policies must already be turned on in Seller Hub
// (Account > Business Policies) — eBay creates default ones automatically
// for most sellers, but if this returns empty arrays, turn that on first.

import { getAccessToken } from './_ebayAuth.js';

export default async function handler(req, res) {
  try {
    const accessToken = await getAccessToken();
    const isSandbox = process.env.EBAY_ENV === 'sandbox';
    const apiBase = isSandbox ? 'https://api.sandbox.ebay.com' : 'https://api.ebay.com';
    const marketplaceId = process.env.EBAY_MARKETPLACE_ID || 'EBAY_US';

    const headers = { Authorization: `Bearer ${accessToken}` };

    const [fulfillment, payment, ret] = await Promise.all([
      fetch(`${apiBase}/sell/account/v1/fulfillment_policy?marketplace_id=${marketplaceId}`, { headers }).then(r => r.json()),
      fetch(`${apiBase}/sell/account/v1/payment_policy?marketplace_id=${marketplaceId}`, { headers }).then(r => r.json()),
      fetch(`${apiBase}/sell/account/v1/return_policy?marketplace_id=${marketplaceId}`, { headers }).then(r => r.json())
    ]);

    res.status(200).json({
      fulfillmentPolicies:
        fulfillment.fulfillmentPolicies?.map(p => ({ id: p.fulfillmentPolicyId, name: p.name })) || [],
      paymentPolicies:
        payment.paymentPolicies?.map(p => ({ id: p.paymentPolicyId, name: p.name })) || [],
      returnPolicies:
        ret.returnPolicies?.map(p => ({ id: p.returnPolicyId, name: p.name })) || []
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
