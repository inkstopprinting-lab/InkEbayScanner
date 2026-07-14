// api/_ebayAuth.js
// Shared helper: turns your long-lived EBAY_REFRESH_TOKEN into a short-lived
// access token that every other function needs to call eBay's API.
// The underscore prefix keeps Vercel from treating this as its own endpoint.

let cachedToken = null;
let cachedExpiry = 0;

export async function getAccessToken() {
  // Reuse the token if we already fetched one and it hasn't expired yet.
  if (cachedToken && Date.now() < cachedExpiry) {
    return cachedToken;
  }

  const isSandbox = process.env.EBAY_ENV === 'sandbox';
  const tokenBase = isSandbox
    ? 'https://api.sandbox.ebay.com'
    : 'https://api.ebay.com';

  const clientId = process.env.EBAY_CLIENT_ID;
  const clientSecret = process.env.EBAY_CLIENT_SECRET;
  const refreshToken = process.env.EBAY_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      'Missing EBAY_CLIENT_ID, EBAY_CLIENT_SECRET, or EBAY_REFRESH_TOKEN environment variable.'
    );
  }

  const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

  const scopes = [
    'https://api.ebay.com/oauth/api_scope/sell.inventory',
    'https://api.ebay.com/oauth/api_scope/sell.account.readonly'
  ].join(' ');

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    scope: scopes
  });

  const r = await fetch(`${tokenBase}/identity/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${basicAuth}`
    },
    body: body.toString()
  });

  const data = await r.json();

  if (!r.ok) {
    throw new Error('Failed to refresh eBay access token: ' + JSON.stringify(data));
  }

  cachedToken = data.access_token;
  // Refresh a minute early to be safe.
  cachedExpiry = Date.now() + (data.expires_in - 60) * 1000;
  return cachedToken;
}
