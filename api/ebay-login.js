// api/ebay-login.js
// Visit https://YOUR-APP.vercel.app/api/ebay-login once to connect your eBay
// account. It sends you to eBay's consent screen; after you approve, eBay
// sends you to ebay-callback.js with a one-time code.

export default function handler(req, res) {
  const isSandbox = process.env.EBAY_ENV === 'sandbox';
  const authBase = isSandbox
    ? 'https://auth.sandbox.ebay.com'
    : 'https://auth.ebay.com';

  const clientId = process.env.EBAY_CLIENT_ID;
  // IMPORTANT: EBAY_REDIRECT_URI is your "RuName" from the eBay Developer
  // Portal (a short identifier eBay gives you), NOT your literal callback URL.
  const redirectUri = process.env.EBAY_REDIRECT_URI;

  const scopes = [
    'https://api.ebay.com/oauth/api_scope/sell.inventory',
    'https://api.ebay.com/oauth/api_scope/sell.account.readonly'
  ].join(' ');

  const url =
    `${authBase}/oauth2/authorize` +
    `?client_id=${encodeURIComponent(clientId)}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&response_type=code` +
    `&scope=${encodeURIComponent(scopes)}`;

  res.writeHead(302, { Location: url });
  res.end();
}
