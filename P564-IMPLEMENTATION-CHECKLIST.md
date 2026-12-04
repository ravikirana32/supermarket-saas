# P564 Implementation Checklist

- [x] Add authenticated customer exchange settlement-status route.
- [x] Reuse customer/order/quote-scoped settlement lookup.
- [x] Expose settlement amount/type/status, latest payment attempt and refund confirmation state.
- [x] Load settlement status for regular orders and marketplace child orders in Customer Mobile.
- [x] Display payment/refund progress alongside fulfilment/POD state.
- [x] Add focused source contract and update roadmap/gap register.
- [ ] Execute TypeScript/build, authenticated/guest API, PostgreSQL/RLS and mobile browser/device acceptance locally.
