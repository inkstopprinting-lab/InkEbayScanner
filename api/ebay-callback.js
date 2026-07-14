// api/ebay-callback.js
// eBay redirects here after you approve access, with a one-time ?code=...
// This trades that code for a refresh token, then shows it to you ONCE so
// you can paste it into Vercel as an environment variable. After that,
// _ebayAuth.js uses the refresh token forever (it lasts ~18 months) and you
// never need to visit this page again unless it expires.

export default async function handler(req, res) {
  const { code, error } = req.query;

  if (error) {
    res.status(400).send(`eBay returned an error: ${error}`);
    return;
  }
  if (!code) {
    res.status(400).send('Missing authorization code from eBay.');
    return;
  }

  const isSandbox = process.env.EBAY_ENV === 'sandbox';
  const tokenBase = isSandbox
    ? 'https://api.sandbox.ebay.com'
    : 'https://api.ebay.com';

  const clientId = process.env.EBAY_CLIENT_ID;
  const clientSecret = process.env.EBAY_CLIENT_SECRET;
  const redirectUri = process.env.EBAY_REDIRECT_URI; // your RuName again

  const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri
  });

  const tokenRes = await fetch(`${tokenBase}/identity/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${basicAuth}`
    },
    body: body.toString()
  });

  const data = await tokenRes.json();

  if (!tokenRes.ok) {
    res
      .status(500)
      .send(`<pre>eBay token exchange failed:\n${JSON.stringify(data, null, 2)}</pre>`);
    return;
  }

  res.setHeader('Content-Type', 'text/html');
  res.send(`
    <html>
    <body style="font-family: -apple-system, sans-serif; padding: 40px; max-width: 600px; margin: 0 auto; line-height: 1.5;">
      <h2>eBay connected ✅</h2>
      <p>Copy the value in the box below into a Vercel environment variable named
        <code>EBAY_REFRESH_TOKEN</code>, then redeploy your project. You will not
        need to do this again for about ${Math.round((data.refresh_token_expires_in || 0) / 86400)} days.</p>
      <textarea readonly style="width:100%; height:120px; font-family: monospace; font-size:13px; padding:8px;">${data.refresh_token}</textarea>
      <p style="color:#888; font-size:13px;">Keep this private — anyone with it can act on your eBay seller account.</p>
    </body>
    </html>
  `);
}
