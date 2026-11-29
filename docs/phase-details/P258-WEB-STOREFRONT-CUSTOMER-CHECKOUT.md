# P258 — Complete Web Storefront Customer Checkout

## Delivered
- Customer sign-in using the existing authentication API and MFA login challenge.
- Customer profile loading and authenticated session stored in sessionStorage.
- Guest cart persisted locally per tenant/store and merged with the authenticated customer's server cart at checkout.
- Product search/category filtering, cart quantity editing and item removal.
- Delivery address, available delivery slot selection, delivery quote preview, promotion code and customer note.
- Cash-on-delivery delivery checkout using server cart, authoritative pricing/tax, promotion evaluation, stock reservation, delivery fee/tax and order creation.
- Customer order history and cancellation request.
- Order confirmation, responsive checkout UI, canonical URL, meta description and Store JSON-LD.
- Added storefront contract tests and CI wiring.

## Deliberate limitations
- Guest browsing/cart is supported, but guest checkout and guest server-cart tokens are not enabled; customer sign-in is required before placing an order.
- Cash on delivery is the only payment method exposed in this phase. Online PSP session creation, redirect/deep-link return, polling and refund/chargeback flows remain open.
- Delivery quote preview is informational and may differ after promotion application; final checkout recalculates delivery fee/tax authoritatively.
- Saved-address book selection, address geocoding/validation, push/email/SMS notifications and full cross-client runtime acceptance remain separate gaps.
