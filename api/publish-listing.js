// api/publish-listing.js
// This is the function your scanner's "Publish to eBay" button calls.
// It takes the listing JSON your AI analysis already produced, plus the
// original photos, and: uploads the photos, creates the inventory item,
// creates a priced offer, and publishes it live.

import { getAccessToken } from './_ebayAuth.js';
import { put } from '@vercel/blob';

const MERCHANT_LOCATION_KEY = 'main-location';

async function ensureLocation(accessToken, apiBase) {
  const check = await fetch(
    `${apiBase}/sell/inventory/v1/location/${MERCHANT_LOCATION_KEY}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (check.status === 200) return;

  await fetch(`${apiBase}/sell/inventory/v1/location/${MERCHANT_LOCATION_KEY}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      location: {
        address: {
          country: process.env.SELLER_COUNTRY || 'US',
          postalCode: process.env.SELLER_POSTAL_CODE
        }
      },
      locationTypes: ['WAREHOUSE'],
      merchantLocationStatus: 'ENABLED'
    })
  });
}

async function guessCategoryId(accessToken, apiBase, query) {
  const r = await fetch(
    `${apiBase}/commerce/taxonomy/v1/category_tree/0/get_category_suggestions?q=${encodeURIComponent(query)}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const data = await r.json();
  return data.categorySuggestions?.[0]?.category?.categoryId || null;
}

function mapCondition(grade) {
  const map = {
    'New with tags': 'NEW',
    'New without tags': 'NEW_OTHER',
    'New other': 'NEW_OTHER',
    'Used - Excellent': 'USED_EXCELLENT',
    'Used - Good': 'USED_GOOD',
    'Used - Fair': 'USED_ACCEPTABLE',
    'For parts or not working': 'FOR_PARTS_OR_NOT_WORKING'
  };
  return map[grade] || 'USED_GOOD';
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Use POST' });
    return;
  }

  try {
    // listing: the JSON object your scanner's AI analysis produced
    // images: array of { base64, mediaType } — the same photos you analyzed
    const { listing, images } = req.body;

    if (!listing || !images || images.length === 0) {
      res.status(400).json({ error: 'Missing listing data or images.' });
      return;
    }

    const isSandbox = process.env.EBAY_ENV === 'sandbox';
    const apiBase = isSandbox ? 'https://api.sandbox.ebay.com' : 'https://api.ebay.com';
    const marketplaceId = process.env.EBAY_MARKETPLACE_ID || 'EBAY_US';
    const accessToken = await getAccessToken();

    // 1. Upload photos to Vercel Blob so eBay can fetch them by public URL
    //    (eBay's Inventory API requires hosted image URLs, not raw file data)
    const imageUrls = [];
    for (let i = 0; i < images.length; i++) {
      const buffer = Buffer.from(images[i].base64, 'base64');
      const ext = (images[i].mediaType || 'image/jpeg').split('/')[1] || 'jpg';
      const blob = await put(`listings/${Date.now()}-${i}.${ext}`, buffer, {
        access: 'public',
        contentType: images[i].mediaType
      });
      imageUrls.push(blob.url);
    }

    // 2. Make sure a shipping/warehouse location exists (required for offers)
    await ensureLocation(accessToken, apiBase);

    // 3. Turn "Brand: Nike" style strings into eBay's aspect format
    const aspects = {};
    (listing.item_specifics || []).forEach(pair => {
      const [k, ...rest] = String(pair).split(':');
      if (k && rest.length) aspects[k.trim()] = [rest.join(':').trim()];
    });

    // 4. Create/update the inventory item
    const sku = `SKU-${Date.now()}`;
    await fetch(`${apiBase}/sell/inventory/v1/inventory_item/${sku}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        product: {
          title: String(listing.listing_title || listing.item_name).slice(0, 80),
          description: listing.description,
          aspects,
          imageUrls
        },
        condition: mapCondition(listing.condition_grade),
        availability: { shipToLocationAvailability: { quantity: 1 } }
      })
    });

    // 5. Figure out an eBay category ID from the item name (required field)
    const categoryId =
      process.env.EBAY_DEFAULT_CATEGORY_ID ||
      (await guessCategoryId(accessToken, apiBase, listing.item_name));

    if (!categoryId) {
      res.status(500).json({
        step: 'category-lookup',
        error: 'Could not determine an eBay category. Set EBAY_DEFAULT_CATEGORY_ID as a fallback.'
      });
      return;
    }

    // 6. Create the offer (price + policies)
    const priceValue =
      parseFloat(String(listing.suggested_price).replace(/[^0-9.]/g, '')) || 0;

    const offerRes = await fetch(`${apiBase}/sell/inventory/v1/offer`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        sku,
        marketplaceId,
        format: 'FIXED_PRICE',
        merchantLocationKey: MERCHANT_LOCATION_KEY,
        categoryId,
        pricingSummary: { price: { value: priceValue.toFixed(2), currency: 'USD' } },
        listingDescription: listing.description,
        listingPolicies: {
          fulfillmentPolicyId: process.env.EBAY_FULFILLMENT_POLICY_ID,
          paymentPolicyId: process.env.EBAY_PAYMENT_POLICY_ID,
          returnPolicyId: process.env.EBAY_RETURN_POLICY_ID
        }
      })
    });

    const offerData = await offerRes.json();
    if (!offerRes.ok) {
      res.status(500).json({ step: 'create-offer', error: offerData });
      return;
    }

    // 7. Publish the offer — this is the step that makes it go live
    const publishRes = await fetch(
      `${apiBase}/sell/inventory/v1/offer/${offerData.offerId}/publish`,
      { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const publishData = await publishRes.json();

    if (!publishRes.ok) {
      res.status(500).json({ step: 'publish-offer', error: publishData });
      return;
    }

    res.status(200).json({
      success: true,
      sku,
      offerId: offerData.offerId,
      listingId: publishData.listingId,
      viewUrl: isSandbox ? null : `https://www.ebay.com/itm/${publishData.listingId}`
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
