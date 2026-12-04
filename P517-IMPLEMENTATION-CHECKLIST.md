# P517 Implementation Checklist

- [x] Add unique composite keys for return request/order, delivery/order and proof/driver/timestamp.
- [x] Add composite foreign keys to bind request and delivery to the same order.
- [x] Bind POD link to exact immutable proof/driver/timestamp tuple.
- [x] Revalidate exact POD correlation at inspection completion.
- [x] Display delivery, driver and proof timestamp in Store Admin.
- [x] Add focused source contract and update roadmap/gap register.
- [ ] Execute migration/rollback, PostgreSQL/RLS, API/build/browser and delivery acceptance.
