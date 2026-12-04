import { createHash } from "node:crypto";
import { QueryTypes, type Transaction } from "sequelize";
import { sequelize } from "../db/index.js";

function fail(code: string, statusCode = 409): never {
  throw Object.assign(new Error(code), { statusCode });
}
const amount = (v: unknown) => BigInt(String(v ?? "0"));
const maxMinor = 9223372036854775807n;

export function calculateGstBreakdown(taxableMinor: string, rateBps: number, intraState: boolean) {
  const taxable = BigInt(taxableMinor);
  if (taxable < 0n || !Number.isInteger(rateBps) || rateBps < 0 || rateBps > 10000) fail("INVALID_GST_INPUT", 400);
  const tax = (taxable * BigInt(rateBps) + 5000n) / 10000n;
  const cgst = intraState ? tax / 2n : 0n;
  const sgst = intraState ? tax - cgst : 0n;
  const igst = intraState ? 0n : tax;
  return { taxMinor: tax.toString(), cgstMinor: cgst.toString(), sgstMinor: sgst.toString(), igstMinor: igst.toString(),
    cgstRateBps: intraState ? Math.floor(rateBps / 2) : 0,
    sgstRateBps: intraState ? rateBps - Math.floor(rateBps / 2) : 0,
    igstRateBps: intraState ? 0 : rateBps };
}
export function assertBalancedPlatformLedgerLines(lines: Array<{debit: bigint; credit: bigint}>) {
  const debit = lines.reduce((n, line) => n + line.debit, 0n);
  const credit = lines.reduce((n, line) => n + line.credit, 0n);
  if (debit !== credit || debit <= 0n || debit > maxMinor) fail("PLATFORM_LEDGER_UNBALANCED");
  if (lines.some(line => line.debit < 0n || line.credit < 0n || (line.debit > 0n && line.credit > 0n))) fail("INVALID_PLATFORM_LEDGER_LINE");
  return { debit, credit };
}

export async function configurePlatformFinance(input: {
  legalName: string; gstin: string | null; stateCode: string; registered: boolean;
  currencyCode: string; sacCode: string; taxRateBps: number; effectiveFrom: Date;
  sourceReference: string; actorUserId: string;
}) {
  if (input.legalName.trim().length < 2 || !/^[0-9]{2}$/.test(input.stateCode) ||
      !/^[A-Z]{3}$/.test(input.currencyCode) || (input.registered && input.currencyCode!=="INR") || !/^[0-9]{6,8}$/.test(input.sacCode) ||
      !Number.isInteger(input.taxRateBps) || input.taxRateBps < 0 || input.taxRateBps > 10000 ||
      input.sourceReference.trim().length < 8 ||
      (input.registered && (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(input.gstin ?? "") || !(input.gstin ?? "").startsWith(input.stateCode))) || (!input.registered && (input.taxRateBps !== 0 || input.gstin !== null))) {
    fail("INVALID_PLATFORM_FINANCE_CONFIGURATION", 400);
  }
  return sequelize.transaction(async transaction => {
    await sequelize.query(`INSERT INTO platform.finance_settings
      (singleton_id,legal_name,gstin,state_code,is_gst_registered,currency_code,sac_code,updated_by,updated_at)
      VALUES (1,:legalName,:gstin,:stateCode,:registered,:currency,:sacCode,:actor,now())
      ON CONFLICT(singleton_id) DO UPDATE SET legal_name=EXCLUDED.legal_name,gstin=EXCLUDED.gstin,
      state_code=EXCLUDED.state_code,is_gst_registered=EXCLUDED.is_gst_registered,
      currency_code=EXCLUDED.currency_code,sac_code=EXCLUDED.sac_code,updated_by=EXCLUDED.updated_by,updated_at=now()`,
      { replacements: { ...input, actor: input.actorUserId, currency: input.currencyCode }, transaction });
    await sequelize.query(`UPDATE platform.gst_rate_rules SET effective_to=CAST(:effectiveFrom AS date) - 1
      WHERE sac_code=:sacCode AND effective_to IS NULL AND effective_from<:effectiveFrom::date`,
      { replacements: { sacCode: input.sacCode, effectiveFrom: input.effectiveFrom }, transaction });
    await sequelize.query(`INSERT INTO platform.gst_rate_rules
      (sac_code,rate_bps,effective_from,source_reference,created_by)
      VALUES (:sacCode,:rate,:effectiveFrom,:source,:actor)
      ON CONFLICT(sac_code,effective_from) DO UPDATE SET rate_bps=EXCLUDED.rate_bps,
      source_reference=EXCLUDED.source_reference,created_by=EXCLUDED.created_by`,
      { replacements: { sacCode: input.sacCode, rate: input.taxRateBps, effectiveFrom: input.effectiveFrom,
        source: input.sourceReference.trim(), actor: input.actorUserId }, transaction });
    return { configured: true, sacCode: input.sacCode, taxRateBps: input.taxRateBps };
  });
}

export async function getPlatformFinanceConfiguration() {
  const settings = await sequelize.query(`SELECT legal_name,gstin,state_code,is_gst_registered,currency_code,sac_code,updated_at
    FROM platform.finance_settings WHERE singleton_id=1`, { type: QueryTypes.SELECT });
  const rules = await sequelize.query(`SELECT sac_code,rate_bps,effective_from,effective_to,source_reference
    FROM platform.gst_rate_rules ORDER BY sac_code,effective_from DESC`, { type: QueryTypes.SELECT });
  return { settings: settings[0] ?? null, gstRateRules: rules };
}

async function buildTaxSnapshot(tenantId: string, taxableMinor: bigint, invoiceDate: Date, transaction: Transaction) {
  const settings = await sequelize.query<any>(`SELECT legal_name,gstin,state_code,is_gst_registered,currency_code,sac_code
    FROM platform.finance_settings WHERE singleton_id=1 FOR SHARE`, { type: QueryTypes.SELECT, transaction });
  if (!settings.length) fail("PLATFORM_FINANCE_NOT_CONFIGURED", 409);
  const recipient = await sequelize.query<any>(`SELECT legal_name,gstin,state_code
    FROM platform.tenant_billing_profiles WHERE tenant_id=:tenantId FOR SHARE`,
    { replacements: { tenantId }, type: QueryTypes.SELECT, transaction });
  if (!recipient.length) fail("TENANT_BILLING_PROFILE_REQUIRED", 409);
  const s = settings[0], r = recipient[0];
  if (!/^[0-9]{2}$/.test(String(r.state_code ?? ""))) fail("TENANT_BILLING_STATE_REQUIRED", 409);
  const rules = await sequelize.query<any>(`SELECT id,rate_bps FROM platform.gst_rate_rules
    WHERE sac_code=:sacCode
      AND effective_from<=:invoiceDate AND (effective_to IS NULL OR effective_to>=:invoiceDate)
    ORDER BY effective_from DESC LIMIT 1`, { replacements: { invoiceDate, sacCode: s.sac_code }, type: QueryTypes.SELECT, transaction });
  if (!rules.length) fail("GST_RATE_RULE_NOT_FOUND_FOR_INVOICE_DATE", 409);
  const rule = rules[0], rate = s.is_gst_registered ? Number(rule.rate_bps) : 0;
  const intra = s.state_code === r.state_code;
  const breakdown = calculateGstBreakdown(taxableMinor.toString(), rate, intra);
  const cgstRate = breakdown.cgstRateBps, sgstRate = breakdown.sgstRateBps, igstRate = breakdown.igstRateBps;
  const tax = amount(breakdown.taxMinor), cgst = amount(breakdown.cgstMinor), sgst = amount(breakdown.sgstMinor), igst = amount(breakdown.igstMinor);
  return {
    supplierGstin: s.gstin, recipientGstin: r.gstin, sacCode: s.sac_code,
    placeSupplyState: r.state_code, supplyType: intra ? "intra_state" : "inter_state",
    taxableMinor: taxableMinor.toString(), rateBps: rate,
    cgstRateBps: cgstRate, sgstRateBps: sgstRate, igstRateBps: igstRate,
    cgstMinor: cgst.toString(), sgstMinor: sgst.toString(), igstMinor: igst.toString(),
    taxMinor: tax.toString(), ruleId: rule.id, currencyCode: s.currency_code,
    snapshot: { supplierLegalName: s.legal_name, supplierGstin: s.gstin,
      recipientLegalName: r.legal_name, recipientGstin: r.gstin, recipientState: r.state_code, sacCode: s.sac_code,
      invoiceDate: invoiceDate.toISOString(), rateBps: rate, sourceRuleId: rule.id }
  };
}

async function insertJournal(transaction: Transaction, input: {
  sourceType: string; sourceId: string; tenantId: string; currencyCode: string;
  memo: string; actorUserId: string | null; lines: Array<{ account: string; debit: bigint; credit: bigint }>;
}) {
  const prior = await sequelize.query<any>(`SELECT id FROM platform.ledger_journals
    WHERE source_type=:sourceType AND source_id=:sourceId`,
    { replacements: { sourceType: input.sourceType, sourceId: input.sourceId }, type: QueryTypes.SELECT, transaction });
  if (prior.length) return { id: prior[0].id, replayed: true };
  assertBalancedPlatformLedgerLines(input.lines);
  const journal = await sequelize.query<any>(`INSERT INTO platform.ledger_journals
    (source_type,source_id,tenant_id,currency_code,memo,created_by)
    VALUES (:sourceType,:sourceId,:tenantId,:currency,:memo,:actor) RETURNING id`,
    { replacements: { sourceType: input.sourceType, sourceId: input.sourceId, tenantId: input.tenantId,
      currency: input.currencyCode, memo: input.memo, actor: input.actorUserId },
      type: QueryTypes.SELECT, transaction });
  for (let i = 0; i < input.lines.length; i++) {
    const line = input.lines[i];
    await sequelize.query(`INSERT INTO platform.ledger_journal_lines
      (journal_id,line_number,account_code,debit_minor,credit_minor)
      VALUES (:journalId,:lineNumber,:account,:debit,:credit)`,
      { replacements: { journalId: journal[0].id, lineNumber: i + 1, account: line.account,
        debit: line.debit.toString(), credit: line.credit.toString() }, transaction });
  }
  return { id: journal[0].id, replayed: false };
}

export async function calculatePlatformInvoiceTaxInTransaction(transaction: Transaction, input:{tenantId:string;taxableMinor:string;invoiceDate:Date}) {
  return buildTaxSnapshot(input.tenantId, amount(input.taxableMinor), input.invoiceDate, transaction);
}

export async function postPlatformInvoiceLedgerInTransaction(transaction: Transaction, input: {
  invoiceId: string; tenantId: string; subtotalMinor: string; taxMinor: string;
  totalMinor: string; currencyCode: string; invoiceDate: Date; actorUserId: string | null; taxSnapshot?: any;
}) {
  const subtotal = amount(input.subtotalMinor);
  const snapshot = input.taxSnapshot ?? await buildTaxSnapshot(input.tenantId, subtotal, input.invoiceDate, transaction);
  if (snapshot.currencyCode !== input.currencyCode || amount(snapshot.taxMinor) !== amount(input.taxMinor) ||
      amount(input.totalMinor) !== subtotal + amount(snapshot.taxMinor)) fail("INVOICE_GST_AMOUNT_MISMATCH", 409);
  await sequelize.query(`INSERT INTO platform.subscription_invoice_tax_snapshots
    (invoice_id,supplier_gstin,recipient_gstin,sac_code,place_supply_state,supply_type,
     taxable_minor,rate_bps,cgst_rate_bps,sgst_rate_bps,igst_rate_bps,cgst_minor,sgst_minor,igst_minor,
     tax_minor,currency_code,gst_rule_id,snapshot)
    VALUES (:invoiceId,:supplierGstin,:recipientGstin,:sacCode,:place,:supply,:taxable,:rate,
     :cgstRate,:sgstRate,:igstRate,:cgst,:sgst,:igst,:tax,:currency,:ruleId,CAST(:snapshot AS jsonb))`,
    { replacements: { invoiceId: input.invoiceId, supplierGstin: snapshot.supplierGstin,
      recipientGstin: snapshot.recipientGstin, sacCode: snapshot.sacCode, place: snapshot.placeSupplyState,
      supply: snapshot.supplyType, taxable: snapshot.taxableMinor, rate: snapshot.rateBps,
      cgstRate: snapshot.cgstRateBps, sgstRate: snapshot.sgstRateBps, igstRate: snapshot.igstRateBps,
      cgst: snapshot.cgstMinor, sgst: snapshot.sgstMinor, igst: snapshot.igstMinor,
      tax: snapshot.taxMinor, currency: snapshot.currencyCode, ruleId: snapshot.ruleId,
      snapshot: JSON.stringify(snapshot.snapshot) }, transaction });
  const lines = [
    { account: "1100-AR", debit: amount(input.totalMinor), credit: 0n },
    { account: "4100-SUBSCRIPTION-REVENUE", debit: 0n, credit: subtotal },
    { account: "2200-OUTPUT-CGST", debit: 0n, credit: amount(snapshot.cgstMinor) },
    { account: "2210-OUTPUT-SGST", debit: 0n, credit: amount(snapshot.sgstMinor) },
    { account: "2220-OUTPUT-IGST", debit: 0n, credit: amount(snapshot.igstMinor) }
  ].filter(x => x.debit > 0n || x.credit > 0n);
  return insertJournal(transaction, { sourceType: "subscription_invoice", sourceId: input.invoiceId,
    tenantId: input.tenantId, currencyCode: snapshot.currencyCode, memo: "SaaS subscription invoice",
    actorUserId: input.actorUserId, lines });
}

export async function postPlatformPaymentLedgerInTransaction(transaction: Transaction, input: {
  paymentAttemptId: string; invoiceId: string; tenantId: string; amountMinor: string;
  currencyCode: string; actorUserId?: string | null;
}) {
  return insertJournal(transaction, { sourceType: "subscription_payment", sourceId: input.paymentAttemptId,
    tenantId: input.tenantId, currencyCode: input.currencyCode, memo: "Confirmed subscription payment",
    actorUserId: input.actorUserId ?? null, lines: [
      { account: "1010-PAYMENT-CLEARING", debit: amount(input.amountMinor), credit: 0n },
      { account: "1100-AR", debit: 0n, credit: amount(input.amountMinor) }
    ] });
}

export async function postPlatformCreditNoteLedgerInTransaction(transaction: Transaction, input: {
  creditNoteId: string; invoiceId: string; tenantId: string; amountMinor: string; actorUserId: string;
}) {
  const inv = await sequelize.query<any>(`SELECT i.total_minor::text,i.subtotal_minor::text,i.currency_code,
    i.status,s.taxable_minor::text,s.cgst_minor::text,s.sgst_minor::text,s.igst_minor::text,s.tax_minor::text
    FROM platform.subscription_invoices i JOIN platform.subscription_invoice_tax_snapshots s ON s.invoice_id=i.id
    WHERE i.id=:invoiceId FOR UPDATE OF i`, { replacements: { invoiceId: input.invoiceId }, type: QueryTypes.SELECT, transaction });
  if (!inv.length) fail("INVOICE_GST_SNAPSHOT_MISSING", 409);
  const row = inv[0], credit = amount(input.amountMinor), total = amount(row.total_minor);
  if (credit > total) fail("CREDIT_NOTE_EXCEEDS_INVOICE", 409);
  const prior = await sequelize.query<any>(`SELECT COALESCE(sum(c.amount_minor),0)::text credited_minor,
    COALESCE(sum(t.taxable_minor),0)::text taxable_minor,COALESCE(sum(t.cgst_minor),0)::text cgst_minor,
    COALESCE(sum(t.sgst_minor),0)::text sgst_minor,COALESCE(sum(t.igst_minor),0)::text igst_minor,
    COALESCE(sum(t.tax_minor),0)::text tax_minor
    FROM platform.subscription_credit_notes c LEFT JOIN platform.credit_note_tax_snapshots t ON t.credit_note_id=c.id
    WHERE c.invoice_id=:invoiceId AND c.id<>:creditNoteId`,
    { replacements: { invoiceId: input.invoiceId, creditNoteId: input.creditNoteId }, type: QueryTypes.SELECT, transaction });
  const previous = prior[0], cumulative = amount(previous.credited_minor) + credit;
  if (cumulative > total) fail("CREDIT_NOTE_EXCEEDS_INVOICE", 409);
  const cumulativeShare = (v: string) => (amount(v) * cumulative + total / 2n) / total;
  const tax = cumulativeShare(row.tax_minor) - amount(previous.tax_minor);
  const cgst = cumulativeShare(row.cgst_minor) - amount(previous.cgst_minor);
  const igst = cumulativeShare(row.igst_minor) - amount(previous.igst_minor);
  const sgst = tax - cgst - igst;
  const taxable = credit - tax;
  if (taxable < 0n || cgst < 0n || sgst < 0n || igst < 0n) fail("CREDIT_NOTE_TAX_ALLOCATION_INVALID", 409);
  await sequelize.query(`INSERT INTO platform.credit_note_tax_snapshots
    (credit_note_id,taxable_minor,cgst_minor,sgst_minor,igst_minor,tax_minor)
    VALUES (:id,:taxable,:cgst,:sgst,:igst,:tax)`,
    { replacements: { id: input.creditNoteId, taxable: taxable.toString(), cgst: cgst.toString(),
      sgst: sgst.toString(), igst: igst.toString(), tax: tax.toString() }, transaction });
  const arOrRefund = row.status === "paid" ? "2300-CUSTOMER-REFUND-PAYABLE" : "1100-AR";
  const lines = [
    { account: "4190-SUBSCRIPTION-CREDITS", debit: taxable, credit: 0n },
    { account: "2200-OUTPUT-CGST", debit: cgst, credit: 0n },
    { account: "2210-OUTPUT-SGST", debit: sgst, credit: 0n },
    { account: "2220-OUTPUT-IGST", debit: igst, credit: 0n },
    { account: arOrRefund, debit: 0n, credit: credit }
  ].filter(x => x.debit > 0n || x.credit > 0n);
  return insertJournal(transaction, { sourceType: "subscription_credit_note", sourceId: input.creditNoteId,
    tenantId: input.tenantId, currencyCode: row.currency_code, memo: "SaaS subscription credit note",
    actorUserId: input.actorUserId, lines });
}

export async function platformFinanceLedgerReport(from: Date, to: Date) {
  if (!(from < to) || to.getTime() - from.getTime() > 366 * 86400000) fail("INVALID_LEDGER_REPORT_RANGE", 400);
  const [trialBalance, journals, gst, gstr1Invoices, gstr1CreditNotes] = await Promise.all([
    sequelize.query(`SELECT a.account_code,a.account_name,a.account_type,
      COALESCE(sum(CASE WHEN j.id IS NOT NULL THEN l.debit_minor ELSE 0 END),0)::text debit_minor,COALESCE(sum(CASE WHEN j.id IS NOT NULL THEN l.credit_minor ELSE 0 END),0)::text credit_minor
      FROM platform.ledger_accounts a LEFT JOIN platform.ledger_journal_lines l ON l.account_code=a.account_code
      LEFT JOIN platform.ledger_journals j ON j.id=l.journal_id AND j.created_at>=:from AND j.created_at<:to
      GROUP BY a.account_code,a.account_name,a.account_type ORDER BY a.account_code`,
      { replacements: { from, to }, type: QueryTypes.SELECT }),
    sequelize.query(`SELECT j.id,j.source_type,j.source_id,j.tenant_id,j.currency_code,j.memo,j.created_at,
      jsonb_agg(jsonb_build_object('account',l.account_code,'debit',l.debit_minor::text,'credit',l.credit_minor::text)
      ORDER BY l.line_number) lines
      FROM platform.ledger_journals j JOIN platform.ledger_journal_lines l ON l.journal_id=j.id
      WHERE j.created_at>=:from AND j.created_at<:to GROUP BY j.id ORDER BY j.created_at DESC LIMIT 500`,
      { replacements: { from, to }, type: QueryTypes.SELECT }),
    sequelize.query(`SELECT place_supply_state,supply_type,sum(taxable_minor)::text taxable_minor,
      sum(cgst_minor)::text cgst_minor,sum(sgst_minor)::text sgst_minor,sum(igst_minor)::text igst_minor,
      sum(tax_minor)::text tax_minor
      FROM platform.subscription_invoice_tax_snapshots s JOIN platform.subscription_invoices i ON i.id=s.invoice_id
      WHERE i.created_at>=:from AND i.created_at<:to GROUP BY place_supply_state,supply_type ORDER BY place_supply_state`,
      { replacements: { from, to }, type: QueryTypes.SELECT }),
    sequelize.query(`SELECT i.invoice_number,i.created_at invoice_date,t.recipient_gstin,t.sac_code,t.place_supply_state,
      t.supply_type,i.currency_code,t.taxable_minor::text taxable_minor,t.cgst_minor::text cgst_minor,
      t.sgst_minor::text sgst_minor,t.igst_minor::text igst_minor,t.tax_minor::text tax_minor,
      i.total_minor::text total_minor
      FROM platform.subscription_invoices i JOIN platform.subscription_invoice_tax_snapshots t ON t.invoice_id=i.id
      WHERE i.created_at>=:from AND i.created_at<:to ORDER BY i.created_at,i.invoice_number`,
      { replacements: { from, to }, type: QueryTypes.SELECT }),
    sequelize.query(`SELECT i.invoice_number original_invoice_number,c.id credit_note_id,c.created_at,
      c.amount_minor::text credit_amount_minor,ct.taxable_minor::text taxable_minor,ct.cgst_minor::text cgst_minor,
      ct.sgst_minor::text sgst_minor,ct.igst_minor::text igst_minor,ct.tax_minor::text tax_minor,
      t.recipient_gstin,t.place_supply_state,t.sac_code,i.currency_code
      FROM platform.subscription_credit_notes c JOIN platform.subscription_invoices i ON i.id=c.invoice_id
      JOIN platform.subscription_invoice_tax_snapshots t ON t.invoice_id=i.id
      JOIN platform.credit_note_tax_snapshots ct ON ct.credit_note_id=c.id
      WHERE c.created_at>=:from AND c.created_at<:to ORDER BY c.created_at,c.id`,
      { replacements: { from, to }, type: QueryTypes.SELECT })
  ]);
  return { from, to, trialBalance, journals, gstOutwardSummary: gst, gstr1OutwardInvoices: gstr1Invoices, gstr1CreditNotes };
}

export async function upsertTenantBillingProfile(input: {
  tenantId: string; legalName: string; gstin: string | null; stateCode: string;
  billingAddress: Record<string, unknown>; actorUserId: string;
}) {
  if (input.legalName.trim().length < 2 || !/^[0-9]{2}$/.test(input.stateCode) ||
      (input.gstin && (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(input.gstin) || !input.gstin.startsWith(input.stateCode)))) {
    fail("INVALID_TENANT_BILLING_PROFILE", 400);
  }
  const rows = await sequelize.query(`INSERT INTO platform.tenant_billing_profiles
    (tenant_id,legal_name,gstin,state_code,billing_address,updated_by,updated_at)
    VALUES (:tenantId,:legalName,:gstin,:stateCode,CAST(:address AS jsonb),:actor,now())
    ON CONFLICT(tenant_id) DO UPDATE SET legal_name=EXCLUDED.legal_name,gstin=EXCLUDED.gstin,
    state_code=EXCLUDED.state_code,billing_address=EXCLUDED.billing_address,
    updated_by=EXCLUDED.updated_by,updated_at=now()
    RETURNING tenant_id,legal_name,gstin,state_code,billing_address,updated_at`,
    { replacements: { tenantId: input.tenantId, legalName: input.legalName.trim(), gstin: input.gstin,
      stateCode: input.stateCode, address: JSON.stringify(input.billingAddress), actor: input.actorUserId },
      type: QueryTypes.SELECT });
  return rows[0];
}

export async function postPlatformRefundSettlementLedgerInTransaction(transaction: Transaction, input: {
  refundAttemptId: string; creditNoteId: string; tenantId: string; amountMinor: string;
  currencyCode: string; actorUserId?: string | null;
}) {
  return insertJournal(transaction, { sourceType: "subscription_refund_settlement", sourceId: input.refundAttemptId,
    tenantId: input.tenantId, currencyCode: input.currencyCode, memo: "Settled subscription credit-note refund",
    actorUserId: input.actorUserId ?? null, lines: [
      { account: "2300-CUSTOMER-REFUND-PAYABLE", debit: amount(input.amountMinor), credit: 0n },
      { account: "1010-PAYMENT-CLEARING", debit: 0n, credit: amount(input.amountMinor) }
    ] });
}

export async function listPlatformSubscriptionInvoices(tenantId?: string) {
  return sequelize.query(`SELECT i.id,i.tenant_id,i.invoice_number,i.status,i.invoice_kind,i.currency_code,
    i.subtotal_minor::text subtotal_minor,i.tax_minor::text tax_minor,i.total_minor::text total_minor,
    i.period_start,i.period_end,i.due_at,i.paid_at,i.created_at,
    to_jsonb(tax) - 'invoice_id' AS gst_snapshot,
    (SELECT jsonb_build_object('id',e.id,'status',e.status,'irn',e.irn,'acknowledgementNumber',e.acknowledgement_number,'acknowledgementDate',e.acknowledgement_date) FROM platform.subscription_einvoice_submissions e WHERE e.invoice_id=i.id) e_invoice,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('id',c.id,'amountMinor',c.amount_minor::text,'reason',c.reason,'createdAt',c.created_at,
      'refunds',(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',r.id,'status',r.status,'providerCode',r.provider_code,'providerReference',r.provider_reference,'amountMinor',r.amount_minor::text,'failureCode',r.failure_code,'createdAt',r.created_at,'confirmedAt',r.confirmed_at,'failedAt',r.failed_at,'lastProviderEventId',r.last_provider_event_id)), '[]'::jsonb)
       FROM platform.subscription_refund_attempts r WHERE r.credit_note_id=c.id))
      ORDER BY c.created_at) FROM platform.subscription_credit_notes c WHERE c.invoice_id=i.id),'[]'::jsonb) credit_notes
    FROM platform.subscription_invoices i
    LEFT JOIN platform.subscription_invoice_tax_snapshots tax ON tax.invoice_id=i.id
    WHERE (:tenantId::uuid IS NULL OR i.tenant_id=:tenantId::uuid)
    ORDER BY i.created_at DESC LIMIT 500`,
    { replacements: { tenantId: tenantId ?? null }, type: QueryTypes.SELECT });
}

export async function createPlatformEInvoiceSubmission(input:{invoiceId:string;providerCode:string;actorUserId:string}) {
 return sequelize.transaction(async transaction=>{
  const rows=await sequelize.query<any>(`SELECT i.id,i.tenant_id,i.invoice_number,i.currency_code,i.subtotal_minor::text,
    i.tax_minor::text,i.total_minor::text,i.created_at,s.sac_code,s.place_supply_state,s.supply_type,
    s.taxable_minor::text,s.rate_bps,s.cgst_minor::text,s.sgst_minor::text,s.igst_minor::text,
    s.supplier_gstin,s.recipient_gstin,f.legal_name seller_name,f.state_code seller_state,
    b.legal_name buyer_name,b.state_code buyer_state
    FROM platform.subscription_invoices i
    JOIN platform.subscription_invoice_tax_snapshots s ON s.invoice_id=i.id
    JOIN platform.finance_settings f ON f.singleton_id=1
    JOIN platform.tenant_billing_profiles b ON b.tenant_id=i.tenant_id
    WHERE i.id=:invoiceId FOR UPDATE OF i`,
    {replacements:{invoiceId:input.invoiceId},type:QueryTypes.SELECT,transaction});
  const invoice=rows[0];if(!invoice)fail("INVOICE_OR_GST_SNAPSHOT_NOT_FOUND",404);
  if(!invoice.supplier_gstin||!invoice.recipient_gstin||amount(invoice.tax_minor)<=0n)fail("EINVOICE_B2B_GST_DETAILS_REQUIRED",409);
  const rupees=(minor:string)=>Number(amount(minor))/100;
  const issued=new Date(invoice.created_at);
  const invoiceDate=`${String(issued.getUTCDate()).padStart(2,"0")}/${String(issued.getUTCMonth()+1).padStart(2,"0")}/${issued.getUTCFullYear()}`;
  const item={SlNo:"1",PrdDesc:"SaaS subscription service",IsServc:"Y",HsnCd:String(invoice.sac_code),
    Qty:1,Unit:"OTH",UnitPrice:rupees(String(invoice.taxable_minor)),TotAmt:rupees(String(invoice.taxable_minor)),
    AssAmt:rupees(String(invoice.taxable_minor)),GstRt:Number(invoice.rate_bps)/100,
    CgstAmt:rupees(String(invoice.cgst_minor)),SgstAmt:rupees(String(invoice.sgst_minor)),IgstAmt:rupees(String(invoice.igst_minor)),
    TotItemVal:rupees(String(invoice.total_minor))};
  const payload={Version:"1.1",TranDtls:{TaxSch:"GST",SupTyp:"B2B",RegRev:"N",IgstOnIntra:"N"},
    DocDtls:{Typ:"INV",No:String(invoice.invoice_number),Dt:invoiceDate},
    SellerDtls:{Gstin:String(invoice.supplier_gstin),LglNm:String(invoice.seller_name),Stcd:String(invoice.seller_state)},
    BuyerDtls:{Gstin:String(invoice.recipient_gstin),LglNm:String(invoice.buyer_name),Pos:String(invoice.place_supply_state),Stcd:String(invoice.buyer_state)},
    ItemList:[item],ValDtls:{AssVal:rupees(String(invoice.taxable_minor)),CgstVal:rupees(String(invoice.cgst_minor)),
      SgstVal:rupees(String(invoice.sgst_minor)),IgstVal:rupees(String(invoice.igst_minor)),TotInvVal:rupees(String(invoice.total_minor))}};
  const serialized=JSON.stringify(payload),hash=createHash("sha256").update(serialized).digest("hex");
  const existing=await sequelize.query<any>(`SELECT id,status,irn FROM platform.subscription_einvoice_submissions WHERE invoice_id=:invoiceId FOR UPDATE`,
    {replacements:{invoiceId:input.invoiceId},type:QueryTypes.SELECT,transaction});
  if(existing.length&&existing[0].status!=="failed")return {...existing[0],replayed:true};
  if(existing.length){
    const updated=await sequelize.query<any>(`UPDATE platform.subscription_einvoice_submissions SET provider_code=:provider,
      status='pending',request_payload=CAST(:payload AS jsonb),request_hash=:hash,error_code=NULL,submit_attempt_count=0,submit_next_attempt_at=now(),submit_locked_at=NULL,submit_last_error_code=NULL,updated_at=now()
      WHERE invoice_id=:invoiceId RETURNING id,status,request_payload,request_hash`,
      {replacements:{provider:input.providerCode,payload:serialized,hash,invoiceId:input.invoiceId},type:QueryTypes.SELECT,transaction});
    return {...updated[0],replayed:false};
  }
  const created=await sequelize.query<any>(`INSERT INTO platform.subscription_einvoice_submissions
    (invoice_id,provider_code,status,request_payload,request_hash,created_by)
    VALUES(:invoiceId,:provider,'pending',CAST(:payload AS jsonb),:hash,:actor)
    RETURNING id,status,request_payload,request_hash`,
    {replacements:{invoiceId:input.invoiceId,provider:input.providerCode,payload:serialized,hash,actor:input.actorUserId},type:QueryTypes.SELECT,transaction});
  return {...created[0],replayed:false};
 });
}
export async function listPlatformEInvoiceQueue() {
 return sequelize.query(`SELECT e.id,e.invoice_id,e.provider_code,e.status,e.request_payload,e.request_hash,
    e.irn,e.acknowledgement_number,e.acknowledgement_date,e.error_code,e.created_at
    FROM platform.subscription_einvoice_submissions e WHERE e.status IN ('pending','failed')
    ORDER BY e.created_at LIMIT 200`,{type:QueryTypes.SELECT});
}
export async function confirmPlatformEInvoiceSubmission(input:{providerCode:string;eventId:string;invoiceId:string;
  irn:string;acknowledgementNumber:string;acknowledgementDate:Date;signedInvoice:unknown;signedQr:string;payloadHash:string}) {
 return sequelize.transaction(async transaction=>{
  const rows=await sequelize.query<any>(`SELECT * FROM platform.subscription_einvoice_submissions
    WHERE invoice_id=:invoiceId FOR UPDATE`,{replacements:{invoiceId:input.invoiceId},type:QueryTypes.SELECT,transaction});
  const submission=rows[0];if(!submission||submission.provider_code!==input.providerCode)fail("EINVOICE_SUBMISSION_NOT_FOUND",404);
  if(submission.status==="submitted"){
    if(submission.irn===input.irn)return {status:"submitted",replayed:true};
    fail("EINVOICE_ALREADY_SUBMITTED_WITH_DIFFERENT_IRN",409);
  }
  if(submission.status!=="pending")fail("EINVOICE_SUBMISSION_NOT_CONFIRMABLE",409);
  const event=await sequelize.query<any>(`INSERT INTO platform.provider_webhook_events(provider_code,provider_event_id,payload_hash)
    VALUES(:provider,:event,:hash) ON CONFLICT(provider_code,provider_event_id) DO NOTHING RETURNING id`,
    {replacements:{provider:input.providerCode,event:input.eventId,hash:input.payloadHash},type:QueryTypes.SELECT,transaction});
  if(!event.length)fail("DUPLICATE_PROVIDER_EVENT",409);
  const updated=await sequelize.query<any>(`UPDATE platform.subscription_einvoice_submissions SET status='submitted',
    irn=:irn,acknowledgement_number=:ack,acknowledgement_date=:ackDate,
    signed_invoice=CAST(:signedInvoice AS jsonb),signed_qr=:signedQr,submitted_at=now(),updated_at=now()
    WHERE id=:id RETURNING id,invoice_id,status,irn,acknowledgement_number,acknowledgement_date`,
    {replacements:{irn:input.irn,ack:input.acknowledgementNumber,ackDate:input.acknowledgementDate,
      signedInvoice:JSON.stringify(input.signedInvoice),signedQr:input.signedQr,id:submission.id},
      type:QueryTypes.SELECT,transaction});
  return { ...updated[0], replayed:false };
 });
}

export async function failPlatformEInvoiceSubmission(input:{providerCode:string;eventId:string;invoiceId:string;errorCode:string;payloadHash:string}) {
 return sequelize.transaction(async transaction=>{
  const rows=await sequelize.query<any>(`SELECT id,status,provider_code FROM platform.subscription_einvoice_submissions
    WHERE invoice_id=:invoiceId FOR UPDATE`,{replacements:{invoiceId:input.invoiceId},type:QueryTypes.SELECT,transaction});
  const submission=rows[0];if(!submission||submission.provider_code!==input.providerCode)fail("EINVOICE_SUBMISSION_NOT_FOUND",404);
  if(submission.status==="failed")return {status:"failed",replayed:true};
  if(submission.status!=="pending")fail("EINVOICE_SUBMISSION_NOT_FAILABLE",409);
  const event=await sequelize.query<any>(`INSERT INTO platform.provider_webhook_events(provider_code,provider_event_id,payload_hash)
    VALUES(:provider,:event,:hash) ON CONFLICT(provider_code,provider_event_id) DO NOTHING RETURNING id`,
    {replacements:{provider:input.providerCode,event:input.eventId,hash:input.payloadHash},type:QueryTypes.SELECT,transaction});
  if(!event.length)fail("DUPLICATE_PROVIDER_EVENT",409);
  await sequelize.query(`UPDATE platform.subscription_einvoice_submissions SET status='failed',error_code=:errorCode,updated_at=now()
    WHERE id=:id`,{replacements:{errorCode:input.errorCode.slice(0,120),id:submission.id},transaction});
  return {status:"failed",replayed:false};
 });
}


export async function platformGstr3bSummary(from:Date,to:Date){
 if(!(from<to)||to.getTime()-from.getTime()>366*86400000)fail("INVALID_GSTR3B_PERIOD",400);
 const [outward,credits]=await Promise.all([
  sequelize.query<any>(`SELECT COALESCE(sum(taxable_minor),0)::text taxable_minor,COALESCE(sum(cgst_minor),0)::text cgst_minor,
   COALESCE(sum(sgst_minor),0)::text sgst_minor,COALESCE(sum(igst_minor),0)::text igst_minor,COALESCE(sum(tax_minor),0)::text tax_minor,
   count(*)::int invoice_count FROM platform.subscription_invoice_tax_snapshots s
   JOIN platform.subscription_invoices i ON i.id=s.invoice_id WHERE i.created_at>=:from AND i.created_at<:to`,
   {replacements:{from,to},type:QueryTypes.SELECT}),
  sequelize.query<any>(`SELECT COALESCE(sum(t.taxable_minor),0)::text taxable_minor,COALESCE(sum(t.cgst_minor),0)::text cgst_minor,
   COALESCE(sum(t.sgst_minor),0)::text sgst_minor,COALESCE(sum(t.igst_minor),0)::text igst_minor,COALESCE(sum(t.tax_minor),0)::text tax_minor,
   count(*)::int credit_note_count FROM platform.credit_note_tax_snapshots t
   JOIN platform.subscription_credit_notes c ON c.id=t.credit_note_id WHERE c.created_at>=:from AND c.created_at<:to`,
   {replacements:{from,to},type:QueryTypes.SELECT})
 ]);
 const o=outward[0]??{},c=credits[0]??{};
 const diff=(a:string,b:string)=>(BigInt(a??"0")-BigInt(b??"0")).toString();
 return {period:{from,to},table3_1:{taxableOutwardSuppliesMinor:o.taxable_minor??"0",outputCgstMinor:o.cgst_minor??"0",
  outputSgstMinor:o.sgst_minor??"0",outputIgstMinor:o.igst_minor??"0",outputTaxMinor:o.tax_minor??"0"},
  creditNotes:{count:c.credit_note_count??0,taxableMinor:c.taxable_minor??"0",cgstMinor:c.cgst_minor??"0",
   sgstMinor:c.sgst_minor??"0",igstMinor:c.igst_minor??"0",taxMinor:c.tax_minor??"0"},
  netOutputLiability:{taxableMinor:diff(o.taxable_minor,c.taxable_minor),cgstMinor:diff(o.cgst_minor,c.cgst_minor),
   sgstMinor:diff(o.sgst_minor,c.sgst_minor),igstMinor:diff(o.igst_minor,c.igst_minor),taxMinor:diff(o.tax_minor,c.tax_minor)},
  sourceCounts:{invoiceCount:o.invoice_count??0,creditNoteCount:c.credit_note_count??0},
  inputTaxCredit:{status:"NOT_TRACKED_IN_PLATFORM_FINANCE",amountMinor:null},
  readiness:{status:"PREPARATION_ONLY",missing:["input tax credit and purchase-side GST source records","reverse-charge, exempt/zero-rated and non-GST classifications","GSTN filing acknowledgement and reconciliation"]}};
}

export async function postMarketplaceSellerReserveJournalInTransaction(transaction:Transaction,input:{
 sourceType:"marketplace_seller_payout_accrual"|"marketplace_seller_reserve_hold"|"marketplace_seller_reserve_release";
 sourceId:string;tenantId:string;currencyCode:string;memo:string;actorUserId:string|null;
 lines:Array<{accountCode:string;debitMinor:string;creditMinor:string}>;
}){
 if(!/^[A-Z]{3}$/.test(input.currencyCode)||input.memo.trim().length<3)fail("INVALID_MARKETPLACE_RESERVE_JOURNAL_INPUT",400);
 const lines=input.lines.map(line=>({account:line.accountCode,debit:amount(line.debitMinor),credit:amount(line.creditMinor)}));
 return insertJournal(transaction,{sourceType:input.sourceType,sourceId:input.sourceId,tenantId:input.tenantId,currencyCode:input.currencyCode,memo:input.memo.trim(),actorUserId:input.actorUserId,lines});
}
