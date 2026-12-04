# P551 Implementation Checklist

- [x] Extend carrier shipment records to reference exchange fulfilments.
- [x] Enforce exactly one source per carrier shipment.
- [x] Add idempotent exchange carrier booking adapter.
- [x] Add lookup-before-retry for ambiguous provider outcomes.
- [x] Persist provider shipment/tracking/label evidence.
- [x] Update exchange fulfilment tracking and shipped state.
- [x] Add store/MFA-protected booking endpoint.
- [x] Add migration/rollback and source contract.
- [x] Update roadmap and gap register.
- [ ] Execute migration/rollback, PostgreSQL/RLS, carrier sandbox, webhook/build/browser acceptance.
