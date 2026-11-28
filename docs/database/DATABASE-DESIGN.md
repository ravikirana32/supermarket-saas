# Database Design Blueprint
**Document ID:** DB-001 | **Version:** 1.0 | **Status:** Logical design

## Schemas
platform, identity, tenant, organization, store, catalogue, pricing, inventory, procurement, pos, commerce, payments, marketplace, fulfilment, accounting, subscriptions, notifications, audit, reporting and sync.

## Entity hierarchy
Platform -> Tenant -> Organization -> Store -> Warehouse / POS Terminal. Users are assigned through organization membership and scoped store access.

## Core tables

### Platform and tenancy
tenants, tenant_domains, organizations, organization_settings, organization_members, stores, store_settings, warehouses, pos_terminals, devices.

### Identity
users, user_credentials, roles, permissions, role_permissions, user_store_access, user_sessions, mfa_methods.

### Catalogue and pricing
categories, brands, products, product_variants, product_barcodes, units, unit_conversions, product_images, product_tax_profiles, product_store_settings, price_lists, store_price_lists, product_prices, price_history, promotions, promotion_rules, promotion_rewards, coupons, coupon_redemptions.

### Inventory and procurement
stock_balances, stock_movements, stock_reservations, inventory_batches, stock_transfers, stock_transfer_items, stock_adjustments, stock_adjustment_items, stock_counts, stock_count_items, reorder_rules, suppliers, supplier_products, purchase_orders, purchase_order_items, goods_receipts, goods_receipt_items, supplier_invoices, purchase_returns, supplier_payments.

### POS and commerce
pos_sessions, cash_drawers, cash_movements, sales, sale_items, sale_discounts, sale_payments, sale_returns, sale_return_items, receipt_sequences, cash_reconciliations, customers, customer_addresses, customer_groups, carts, cart_items, orders, order_items, order_status_history, order_substitutions.

### Marketplace and payments
marketplace_stores, store_service_areas, store_commissions, marketplace_order_allocations, marketplace_settlements, store_reviews, payment_methods, payment_providers, payment_intents, payment_transactions, payment_events, refunds, settlements, settlement_items.

### Accounting and SaaS
chart_of_accounts, accounting_periods, journal_entries, journal_entry_lines, general_ledger, tax_codes, tax_transactions, customer_invoices, credit_notes, expenses, bank_reconciliations, subscription_plans, plan_features, plan_limits, subscriptions, subscription_items, subscription_invoices, subscription_payments, usage_records, feature_entitlements, subscription_events.

### Sync and audit
sync_devices, sync_outbox, sync_inbox, sync_checkpoints, sync_conflicts, audit_logs, security_events.

## Required data rules
- UUID identifiers for distributed entities.
- Tenant and store scope on owned data.
- Decimal NUMERIC types for money and measured quantities.
- UTC timestamps; retain explicit business timezone.
- Unique barcode/SKU constraints scoped appropriately.
- Foreign keys and check constraints.
- Immutable stock movements, payment events and posted journals.
- Idempotency keys for transactional commands.
- Effective-dated prices and tax snapshots on completed sales.
- Indexes for tenant/store/product/barcode/time and spatial indexes for geography.
- Partition high-volume tables only when measured scale warrants it.

## Important implementation refinement
This is a logical blueprint, not a final executable DDL. Before each schema is implemented, produce a table dictionary with exact column types, nullability, indexes, constraints, retention rules and migration rollback strategy. Avoid duplicate or denormalized sources of truth.
