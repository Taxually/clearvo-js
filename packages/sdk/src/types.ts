export interface ClearvoClientOptions {
  apiKey: string;
  baseUrl?: string;
  /**
   * POST /v1/send answers HTTP 200 for every stored document, with the status in the body. When true (the default for
   * this SDK major) `submitInvoice` throws a {@link ClearvoError} when the stored status is REJECTED, or WAITING_FOR_YOU
   * because information is missing (reason NEEDS_INFO or UNROUTABLE), as it did when those came back as 422. Set false to
   * receive the body and branch on `status` yourself.
   * The default flips to false in the next major. 4xx and 5xx responses always throw.
   */
  throwOnRejected?: boolean;
}

/** Per-call options for `submitInvoice`. */
export interface SubmitInvoiceOptions {
  /** Overrides the client's `throwOnRejected` for this call. */
  throwOnRejected?: boolean;
}

export interface Entity {
  id: string;
  name: string;
  country: string;
  vatNumber: string | null;
  /** The entity's tax number as stored, beside `vatNumber`; null when none is set. Match it with `listEntities({ taxNumber })`. */
  taxNumber?: string | null;
  isDefault: boolean;
  createdAt: string;
  /** Mexico only. Defaults to 'sat_pull' for every entity — meaningless (but always present) for a non-MX entity. */
  mxIngestionMode?: 'sat_pull' | 'client_push';
  /** Mexico only. ISO date (YYYY-MM-DD), or null if unset. */
  mxIngestionStartDate?: string | null;
  /** Facts about the entity itself (not any one country registration) — e.g. legalForm. See UpdateEntityInput.entityFacts. */
  entityFacts?: Record<string, string>;
  /** Germany only. This entity's default DE invoice format (level 3 of the format resolver), or null when unset (platform default ZUGFERD). */
  defaultDeInvoiceFormat?: DeInvoiceFormat | null;
}

/** Query for `listEntities`. */
export interface ListEntitiesParams {
  /** Only entities whose tax number matches this value. Any spelling (spaces, dashes and the country prefix are ignored), at least 4 characters; otherwise the API answers 422 `INVALID_TAX_NUMBER_FILTER`. */
  taxNumber?: string;
}

/**
 * The 409 body of `createEntity` when an open entity in the same organisation already has this country and tax number.
 * Reach it on `ClearvoError.body` when `ClearvoError.code === 'DUPLICATE_ENTITY'`.
 */
export interface DuplicateEntityErrorBody extends ClearvoErrorBody {
  error: 'DUPLICATE_ENTITY';
  /** The id of the existing entity. */
  entityId: string;
}

export interface CreateEntityInput {
  legalName: string;
  country: string;
  vatNumber?: string;
}

export interface CreateEntityResponse {
  entityId: string;
  accountId: string;
  name: string;
  country: string;
  vatNumber: string | null;
  apiKey: string;
}

export interface UpdateEntityInput {
  name?: string;
  vatNumber?: string;
  /**
   * Germany only. Entity-level default for `countrySpecific.de.invoiceFormat`
   * (used when neither the request nor the stored customer picks a format).
   * `'PEPPOL'` sends the invoice over the Peppol network. null clears the
   * override (back to the platform default, ZUGFERD). Anything else is
   * rejected with 400 INVALID_DE_INVOICE_FORMAT. A self-billed invoice cannot
   * resolve to PEPPOL: with this default set, it returns 422
   * `DE_SELF_BILLED_FORMAT_CHOICE_REQUIRED` unless the request names
   * ZUGFERD or XRECHNUNG.
   */
  defaultDeInvoiceFormat?: DeInvoiceFormat | null;
  /** Default for SubmitInvoiceInput.notifyCustomer — applies whenever a send omits its own override. */
  notifyCustomerByDefault?: boolean;
  /**
   * Mexico only. 'sat_pull' (default) requires an e.firma/CSD on file first (POST /mx/credentials —
   * not yet wrapped by this SDK) or the update is rejected with MX_CREDENTIALS_REQUIRED.
   * 'client_push' needs no credential — the entity's own AP/ERP system pushes CFDI XML directly.
   */
  mxIngestionMode?: 'sat_pull' | 'client_push';
  /** Mexico only. ISO date (YYYY-MM-DD) or null — earliest CFDI issue date the SAT-pull poller's rolling lookback window considers. */
  mxIngestionStartDate?: string | null;
  /**
   * Facts about the entity itself (not any one country registration) — e.g.
   * `{ legalForm: 'GMBH' }`. A MERGE, per key, same 3-state contract as
   * UpdateRegistrationInput.extraFields: a string sets that key, an explicit
   * null deletes it, an omitted key is left unchanged. legalForm gates
   * whether Germany's Handelsregister disclosures (set via
   * UpdateRegistrationInput.extraFields) are applicable — set it here, not
   * on a registration, even for a German entity.
   */
  entityFacts?: Record<string, string | null>;
}

/** Values of Germany's `countrySpecific.de.invoiceFormat` (and the customer/entity default). */
export type DeInvoiceFormat = 'ZUGFERD' | 'XRECHNUNG' | 'PEPPOL';

/**
 * The body of POST /v1/send (HTTP 200) for a German invoice resolved to PEPPOL whose
 * buyer cannot be reached over Peppol. There is no silent fallback: the invoice
 * is stored WAITING_FOR_YOU with reason NEEDS_INFO (absent on a dryRun) and `error.alternatives[]` lists
 * the formats to re-send as.
 */
export interface PeppolCustomerUnreachableResponse {
  ok: false;
  id?: string;
  status?: 'WAITING_FOR_YOU';
  reason?: 'NEEDS_INFO';
  error: {
    code: 'PEPPOL_CUSTOMER_UNREACHABLE';
    message: string;
    /** NO_CUSTOMER_PEPPOL_ID: no explicit Peppol address (never derived from a VAT number). NOT_REGISTERED_ON_PEPPOL: the network does not know the address. */
    reason: 'NO_CUSTOMER_PEPPOL_ID' | 'NOT_REGISTERED_ON_PEPPOL';
    isMerchantResolvable?: boolean;
    fixUrl?: string;
    retryable?: boolean;
    alternatives: Array<{
      invoiceFormat: 'ZUGFERD' | 'XRECHNUNG';
      label?: string;
      description?: string;
      /** Request fragment to re-send with; `correctsInvoiceId` reuses the invoice number. */
      resend?: Record<string, unknown>;
    }>;
    evidence: Record<string, unknown>;
  };
}

/** Where the rate on an invoice came from: `supplied` is the rate (or reporting totals) you sent; `clearvo` is a published rate Clearvo applied. */
export type RateOrigin = 'supplied' | 'clearvo';

/**
 * How an invoice converts into the currency its tax is reported in. Read-only: derived from what Clearvo stored for the invoice and
 * ignored if sent. Present on a send response (and its dryRun), GET /v1/invoices and /v1/invoices/{id}, bulk-upload rows and webhooks,
 * and absent when no conversion applies. A rate you supplied always wins over one Clearvo would look up.
 */
export interface PublicConversion {
  /** ISO 4217 currency the tax is reported in. */
  taxReportingCurrency: string;
  /** `taxReportingCurrency` units per one unit of the invoice currency. */
  exchangeRate?: number;
  rateOrigin?: RateOrigin;
  /** The publisher of a rate Clearvo applied (for example a central bank). Absent when you supplied the rate. */
  rateSource?: { code: string; name: string };
  /** The date the applied rate was published for (YYYY-MM-DD). Only for a rate Clearvo applied. */
  rateDate?: string;
  /** The date the country's rule asked for, before any fall-back to the latest earlier published rate. Only for a rate Clearvo applied. */
  requestedDate?: string;
  /** The invoice totals in `taxReportingCurrency`. */
  convertedAmounts?: { taxExclusiveAmount?: number; taxTotal?: number; total?: number };
}

/** A row of GET /v1/invoices, or GET /v1/invoices/{id}, as far as the conversion is concerned. Cast a row to this to read it. */
export interface InvoiceConversionFields {
  conversion?: PublicConversion;
}

/** Whether Clearvo applies a published exchange rate when an invoice needs a currency conversion and carries no rate. */
export type CurrencyConversionMode = 'automatic' | 'off' | 'supplied-rate-required';

/**
 * Account tax settings, as far as this client models them. `currencyConversion` is 'automatic' by default: Clearvo applies a
 * published rate for the invoice date when you supply none. 'off' never does; 'supplied-rate-required' stops an invoice that carries no
 * rate. Other settings are returned as well; read them from the index signature.
 */
export interface TaxSettings {
  currencyConversion: CurrencyConversionMode;
  [setting: string]: unknown;
}

export interface GetTaxSettingsResponse {
  ok: boolean;
  settings: TaxSettings;
  [k: string]: unknown;
}

export interface UpdateTaxSettingsInput {
  /** `null` restores the default (automatic). Administrators only. */
  currencyConversion?: CurrencyConversionMode | null;
  /** Any other writable setting (see the API reference). */
  [setting: string]: unknown;
}

/**
 * The body of POST /v1/send, which answers HTTP 200 for every document it stores. Branch on `status`, never on the HTTP
 * status or on `ok` alone: `ok` is false for a rejection or a document that needs action and true for a completed,
 * in-flight or waiting one. `reason` says exactly why; `stage` says where a PENDING or COMPLETED one is.
 */
export interface SendResult extends InvoiceStatusFields {
  referenceId: string;
  /** How the invoice converts into its tax reporting currency (read-only); absent when no conversion applies. See {@link PublicConversion}. */
  conversion?: PublicConversion;
  /**
   * Derived from the status: false for REJECTED and for WAITING_FOR_YOU with reason NEEDS_INFO, UNROUTABLE or SETUP_NEEDED, and for
   * WAITING_FOR_PLATFORM with reason HELD_PLATFORM_FAULT (or a dry run that would be one), true for everything else. A replay of the same
   * document carries the same `ok`, `error`, `errors[]`, `fixUrl` and `nextStep`. Branch on `status`, not `ok`.
   */
  ok?: boolean;
  /**
   * On a rejection: `{ code, message, fixUrl, isMerchantResolvable, retryable }`, plus per-code extras (`field`, `details[]`,
   * `alternatives[]`). Absent on an accepted document.
   */
  error?: { code: string; message: string; fixUrl?: string | null; isMerchantResolvable?: boolean; retryable?: boolean; field?: string; [k: string]: unknown };
  /** On a rejection: one entry per failed check (JSON-pointer `path`, stable `errorCode`). */
  errors?: SendRejectionEntry[];
  /**
   * Who the document is waiting for, derived from `status`. A 200 response means the document is stored, not that it
   * succeeded: read `status`, `stage`, `reason` and `terminal`.
   * @deprecated Use `status`: WAITING_FOR_YOU, WAITING_FOR_PLATFORM and the terminal statuses carry the same answer.
   */
  statusClass?: StatusClass;
  /** What has to happen next, who does it and where. Null when nothing is outstanding. Act on it for a hold. */
  nextStep?: NextStep | null;
  /**
   * On a credit note held for or linked to its original invoice: that invoice's id. A credit note whose original is not yet submittable is stored
   * and held (status WAITING_FOR_PLATFORM, reason HELD_AWAITING_ORIGINAL, errorCode CREDIT_NOTE_AWAITING_ORIGINAL) and sent
   * automatically once the original is accepted, delivered or accumulated, or refused if the original ends rejected. Nothing to do on the credit note.
   * Debit notes do not wait.
   */
  originalInvoiceId?: string;
  /** The stored document's id (also on error bodies of exits that store the document). Use it with getInvoiceStatus, GET /v1/invoices/{id} and as `correctsInvoiceId`. A replay of an in-flight document (status RECEIVED) returns the same `id`. */
  id?: string;
  /**
   * Machine-readable warnings. A `RECEIVED` result with a `PROCESSING_DELAYED` warning means a temporary problem interrupted
   * processing after the document was stored: do not resend, poll getInvoiceStatus or subscribe to `invoice.status_changed`; Clearvo
   * re-runs it. Also includes `IDEMPOTENCY_KEY_REUSED_ACROSS_DOCUMENTS` (your x-idempotency-key was already used for a
   * different document: the send is processed as its own document, no longer a 409) and `NO_IDENTITY_NO_DEDUP` (the document lacks
   * the fields that identify it, so a re-send cannot be recognised as a duplicate).
   */
  warnings?: Array<{ code: string; message?: string; [k: string]: unknown }>;
  message?: string;
  /**
   * The country the document was routed to. Null while held as SETUP_NEEDED for an unmapped tax code (also on an idempotent replay): a held document has no
   * tax treatment, so no mandate and no country until its tax code is mapped.
   */
  country?: string | null;
  /** Present when reason is SETUP_NEEDED or NEEDS_INFO: the specific cause, for example TAX_CODE_UNMAPPED, OBLIGATION_DISABLED or a credential cause. */
  errorCode?: string;
  /** Present only when reason is SETUP_NEEDED with errorCode TAX_CODE_UNMAPPED — the machine-readable diagnostic for which code wasn't configured and where to fix it. */
  unmappedTaxCode?: UnmappedTaxCodeReason;
  /** Echoed back only when the request set dryRun: true — no record was persisted. */
  dryRun?: boolean;
  /** A dryRun only: the auto-corrections the real send would apply. */
  corrections?: Array<{ ruleCode: string; ruleVersion: number; tier: string; fieldPath: string; before: string; after: string; description: string }>;
  /** A dryRun only: the ruleset the invoice was checked against. */
  rulesetVersion?: number;
  /**
   * Germany: the generated document format. `UBL_PEPPOL_BIS` when the resolved
   * `de.invoiceFormat` is `PEPPOL` — the invoice goes over the Peppol network,
   * so `status` is PENDING (never ACCEPTED at generation) and moves to
   * DELIVERED once the receiving access point confirms.
   */
  documentFormat?: 'UBL_XRECHNUNG' | 'CII_ZUGFERD' | 'UBL_PEPPOL_BIS';
  /**
   * Present for a Peppol send (and its dryRun): how the invoice reaches the
   * buyer. `receiver` is the buyer's Peppol address as `scheme:value`
   * (e.g. `9930:DE123456789`); a German buyer's address is never derived from
   * a VAT number. `evidence` is dryRun only (what the reachability check saw).
   */
  delivery?: {
    channel: 'NETWORK';
    receiver: string | null;
    evidence?: Record<string, unknown>;
  };
  /**
   * Per-line tax-code resolution audit trail — one entry per submitted
   * `lines[]`, in original order. Present on every real submission (and on
   * a dryRun: true preview) except a credit note.
   */
  lines?: Array<{ lineNumber: number; taxResolution: LineTaxResolution }>;
  /**
   * Outcome of the customer invoice notification feature — only present for
   * countries where no authority network delivers the invoice to the customer
   * (Spain, Portugal, France, Germany always; Italy B2C).
   */
  customerNotification?: {
    status: 'SENT' | 'SKIPPED' | 'FAILED';
    reason?: 'NOT_APPLICABLE' | 'NOT_OPTED_IN' | 'MISSING_CUSTOMER_EMAIL' | 'NOTIFICATIONS_NOT_CONFIGURED';
    error?: string;
  };
}

/** @deprecated Renamed {@link SendResult}; the shape is identical. */
export type InvoiceSubmitResponse = SendResult;

/** True when the stored send is REJECTED, or WAITING_FOR_YOU because a fact is missing or the recipient was not found (reason NEEDS_INFO or UNROUTABLE): the cases `throwOnRejected` turns into a thrown error. */
export function isRejected(result: Pick<SendResult, 'status' | 'reason'>): boolean {
  return needsFix(result.status, result.reason);
}

/**
 * The 200 body of `POST /v1/invoices/{id}/retry` when the authority rejects the retried document (IT SDI, RO ANAF).
 * A command refused with nothing changed (not retryable, no XML, credentials missing, unsupported country) is still a 422,
 * authority unavailable a 502 and too soon a 429.
 */
export interface RetryInvoiceRejectedResponse {
  ok: false;
  status: 'REJECTED';
  reason: 'REJECTED';
  rejectionSource?: 'AUTHORITY';
  terminal: true;
  id?: string;
  error?: SendResult['error'];
  errors?: SendRejectionEntry[];
}

// ── Submit invoice (POST /v1/send) input ────────────────────────────────────
//
// Hard cut: there is no `taxCode` field anywhere on this input — on a line,
// on `shipping`, or on an allowance/charge. The EN16931/BIS category is
// ALWAYS a resolved OUTPUT (see LineTaxResolution below), never a
// caller-supplied value. Supply `clientTaxCode` (RECOMMENDED — your own ERP
// code, mapped in advance via createClientTaxCode) or an AUTHORITATIVE
// `taxTreatment` instead — mutually exclusive, at most one per line/shipping/charge.

/**
 * An explicit, AUTHORITATIVE tax treatment for a line, `shipping`, or an
 * allowance/charge — used when `clientTaxCode` is omitted. The stated
 * treatment is mapped as-is, never overridden by country inference. A
 * positive rate with no treatment maps to a domestic taxable supply at that
 * rate (the client's rate is authoritative, never rejected as unrecognised);
 * a bare 0% with no treatment is rejected with 400 ZERO_RATE_NEEDS_TAX_TREATMENT
 * (state exempt/zero_rated/reverse_charge, or a clientTaxCode) — never guessed.
 *
 * Re-exported from ./generated/openapi-tax-code-contract.js, which is
 * regenerated straight from clearvo-marketing's openapi.json
 * (components.schemas.TaxTreatment) — never hand-edit that file or
 * hardcode this union here; run `node scripts/generate-from-openapi.mjs`
 * at the repo root instead.
 */
export type { TaxTreatment } from './generated/openapi-tax-code-contract.js';
import type { TaxTreatment } from './generated/openapi-tax-code-contract.js';
import type { SimulationCountryCode } from './simulation-countries.js';
import type { SimulationScenarioId } from './simulation-scenarios.js';

/**
 * The invoice status model — same generated source as TaxTreatment above
 * (components.schemas.InvoiceStatus / InvoiceStage / InvoiceReason in openapi.json).
 */
export type { InvoiceStatus, InvoiceStage, InvoiceReason } from './generated/openapi-tax-code-contract.js';
export { INVOICE_STATUSES, INVOICE_STAGES, INVOICE_REASONS } from './generated/openapi-tax-code-contract.js';
import type { InvoiceStatus, InvoiceStage, InvoiceReason } from './generated/openapi-tax-code-contract.js';

/** A problem the authority or the platform reported on an invoice that was otherwise taken (for example Spain SII "accepted with errors"). */
export interface Issue {
  severity: 'warning' | 'error';
  code: string;
  message: string;
  source: 'authority' | 'platform';
  /** True when you can or must act on it (for example amend the SII report). */
  actionRequired: boolean;
}

/** The buyer's decision on an invoice. Separate from `status`: it never moves an invoice in or out of flight. */
export type CustomerResponseStatus = 'in_review' | 'approved' | 'partially_approved' | 'disputed' | 'refused';

export interface CustomerResponse {
  status: CustomerResponseStatus;
  /** The regime's own status code, for example PAYMENT_SENT. */
  native: string;
  label: string;
  /** ISO 8601. */
  at: string;
}

/**
 * The status block carried by every response that reports an invoice: POST /v1/send, GET /v1/status, GET /v1/invoices,
 * GET /v1/invoices/{id} and the `invoice.status_changed` webhook.
 */
export interface InvoiceStatusFields {
  /** One of ten statuses. See {@link InvoiceStatus}. */
  status: InvoiceStatus;
  /** Where a PENDING or COMPLETED invoice is in its journey; null for every other status. */
  stage: InvoiceStage | null;
  /** Why the invoice has this status. The finest-grained value; branch on `status` first. */
  reason: InvoiceReason;
  /** Ready-to-show label for the status. */
  statusLabel: string;
  /** True when no more action or event is expected on the processing leg. */
  terminal: boolean;
  /** Warnings and errors reported on an invoice that was otherwise taken. Empty when there are none. */
  issues: Issue[];
  /** The buyer's decision, null when the regime has none or the buyer has not answered. */
  customerResponse: CustomerResponse | null;
  /** Only on a REJECTED invoice: who said no. */
  rejectionSource?: 'PRE_SUBMISSION_CHECK' | 'AUTHORITY';
}

/** REJECTED, or WAITING_FOR_YOU for a missing fact or an unreachable recipient. */
function needsFix(status: InvoiceStatus | undefined, reason: InvoiceReason | undefined): boolean {
  return status === 'REJECTED' || (status === 'WAITING_FOR_YOU' && (reason === 'NEEDS_INFO' || reason === 'UNROUTABLE'));
}

/** The customer party of a sale: a PartyInput whose `name` is optional (Spain VeriFactu simplified invoices F2/R5 carry no customer identification). */
export type CustomerPartyInput = Omit<PartyInput, 'name'> & { name?: string };

export interface PartyInput {
  name: string;
  taxId?: string;
  /** ISO 3166-1 alpha-2 country of the tax registration that issued `taxId`. */
  establishmentCountry?: string;
  legalRegistrationId?: string;
  address: {
    street?: string;
    street2?: string;
    city: string;
    postalCode?: string;
    countyCode?: string;
    country: string;
  };
  contact?: { name?: string; phone?: string; email?: string };
  /** Peppol electronic address (BT-34 supplier, BT-49 customer): `value` and `schemeId` (EAS code) together. */
  electronicAddress?: { value?: string; schemeId?: string };
  /** Customer only — resolve a previously-saved customer record instead of repeating its fields. */
  customerRef?: string;
  /**
   * Supplier only — resolve a previously-saved supplier record instead of
   * repeating its fields. Primarily used on a self-billed invoice
   * (countrySpecific.peppol.selfBilling: true — see SendInvoiceRequest's
   * own doc comment), where `supplier` identifies the real third-party
   * seller rather than the entity itself.
   */
  supplierRef?: string;
}

export interface LineItemInput {
  description: string;
  quantity: number;
  unitPrice: number;
  /**
   * Tax rate as a percentage, 0–100 (e.g. 22 for 22%) — VAT, GST or sales
   * tax alike. ALWAYS required, even when clientTaxCode is supplied: a
   * missing or out-of-range value is a 400 naming this field. A positive
   * rate with no clientTaxCode/taxTreatment is reported as a domestic
   * taxable supply at that rate; a 0% rate with neither is rejected with
   * 400 ZERO_RATE_NEEDS_TAX_TREATMENT. The retired `vatRate` name is
   * rejected with 422 UNKNOWN_FIELD_VAT_RENAMED — there is no silent alias.
   */
  taxRate: number;
  /**
   * Optional tax amount for this line; computed as taxRate × line total
   * when omitted. The retired `vatAmount` name is rejected by the API with
   * 422 UNKNOWN_FIELD_VAT_RENAMED.
   */
  taxAmount?: number;
  /**
   * RECOMMENDED. Your own ERP tax code (e.g. a SAP two-digit code),
   * configured in advance via createClientTaxCode. Mutually exclusive with
   * `taxTreatment`. An unrecognised code for this entity is never
   * rejected outright — the invoice is held (reason SETUP_NEEDED, errorCode TAX_CODE_UNMAPPED)
   * with a machine-readable reason instead.
   */
  clientTaxCode?: string;
  /** Mutually exclusive with `clientTaxCode`. See TaxTreatment. */
  taxTreatment?: TaxTreatment;
  /** Per-line override of the invoice-level customerType, consulted only when this line has no clientTaxCode. */
  customerType?: 'B2B' | 'B2C';
  /** Consulted only when this line has no clientTaxCode. Defaults to 'goods'. */
  supplyType?: 'goods' | 'digital_service' | 'general_service';
  /**
   * Optional 1-based position of this line on the invoice. Defaults to the
   * line's index in `lines[]` when omitted.
   */
  lineNumber?: number;
  /**
   * Line discount as a percentage (0–100). Mutually exclusive with
   * `discountAmount` — set at most one. Replaces the retired `discount`
   * (rejected by the API with 422 UNKNOWN_FIELD_LINE_RENAMED).
   */
  discountPercent?: number;
  /**
   * Line discount as an absolute amount in the invoice currency, always
   * positive. Mutually exclusive with `discountPercent` — set at most one.
   */
  discountAmount?: number;
  /** UN/ECE Recommendation 20 unit-of-measure code (e.g. "EA", "HUR", "KGM"). Replaces the retired `unit` (422 UNKNOWN_FIELD_LINE_RENAMED). */
  unitOfMeasure?: string;
  /** Your own item identifier / SKU for this line (EN16931 BT-155). Replaces the retired `itemCode` (422 UNKNOWN_FIELD_LINE_RENAMED). */
  sellerItemId?: string;
}

export interface ShippingInput {
  amount: number;
  carrier?: string;
  trackingNumber?: string;
  /** Same resolution as LineItemInput.clientTaxCode — RECOMMENDED. */
  clientTaxCode?: string;
  /**
   * Same resolution as LineItemInput.taxTreatment. Unlike a line item,
   * shipping with neither this nor clientTaxCode set defaults to
   * zero-rated rather than an error — shipping never drives Compliance
   * Mandate resolution.
   */
  taxTreatment?: TaxTreatment;
}

export interface AllowanceChargeInput {
  /** Absolute amount, always positive — sign is implied by whether this is under `allowances` or `charges`. */
  amount: number;
  reason: string;
  /** Same resolution as LineItemInput.clientTaxCode — RECOMMENDED. */
  clientTaxCode?: string;
  /** Same resolution as LineItemInput.taxTreatment. Same zero-rated-by-default carve-out as ShippingInput.taxTreatment. */
  taxTreatment?: TaxTreatment;
}

/**
 * One way of paying an invoice (BG-16), an entry of `PaymentInput.means`. `method: 'direct_debit'`
 * renders SEPA payment means (UBL/CII PaymentMeansCode 59, BG-19) and
 * requires `mandateReference` (BT-89) — Germany's KoSIT XRechnung-CII
 * overlay additionally requires `creditorId` and `debitedIban` (BT-90/91,
 * BR-DE-30/31). Country-agnostic — not Germany-specific. Validation errors name
 * the paths `payment.means[i].mandateReference` / `payment.means[i].debitedIban`.
 */
export interface PaymentMeansInput {
  method?: 'bank_transfer' | 'direct_debit' | 'credit_card' | 'cash' | 'check' | 'other';
  /** Seller's IBAN for a `bank_transfer` invoice. */
  iban?: string;
  /** BIC/SWIFT code. Accepted for every country; a German XRechnung does not carry it. */
  bic?: string;
  /** BT-85. Payee account name (account holder), max 140 characters. When no `iban` is sent, the entity's stored bank account supplies iban, bic and its holder name; with a per-invoice `iban` the stored holder is never used. */
  accountName?: string;
  /** Payment reference / remittance information (BT-83). */
  reference?: string;
  /** BT-89. SEPA mandate reference identifier. Required whenever `method` is `'direct_debit'` — max 35 characters, or 422 `MANDATE_REFERENCE_TOO_LONG`. */
  mandateReference?: string;
  /** BT-90. SEPA bank-assigned creditor identifier (Gläubiger-ID) — the SELLER's own identifier, never the customer's. Germany additionally requires this whenever `method` is `'direct_debit'` (KoSIT BR-DE-30). */
  creditorId?: string;
  /** BT-91. The CUSTOMER's own IBAN the direct debit draws from — distinct from `iban` above (the seller's own account). Must be a real IBAN (checksum-validated) — malformed input fails 422 `INVALID_DEBITED_IBAN`. Germany additionally requires this whenever `method` is `'direct_debit'` (KoSIT BR-DE-31). */
  debitedIban?: string;
}

/** Payment terms of a `SubmitInvoiceInput`. */
export interface PaymentTermsInput {
  /** Free-text payment terms, e.g. "Net 30" (BT-20). */
  text?: string;
  /** Early-payment discount (Skonto) as structured data. */
  earlyPayment?: {
    days: number;
    percent: number;
    /** Defaults to the invoice's tax-exclusive amount. */
    baseAmount?: number;
  };
}

/**
 * Payment details for a `SubmitInvoiceInput`. The earlier flat shape is refused with 422 `UNKNOWN_FIELD_RENAMED`
 * naming the replacement: `payment.method|iban|bic|reference|mandateReference|creditorId|debitedIban` are now
 * `payment.means[].<same name>`, a string `payment.terms` is now `payment.terms.text`,
 * `payment.skonto.days|percentOff|baseAmount` are now `payment.terms.earlyPayment.days|percent|baseAmount`, and
 * `payment.dueDate` is removed (use the top-level `dueDate`).
 */
export interface PaymentInput {
  /** Payment instructions (BG-16), one entry per way of paying. */
  means?: PaymentMeansInput[];
  terms?: PaymentTermsInput;
  /** Installment schedule; the amounts should sum to the invoice total. */
  installments?: Array<{ dueDate: string; amount: number; description?: string }>;
}

/** Words for `countrySpecific.es.customerIdType` (Spain VeriFactu buyer identification; AEAT IDType 03 to 07). */
export type EsCustomerIdType = 'passport' | 'residence_document' | 'residence_certificate' | 'other' | 'not_registered';

/** Values of the `es_tax_territory` field on a Spanish tax registration. */
export type EsTaxTerritory = 'mainland' | 'canary_islands' | 'both';

/** Spain VeriFactu fields of `SubmitInvoiceInput.countrySpecific.es` (Canary Islands IGIC and simplified invoices). */
export interface EsCountrySpecific {
  /** Explicit F1/F2/R1-R5 override. With no buyer identification, an original invoice up to EUR 400 is issued as F2 automatically. */
  tipoFactura?: string;
  /** What kind of document `customer.taxId` is when it is not a Spanish NIF or EU VAT number. */
  customerIdType?: EsCustomerIdType;
  /** Declaration that a simplified invoice is lawfully issued without identifying the recipient (RD 1619/2012 art. 6.1.d). */
  noRecipientIdentification?: boolean;
  /** Billing agreement number, at most 15 characters. */
  numRegistroAcuerdoFacturacion?: string;
  [key: string]: unknown;
}

/**
 * Input of POST /v1/send. Wherever a field below says a value is rejected, "fails" or "422", that is a stored outcome:
 * the call answers HTTP 200 with `ok: false`, `status` REJECTED (or WAITING_FOR_YOU with `reason` NEEDS_INFO), the code in `error.code` and one
 * `errors[]` entry per failed check. `submitInvoice` throws it as a ClearvoError with status 422 while `throwOnRejected`
 * is true (the default for this SDK major). Only a malformed request (400), a caller-supplied `channel`/`source` (400),
 * auth/plan (401/403) and an edited resend (409) are real HTTP errors.
 */
export interface SubmitInvoiceInput {
  /** Supporting documents sent with the invoice (BG-24). Never embedded in the e-invoice; offered as downloads. Limits and refusals: see `CustomerAttachment`. */
  attachments?: CustomerAttachment[];
  documentType?: 'invoice' | 'credit_note' | 'debit_note';
  invoiceNumber: string;
  /**
   * Optional company code (a division of the entity; Enterprise plans only). Trimmed, max 50, matched without regard
   * to case against the entity's active codes (`listCompanyCodes()`). Omitted: the entity's default company code,
   * else none. An unknown or archived code is a 422 `company_code_unknown` before anything is calculated or stored; a code not valid on the transaction's own invoice/tax-point date (outside its `validFrom`/`validTo` window) is a 422 `company_code_not_valid_on_date` (an entity default outside its window is just not applied: `companyCodeSource` 'none' plus a warning);
   * a plan without company codes is a 403 `company_codes_not_included`.
   */
  companyCode?: string;
  issueDate: string;
  dueDate?: string;
  currency: string;
  country: string;
  /**
   * ISO 4217 currency code this invoice must be VAT-reported in, when it
   * differs from `currency` (EN16931 BT-6 — e.g. a EUR invoice for a
   * transaction whose jurisdiction reports in RON). Omit to let it resolve
   * automatically from the transaction's own tax jurisdiction; only set it to
   * override that. When the resolved reporting currency differs from
   * `currency`, you may also supply `exchangeRate` or `taxReporting`
   * below; a rate you supply always wins. When you supply none, the server
   * (never this SDK, which derives nothing locally) applies a published rate
   * for the invoice date under the account's `currencyConversion` setting
   * ('automatic' by default) and reports it in the read-only `conversion`
   * block of the response. With the setting 'off' or 'supplied-rate-required'
   * a missing rate sends the invoice with the warning `MISSING_EXCHANGE_RATE`,
   * except where the authority needs the conversion (Hungary, Malaysia,
   * Romania: `MISSING_EXCHANGE_RATE_REQUIRED`, stored NEEDS_INFO, stops it).
   */
  taxReportingCurrency?: string;
  /**
   * `currency` -> `taxReportingCurrency` rate, applied uniformly to every
   * total (subtotal, tax-exclusive amount, tax total, grand total). Mutually
   * exclusive with `taxReporting` — 422
   * `EXCHANGE_RATE_AND_TAX_REPORTING_BOTH_SUPPLIED` if both are sent. The one
   * exchange rate field for every country; a null value counts as not sent.
   */
  exchangeRate?: number;
  /**
   * Authoritative tax-exclusive amount, tax total and total in `taxReportingCurrency`, taken as-is
   * rather than back-derived from a single collapsed figure or exchange rate
   * — your own rounding of net+tax often isn't identical to rounding the
   * gross directly, and the tax amount specifically usually needs to
   * reconcile exactly with your own books. Mutually exclusive with
   * `exchangeRate`.
   */
  taxReporting?: {
    taxExclusiveAmount: number;
    taxTotal: number;
    /** Optional — computed as `taxExclusiveAmount + taxTotal` when omitted. */
    total?: number;
  };
  taxIncluded?: boolean;
  /**
   * Never send this on a sale: the supplier of a sale is the entity's own
   * master data (name, address, tax registrations), and a sale carrying
   * `supplier` is refused with 422 UNKNOWN_FIELD_SUPPLIER_ON_SALE. Send it
   * only on a purchase (`transactionDirection: 'purchase'`, the vendor) or a
   * self-billed invoice (countrySpecific.peppol.selfBilling: true, the real
   * third-party seller; omitting it with no resolvable `supplierRef` fails
   * with 422 MISSING_SELF_BILLING_SUPPLIER).
   */
  supplier?: PartyInput;
  /**
   * The counterparty. On an ordinary sale this is the customer. On a
   * self-billed invoice (countrySpecific.peppol.selfBilling: true),
   * `customer` is instead the entity's OWN identity (the buyer being
   * self-billed for) — auto-derived when omitted, tax-ID-compared against
   * the entity's own registration the same way `supplier` normally is, and
   * its electronicAddress (BT-49) backfilled from the entity's
   * own confirmed Peppol Participant ID when omitted.
   *
   * `name` may be omitted only on a Spain VeriFactu simplified invoice (F2 or
   * R5, no customer identification); everywhere else it is required.
   */
  customer: CustomerPartyInput;
  /** Optional customer classification for the whole invoice. Can be overridden per line via lines[].customerType. */
  customerType?: 'B2B' | 'B2C';
  lines: LineItemInput[];
  allowances?: AllowanceChargeInput[];
  charges?: AllowanceChargeInput[];
  shipping?: ShippingInput;
  payment?: PaymentInput;
  /**
   * RECOMMENDED. Header-level counterpart to lines[].clientTaxCode —
   * applied to every line that supplies neither its own taxTreatment/
   * taxRate nor its own lines[].clientTaxCode; a line's own value always
   * wins.
   */
  clientTaxCode?: string;
  /**
   * Preview the resolved per-line tax decision without creating a record,
   * generating XML, or enqueueing anything to an authority. The response
   * echoes dryRun: true plus `lines[]` (including a would-be
   * SETUP_NEEDED hold for an unmapped tax code). It also runs every rule phase of a real
   * send for every country and format, with no side effects: `errors[]`,
   * `warnings[]`, `corrections[]` and `rulesetVersion`, each finding with a
   * `fix`. A document a real send would reject is `ok: false` (it used to
   * answer `ok: true`).
   */
  dryRun?: boolean;
  /** Amount already paid (BT-113). Without `statedPayableAmount`, the payable amount is the total less this. */
  prepaidAmount?: number;
  /**
   * The amount due for payment your own system computed. Authoritative: stored as the invoice's payable amount
   * (BT-115) exactly as stated; the difference from the lines total less `prepaidAmount` is stored as the rounding
   * amount (BT-114), with no cap. A difference of more than one minor unit of `currency` is the warning
   * `ROUNDING_RESIDUAL_OVER_TOLERANCE` (no longer a 422). A format that cannot carry the figure consistently
   * (EN 16931 BR-CO-16) holds the invoice with `PAYABLE_AMOUNT_BR_CO_16`.
   */
  statedPayableAmount?: number;
  /** For credit/debit notes: the original invoice's own number and issue date. `ksefNumber` is Poland only. */
  originalInvoiceRef?: { invoiceNumber: string; issueDate: string; ksefNumber?: string };
  /**
   * Id (from a prior submit response) of the invoice this submission re-attempts
   * (a plain resubmission). For a credit/debit note use `originalInvoiceRef`
   * instead. The route is the same in every country. A NEEDS_INFO invoice (stopped
   * before any authority, French e-reporting included) is fixed in place: send the
   * corrected invoice with the same invoiceNumber and this field; it keeps its id
   * and no new document is created. A REJECTED or UNROUTABLE invoice is replaced by
   * a new document, so send it with a different invoiceNumber where the country
   * requires one. An accepted, delivered or in-progress invoice cannot be corrected
   * this way: send a credit note.
   */
  correctsInvoiceId?: string;
  customerReference?: string;
  /** BT-12 contract reference (at most 200 characters; Italy: 20). Not written for the Peppol PINT profiles (AU, NZ, SG, JP). */
  contractReference?: string;
  /** BT-11 project reference. Written into UBL invoices and CII documents, not a UBL credit note or a PINT profile. */
  projectReference?: string;
  /** BT-16 despatch advice reference. Not written for the Peppol PINT profiles. */
  despatchReference?: string;
  /** BT-15 receiving advice reference. Not written for the Peppol PINT profiles. */
  receivingReference?: string;
  /** BT-19 the customer's accounting reference. Not written for the Peppol PINT profiles. */
  accountingReference?: string;
  /** BG-14 the period the invoice covers (BT-73/74), YYYY-MM-DD. Not written for the Peppol PINT profiles. */
  invoicePeriod?: { start?: string; end?: string };
  /**
   * Country-specific fields, keyed by lowercase ISO country code. Known keys:
   * - `es.duaNumber` — NumeroDUA (Documento Único Administrativo), required
   *   and only meaningful when a `transactionDirection: 'purchase'` line's
   *   tipoFactura resolves to F5 (import). Missing on an import produces
   *   NEEDS_INFO naming `countrySpecific.es.duaNumber`.
   * - `es.customerIdType` — Spain VeriFactu only. What kind of document
   *   `customer.taxId` is when it is not a Spanish NIF or an EU VAT number
   *   (`passport`, `residence_document`, `residence_certificate`, `other`,
   *   `not_registered`); send the buyer's country in `customer.establishmentCountry`.
   *   See {@link EsCountrySpecific}.
   * - `es.noRecipientIdentification` — Spain VeriFactu only. Your declaration
   *   that a simplified invoice is lawfully issued without identifying the
   *   recipient (RD 1619/2012 art. 6.1.d). Never inferred.
   * - `es.numRegistroAcuerdoFacturacion` — Spain VeriFactu only. Billing
   *   agreement number (max 15 characters) allowing a simplified invoice
   *   above EUR 3,000.
   * - Canary Islands: Clearvo registers Canary Islands (IGIC) invoices with
   *   the AEAT VeriFactu system under the same Spanish tax number. Set
   *   `es_tax_territory` on the Spanish registration (see
   *   {@link UpdateRegistrationInput}); Clearvo does not file IGIC returns.
   * - `hu.exchangeRate` — DEPRECATED alias of the top-level `exchangeRate`;
   *   send `exchangeRate` instead (it wins if both are sent). Hungary still
   *   needs the rate to HUF whenever `currency` is not HUF
   *   (`MISSING_EXCHANGE_RATE_REQUIRED`, NEEDS_INFO, if it is missing).
   * - `hu.invoiceAppearance` — one of PAPER/ELECTRONIC/EDI/UNKNOWN, overriding
   *   the default appearance (PAPER for a resolved PRIVATE_PERSON customer,
   *   ELECTRONIC otherwise).
   * - `de.invoiceFormat` — per-request override of ZUGFERD vs. XRECHNUNG vs.
   *   PEPPOL (see {@link DeInvoiceFormat}). `PEPPOL` sends the invoice over
   *   the Peppol network (Peppol BIS Billing 3.0; response `documentFormat`
   *   `UBL_PEPPOL_BIS`, status PENDING then DELIVERED). Needs the seller's
   *   confirmed Peppol ID and an explicit Peppol ID for the customer
   *   (`customer.electronicAddress` with `schemeId` + `value`, or a confirmed one
   *   on the stored customer) — a German buyer's address is never derived
   *   from a VAT number — plus a `buyerReference` or `orderReference`. An
   *   unreachable buyer fails 422 `PEPPOL_CUSTOMER_UNREACHABLE`
   *   ({@link PeppolCustomerUnreachableResponse}). Other errors: 422
   *   `MISSING_SELLER_PEPPOL_ID`, `CREDIT_NOTE_PEPPOL_UNSUPPORTED` (credit
   *   and debit notes cannot yet go over Peppol for Singapore, Japan or the
   *   UAE; Germany supports them in all three formats), `PEPPOL_SCHEMATRON_VALIDATION_FAILED`,
   *   `XRECHNUNG_SCHEMATRON_VALIDATION_FAILED`, `VALIDATION_UNAVAILABLE`.
   *   Self-billed German invoices cannot use PEPPOL: 400
   *   `DE_SELF_BILLED_PEPPOL_NOT_SUPPORTED` when requested explicitly, 422
   *   `DE_SELF_BILLED_FORMAT_CHOICE_REQUIRED` when a stored default is PEPPOL.
   * - `de.leitwegId` — BT-10 German public-sector routing ID (XRechnung
   *   only); falls back to the top-level `buyerReference`, then to the
   *   customer's stored `LEITWEG_ID` reference, when omitted. The Leitweg-ID is
   *   only used as the customer electronic address if it passes check-digit
   *   validation. A stored, confirmed `PEPPOL_PARTICIPANT_ID` reference
   *   likewise supplies the customer's Peppol address when the request has no
   *   explicit `electronicAddress` (`value` + `schemeId`). German XRechnung and Peppol
   *   invoices need a customer and a seller electronic address; without one the
   *   call fails with ERROR rules `MISSING_CUSTOMER_ELECTRONIC_ADDRESS` /
   *   `MISSING_SUPPLIER_ELECTRONIC_ADDRESS` before any XML is generated. The
   *   SDK has no typed customer methods; customer `references` are managed
   *   through the REST API and MCP tools.
   * - `de.legalForm` — per-invoice override of the entity's own legal form
   *   (DE legal-form select vocabulary, e.g. GMBH, UG, AG, SE, KGAA, EG,
   *   GMBH_CO_KG, AG_CO_KG, OHG, KG, EK, GBR, FREIBERUFLER, SOLE_TRADER,
   *   FOREIGN_BRANCH, OTHER; case-sensitive) — gates whether the
   *   register-identity and managing-directors disclosure fields below
   *   apply at all (invoice-content-field-registry). Defaults from the
   *   entity's own stored `entityFacts.legalForm` (see
   *   `UpdateEntityInput.entityFacts`) when omitted; rarely needed
   *   per-invoice.
   * - `de.handelsregisternummer` — BT-30, HGB § 37a commercial-register
   *   number (e.g. "HRB 12345"). Required once `legalForm` is a
   *   Handelsregister-registered form; missing this/`registergericht`/
   *   `registeredSeat` never blocks the send — returns non-terminal
   *   `errorCode: MISSING_DE_COMPANY_REGISTER_DETAILS` (WARNING severity).
   * - `de.registergericht` / `de.registeredSeat` — HGB § 37a register court
   *   / Sitz. See `de.handelsregisternummer` for the shared gate.
   * - `de.geschaeftsfuehrer` — GmbHG § 35a / AktG § 80 managing-director or
   *   board-member names, one per line. Missing this when applicable
   *   returns `errorCode: MISSING_DE_MANAGING_DIRECTORS` (WARNING).
   * - `de.kleinunternehmer` — boolean, § 19 UStG small-business exemption
   *   flag. `true` with any line carrying a positive tax rate fails 422
   *   `DE_KLEINUNTERNEHMER_CHARGES_VAT` (a real VAT-invoice defect, unlike
   *   the company-law WARNINGs above).
   * - Each `de.*` field above falls back to the matching `de_*` extraFields
   *   value on the entity's own DE tax registration when omitted.
   * - `peppol.selfBilling` (boolean, default false) — marks this as a
   *   self-billing document (the customer issues on the seller's behalf),
   *   switching to a self-billing CustomizationID/ProfileID and UNTDID
   *   1001 type codes (389 invoice / 261 credit note). See `supplier` and
   *   `customer` above for how party semantics change. Silently ignored
   *   for SG and JP (self-billing document-type registration not yet
   *   supported for those two).
   * - `ro.supplierTaxRegistered` / `ro.customerTaxRegistered` (boolean,
   *   Romania only) — whether that party genuinely holds an active VAT
   *   registration (a CUI, "RO" prefix) rather than a bare fiscal identifier
   *   (CIF). Omit to default to whether the party's `taxId` carried the "RO"
   *   prefix; an unresolved party fails with 422
   *   `RO_SUPPLIER_TAX_REGISTRATION_STATUS_UNKNOWN` /
   *   `RO_CUSTOMER_TAX_REGISTRATION_STATUS_UNKNOWN`.
   */
  countrySpecific?: Record<string, unknown>;
  notifyCustomer?: boolean;
  rejectInsteadOfAutoCorrect?: boolean;
  metadata?: Record<string, string>;
  /**
   * ES SII block 3. Defaults to `'sale'` (this entity's own outbound/issued document —
   * LFE). `'purchase'` records a vendor's document on this entity's received side
   * (LFR) — Spain SII (received book) and France e-reporting (a purchase from a
   * vendor not established in France is declared by you as the receiving party, in
   * its own Received batch; send `supplier.taxId` and `supplier.address.country`, a
   * missing one parks NEEDS_INFO); every other live country's purchase-direction
   * submission currently resolves to no reporting mandate at all. `supplier` is
   * still required for a purchase and is the VENDOR/counterparty. On a purchase the
   * `customer` must be this entity (a different tax number or name holds the
   * document RECEIVED_NEEDS_REVIEW, PURCHASE_CUSTOMER_NOT_ENTITY).
   */
  transactionDirection?: 'sale' | 'purchase';
  /**
   * Where the goods leave from (optional). Used to decide the reporting country
   * when you send no `country` (a ship-from in one of your registered countries is
   * used) and the movement for sales of goods (local, intra-community or export).
   * Still required for a France e-reporting own-goods stock transfer (a client tax
   * code with movement `own_goods_movement`): for an outbound transfer (sale) the
   * French origin, for an inbound transfer (purchase) the origin member state, used
   * to find your own VAT registration in the other member state; an own-goods
   * transfer without it parks NEEDS_INFO naming shipFrom.country (correct it by
   * sending the corrected invoice with the same invoiceNumber and `correctsInvoiceId`).
   */
  shipFrom?: { country: string };
  /** Where the goods arrive (optional). Still required for an outbound France e-reporting own-goods stock transfer (shipFrom in France) to name the destination member state. */
  shipTo?: { country: string };
  /**
   * PURCHASE documents only, Spain SII, YYYY-MM-DD. The accounting-entry date
   * (FechaRegContable) — anchors both the compliance-mandate effective-date gate
   * and the received-book (LFR) submission deadline. Optional even for a purchase
   * (falls back to `issueDate` when omitted), but the vendor's own `issueDate` is
   * legally the wrong date for this gate — supply it whenever the entity books on
   * receipt.
   */
  accountingDate?: string;
  /**
   * PURCHASE documents only, Spain SII. CuotaDeducible — the deductible portion of
   * input VAT on this purchase, always taken as given, never derived from the
   * lines' own charged amounts. An explicit `0` is a valid, distinct declaration
   * (an exempt/non-deductible purchase) — NOT the same as omitting the field, which
   * produces `NEEDS_INFO` naming this field.
   */
  deductibleTaxAmount?: number;
  /**
   * Received book only, Spain SII. The VAT declaration period this deduction is
   * actually taken in, when it differs from `accountingDate`'s own month. Optional
   * — omitted, the liquidation period defaults to `accountingDate`'s own month.
   */
  deductionPeriod?: { ejercicio: string; periodo: string };
}

/** Which tier resolved a line: an entity-configured client_tax_codes row, a connector's own system_enum row, or the facts tier. The facts tier is MAP-ONLY: an AUTHORITATIVE taxTreatment is mapped as-is, a positive taxRate with no treatment becomes a domestic taxable supply at that rate, and a bare 0% with no treatment is rejected with 400 ZERO_RATE_NEEDS_TAX_TREATMENT — movement is never inferred from the customer/seller countries. */
export type ResolvedBy = 'client_tax_code' | 'source_system_code' | 'facts';

/**
 * The full Tax Decision behind one line's resolution — how the caller's
 * clientTaxCode/taxTreatment/taxRate input became an EN16931/BIS category.
 */
export interface LineTaxResolution {
  resolvedBy: ResolvedBy;
  input: {
    clientTaxCode?: string;
    sourceSystemCode?: { system: string; code: string };
    facts?: {
      customerCountry: string;
      customerTaxId?: string;
      customerType?: 'b2b' | 'b2c';
      supplyType?: 'goods' | 'digital_service' | 'general_service';
      taxTreatment?: string;
    };
  };
  mappingRowId: string | null;
  mappingVersion: number | null;
  category: string;
  exemptionReason: string | null;
  band: string | null;
  rate: number;
}

/**
 * The machine-readable diagnostic returned when a line/shipping/
 * allowance-charge's clientTaxCode or taxTreatment isn't configured for
 * this entity yet — holds the document as SETUP_NEEDED (errorCode TAX_CODE_UNMAPPED) rather than
 * rejecting the request.
 */
export interface UnmappedTaxCodeReason {
  source_system: string | null;
  code: string | null;
  country: string | null;
  direction: 'sale' | 'purchase' | null;
  /** Dashboard deep link, pre-filled, for configuring this code. */
  deepLink: string;
  /** The name the source system shows for the code (Xero: the tax rate's name, e.g. 'Poland VAT'). Absent when the connector cannot name it. */
  codeName?: string | null;
  /** The rate in percent (23 for 23%) the source system holds for the code. Absent when unknown. */
  codeRate?: number | null;
}

/** IN_FLIGHT: Clearvo is working on it. WAIT_MERCHANT: you can fix it (never expires). WAIT_PLATFORM: Clearvo resolves it. DONE_OK / DONE_REJECTED / DONE_NA: finished. */
export type StatusClass = 'IN_FLIGHT' | 'WAIT_MERCHANT' | 'WAIT_PLATFORM' | 'DONE_OK' | 'DONE_REJECTED' | 'DONE_NA';

export interface NextStep {
  actor: 'merchant' | 'platform' | 'authority' | 'system';
  message: string;
  /** Where you can fix it yourself, when you can. */
  fixUrl?: string;
}

/** GET /v1/status. */
export interface InvoiceStatusResponse extends InvoiceStatusFields {
  referenceId: string;
  /** @deprecated Use `status`. */
  statusClass?: StatusClass;
  nextStep?: NextStep | null;
  /** On a credit note held for or linked to its original invoice (reason HELD_AWAITING_ORIGINAL): the original's id. */
  originalInvoiceId?: string;
  ksefNumber?: string;
  updatedAt: string;
}

export interface ListInvoicesParams {
  limit?: number;
  afterId?: string;
  beforeId?: string;
  country?: string;
  /** One of the ten statuses ({@link InvoiceStatus}). */
  status?: InvoiceStatus;
  /** A finer-grained reason ({@link InvoiceReason}); the old stored names (UNROUTABLE, HELD_*, EXCLUDED, ...) and the new ones (SKIP_RULE, MERCHANT_DISCARDED, REGISTERED_WITH_ERRORS) are accepted. */
  reason?: InvoiceReason;
  /** Filter on the buyer's decision: in_review, approved, partially_approved, disputed or refused. A regime's own native code (for example PAYMENT_SENT) is also accepted. */
  businessStatus?: CustomerResponseStatus | (string & {});
  /** ISO 8601 timestamp — only invoices whose Clearvo-side created_at is strictly after this. A monotonic ingestion cursor, distinct from issueDate; most relevant for Mexico CFDIs given SAT's own multi-day publishing lag. */
  receivedAfter?: string;
}

/** `validation` block of a received document: what was checked and what was found. It never says a document is valid or approved. */
export interface InboundValidation {
  outcome: string | null;
  status: 'CHECKS_PASSED' | 'CHECKS_WARNINGS' | 'CHECKS_FAILED' | 'CHECKS_NOT_RUN' | null;
  /** For example "Checked against Peppol BIS Billing 3.0 (PEPPOL-EN16931-UBL 3.0.21): 0 errors, 2 warnings". */
  summary: string | null;
  ruleset: 'EN16931' | 'PEPPOL' | 'PEPPOL-SB' | 'XRECHNUNG' | null;
  artefact: { name: string; version: string } | null;
  checkedAt: string | null;
  counts: { errors: number; warnings: number } | null;
  /** Populated on the single-record read; empty on the list. */
  findings: Array<{
    rule: string;
    severity: 'error' | 'warning';
    message: string;
    bmfClass?: string;
    location?: string;
  }>;
  truncated?: boolean;
}

/** Classification of a received e-invoice (BMF three-tier taxonomy plus the Peppol checks). */
export type ValidationOutcome =
  | 'E_INVOICE'
  | 'E_INVOICE_WITH_FLAGS'
  | 'FORMAT_ERROR'
  | 'PROFILE_NOT_SUFFICIENT'
  | 'NOT_AN_EINVOICE'
  | 'BUSINESS_RULE_ERROR'
  | 'NOT_VALIDATED';

/**
 * Fields present on a RECEIVED document (direction `inbound`, e.g. inbound Peppol) in the
 * GET /v1/invoices list and GET /v1/invoices/{id}. `ListInvoicesResponse.invoices`
 * stays `unknown[]`; cast a received row to this shape.
 */
export interface ReceivedInvoiceFields {
  validationOutcome?: ValidationOutcome | null;
  /** PEPPOL_AS4, DE_INBOUND_API/DASHBOARD/BULK/EMAIL, FR_INBOUND_API/DASHBOARD/BULK, FR_PLATFORM_INBOUND or SANDBOX_SIMULATION. */
  intakeChannel?: string;
  /** When the platform received the document (not when it was stored). */
  receivedAt?: string;
  validation?: InboundValidation | null;
  /** The supplier's own supporting documents (BG-24), listed only; the bytes are never included. */
  attachments?: Array<{
    id: string | null;
    fileName: string | null;
    mimeType: string | null;
    sizeBytes: number | null;
    description: string | null;
    externalUrl: string | null;
    origin: 'supplier';
  }>;
  /**
   * How GET /v1/documents/{id}?format=pdf answers: `original` (the archived
   * PDF), `generated` (a labelled readable copy rendered from the structured
   * data, not an invoice in its own right; available for every received
   * document in any country) or `none` (it would answer 422 PDF_NOT_RENDERABLE,
   * only when the record has no stored data object).
   */
  rendition?: 'original' | 'generated' | 'none' | null;
  /**
   * On a needs-review record replaced by a corrected re-send: the replacing
   * record (`{ id }` on the list; the single-record read adds invoiceNumber,
   * status and statusLabel). null otherwise.
   */
  supersededBy?: { id: string; invoiceNumber?: string; status?: string; statusLabel?: string } | null;
}

/**
 * A supporting file listed on an invoice (GET /v1/invoices/{id}/attachments). Attachments are never part of the e-invoice
 * document: no XML or PDF embeds them. `downloadable` is true only when Clearvo stores the file; a link-only attachment
 * carries its `externalUrl` instead. The bytes come from `downloadInvoiceAttachment(id, index)`.
 */
export interface InvoiceAttachment {
  /** The attachment reference (BT-122). */
  id: string | null;
  /** Position in the list; pass it to `downloadInvoiceAttachment`. */
  index: number;
  fileName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  sha256: string | null;
  description: string | null;
  externalUrl: string | null;
  /** True when Clearvo stores the file and it can be downloaded. */
  downloadable: boolean;
  /** Relative URL `/v1/invoices/{id}/attachments/{index}`, or null for a link-only attachment. */
  downloadUrl: string | null;
  /** `sender` on an invoice you issued, `supplier` on one you received. */
  origin: 'sender' | 'supplier';
}

/** GET /v1/invoices/{id}/attachments. `attachments` is empty when the invoice has none. */
export interface ListInvoiceAttachmentsResponse {
  ok: true;
  invoiceId: string;
  attachments: InvoiceAttachment[];
}

/** A downloaded invoice attachment, byte for byte. `fileName` comes from the Content-Disposition header, `mimeType` from Content-Type. */
export interface DownloadedInvoiceAttachment {
  data: Buffer;
  fileName: string | null;
  mimeType: string;
}

/**
 * A document's PDF from `downloadDocumentPdf`. For a received (inbound) document in any country this is the authority PDF,
 * the archived original PDF, the NFS-e DANFSe, or else a Clearvo-generated readable copy labelled as such: the XML stays the
 * legal record. `source` is the `X-Taxually-Pdf-Source` header (`rendered` for the readable copy), `rendition` the
 * `x-clearvo-rendition` header (`generated` for the readable copy, `original` for an archived PDF); null when the header is absent.
 */
export interface DownloadedDocumentPdf {
  data: Buffer;
  mimeType: string;
  source: string | null;
  rendition: string | null;
}

/**
 * One supporting document (EN 16931 BG-24) in `SubmitInvoiceInput.attachments`. Send either the file (`contentBase64`
 * with `fileName` and `mimeType`) or a link (`externalUrl`, http or https). The file is stored outside the invoice and is
 * NEVER embedded in the e-invoice XML or PDF; it reaches the customer as a download on the hosted invoice page.
 *
 * Limits: file types pdf, csv, xlsx, xls, ods, xml, png, jpg (jpeg) and txt, with the extension and `mimeType` agreeing;
 * at most 10 MB per file, 25 MB in total and 20 attachments per invoice. A breach is a 422 naming the attachment:
 * `TOO_MANY_ATTACHMENTS`, `ATTACHMENT_INVALID`, `ATTACHMENT_METADATA_MISSING`, `ATTACHMENT_CONTENT_INVALID`,
 * `ATTACHMENT_TYPE_NOT_ALLOWED`, `ATTACHMENT_TYPE_MISMATCH`, `ATTACHMENT_TOO_LARGE`, `ATTACHMENTS_TOTAL_TOO_LARGE`,
 * `ATTACHMENT_URL_INVALID` or `ATTACHMENT_MALWARE_DETECTED`; nothing is stored then. A 503 `ATTACHMENT_STORAGE_UNAVAILABLE` is retryable.
 */
export interface CustomerAttachment {
  /** Reference identifier (BT-122). */
  reference: string;
  /** Description of the document (BT-123). */
  description?: string;
  /** External URL (BT-124), http or https; a link-only attachment is not downloadable from Clearvo. */
  externalUrl?: string;
  /** Raw base64 file content (BT-125), no `data:` prefix. Needs `fileName` and `mimeType`. */
  contentBase64?: string;
  /** MIME type, e.g. application/pdf; must agree with the `fileName` extension. */
  mimeType?: string;
  /** File name with an accepted extension. */
  fileName?: string;
}

/** Fields every `GET /v1/invoices` row and `GET /v1/invoices/{id}` carries that this SDK types; other fields stay untyped. */
export interface InvoiceRecordTimestamps {
  /**
   * Null while the invoice is held for an unmapped tax code (SETUP_NEEDED, errorCode TAX_CODE_UNMAPPED): the tax code decides the tax treatment and the
   * treatment decides the mandate, so until the code is mapped the invoice has no country. The `country` filter on listInvoices never matches it.
   */
  country?: string | null;
  /** Parent compliance-mandate transaction id; null until one is resolved, and always null while the invoice is held for an unmapped tax code. */
  transactionId?: string | null;
  submittedAt: string | null;
  /** The instant the platform first ingested the document, stamped once and never changed (rule windows are judged against it). Null on a record stored before this field existed. */
  ingestedAt: string | null;
  /**
   * True exactly when `voidInvoice` would void this invoice now (never transmitted, not already voided, reporting batch not
   * confirmed or submitted). Decide whether to offer a void from this, never from `status`. Absent on a server older than this field.
   */
  canVoid?: boolean;
  /** On `GET /v1/invoices/{id}` only: what can be done to put this invoice right. See {@link InvoiceResolution}. */
  resolution?: InvoiceResolution;
}

/** One piece of information a held invoice still needs. Supply it with `fixInvoice` under `field`. */
export interface InvoiceMissingField {
  /** Dotted path to send in `fixInvoice`, for example `customer.address.country`. */
  field: string;
  /** A human-readable name to show next to an input. */
  label: string;
  /** The kind of input to show: for example text, country, date or number. */
  inputType: string;
  /** Whether Clearvo accepts a value for this field through `fixInvoice`. */
  suppliable: boolean;
}

/**
 * Returned as `resolution` on `GET /v1/invoices/{id}`: whether and how the invoice can be fixed through `fixInvoice`.
 * A held invoice that is missing information is completed by supplying exactly `missingFields` (it updates in place and is sent again).
 * A rejected invoice can be corrected where its source allows changes (a corrected invoice is created, linked to the original).
 * Invoices that arrived through the API or an ERP cannot be edited in Clearvo: fix them in the source system and it resubmits.
 * Issued e-invoices are never edited; a submitted e-report is amended.
 */
export interface InvoiceResolution {
  /** True when `fixInvoice` can act on this invoice now. */
  fix: boolean;
  /** True when the invoice is waiting for information that you can supply. */
  canSupply: boolean;
  missingFields: InvoiceMissingField[];
  /** True when existing values (not only missing ones) can be changed. */
  canChangeValues: boolean;
  /** Where the invoice came from, for example the API, an ERP connection or the dashboard. */
  source: string | null;
  /** Why the invoice cannot be edited in Clearvo, in plain words, when `fix` is false because of its source. */
  lockedReason: string | null;
  /** What a fix does: updates the invoice in place, creates a corrected invoice, or amends the submitted report. */
  fixMode: FixInvoiceMode | null;
  /** The stored document the dotted paths in `fix` point into. Set when a fix creates a corrected invoice or amends a report; null otherwise. */
  editableDocument?: Record<string, unknown> | null;
  /** The fields that can be changed. Null means free-form: any path in `editableDocument` is accepted. */
  editableFields?: string[] | null;
  /** What can be done to the invoice now. */
  availableActions?: Array<'retry' | 'fix' | 'issue_credit_note' | 'amend_report' | 'cancel_report'>;
}

export type FixInvoiceMode = 'updated_in_place' | 'new_invoice' | 'amended';

export interface FixInvoiceInput {
  /** Clearvo invoice id (or reference id). */
  id: string;
  /** Dotted field path to new value, for example `{ 'customer.address.country': 'DE' }`. Array indexes are accepted (`lines.0.quantity` or `lines[0].quantity`). For a held invoice supply exactly the `missingFields` listed in the invoice's `resolution`. */
  fields: Record<string, unknown>;
  /** Paths to delete from the corrected document, for example `['customer.address.line2']`. There is no null meaning: send a path here to clear it. A path cannot also be in `fields`. A locked source refuses clearing an existing value. Send `fields: {}` when only clearing. */
  clear?: string[];
  /** Check first: answers `FixInvoiceDryRunResponse` and changes nothing. */
  dryRun?: boolean;
  /** The confirmation token for the check-first step of the MCP tool (operation `invoice.fix`). */
  confirmationToken?: string;
  /** Required for account-scoped keys; omit for entity-scoped keys. */
  entityId?: string;
}

export interface FixInvoiceResponse {
  ok: true;
  mode: FixInvoiceMode;
  /** The invoice that now carries the fix: the same id for `updated_in_place`, the new corrected invoice for `new_invoice`. */
  invoiceId: string;
  /** The original invoice, when `mode` is `new_invoice`. */
  previousInvoiceId?: string;
  status: string;
  clearanceStatus: string;
  changes: Array<{ field: string; mode: 'supply' | 'change' | 'clear'; newValue: unknown }>;
  /** True when nothing is missing any more. */
  completed: boolean;
  /** What is still missing after this fix. */
  missingFields: InvoiceMissingField[];
}

/** Answer to `fixInvoice` with `dryRun: true`. Nothing was changed. */
export interface FixInvoiceDryRunResponse {
  id: string;
  wouldSubmit: { mode: FixInvoiceMode; changes: Array<{ field: string; mode: 'supply' | 'change' | 'clear'; newValue: unknown }> };
}

export interface SimulateReceivedInvoicesInput {
  /** The registration the documents are received under: any country the entity is established or VAT-registered in that has sample documents (see `SIMULATION_COUNTRY_CODES`). Else 409 COUNTRY_NOT_REGISTERED, or 409 COUNTRY_NOT_ENABLED when the country has no sample documents. Defaults to the establishment country, else the single supported registration country (several candidates is 400 COUNTRY_REQUIRED). */
  country?: SimulationCountryCode;
  /** Default invoice (credit_note for the scenario credit_note_for_existing). */
  type?: 'invoice' | 'credit_note';
  /** The shape of the document (see `SIMULATION_SCENARIOS`; default `standard`). 400 `SCENARIO_NOT_AVAILABLE` when the country's documents cannot carry it; 400 `INVALID_SCENARIO` for an unknown scenario or a combination it cannot take (`lines`/`totalAmount` with a scenario that builds its own lines, `businessStatus` with a scenario that stores the document for review). */
  scenario?: SimulationScenarioId;
  /** 1 to 20 documents (default 1). Every call adds new documents. */
  count?: number;
  /** Optional override of the fictional supplier; the name always keeps a sample marker. */
  supplier?: { name?: string; taxNumber?: string; legalRegistrationNumber?: string };
  /** Gross total of each document (default 1200). Not allowed together with `lines`. */
  totalAmount?: number;
  /** Three-letter code. Default the country's own currency (EUR, DKK, SEK, NOK, CHF, ISK, AUD, NZD, SGD, JPY or AED); France accepts EUR only. */
  currency?: string;
  /** Net unit prices at the standard rate. Not allowed together with `totalAmount`. */
  lines?: Array<{ description: string; quantity: number; unitPrice: number }>;
  /** YYYY-MM-DD. Default today; the due date is 30 days later. */
  issueDate?: string;
  /** Lifecycle status to move each created document to after it arrives (default IN_HAND). */
  businessStatus?: string;
  /** Required for account-scoped keys. */
  entityId?: string;
}

export interface SimulateReceivedInvoicesResponse {
  ok: boolean;
  sandbox: true;
  /** Received invoices in the same shape GET /v1/invoices returns (cast to ReceivedInvoiceFields for the inbound fields). */
  created: unknown[];
  /** Ids of documents that were already present and so were not created again (every duplicate scenario lists them). */
  duplicates: string[];
  webhooks: { event: string; subscribedEndpoints: number };
  notes: string[];
}

export interface ListInvoicesResponse {
  /** Each row carries the {@link InvoiceStatusFields} block; cast a row to `InvoiceStatusFields & Record<string, unknown>` to read it. */
  invoices: unknown[];
  total: number;
  nextCursor: string | null;
  prevCursor: string | null;
}

/**
 * A `supplier`/`customer` party on a TaxCalculateRequest. Only `taxId` and
 * `billingAddress.country` are meaningful for a `supplier` party — `name`/
 * `b2bOverride`/`exemptionRef`/`shippingAddress` are accepted but ignored
 * there (those matter only for a `customer` party on a `sale`).
 */
export interface TaxCalcPartyInput {
  /** Free-text display name. Optional and unused for tax determination. */
  name?: string;
  /**
   * Force B2B treatment regardless of VAT verification result. Meaningful
   * only for `customer`; accepted but ignored on `supplier`.
   */
  b2bOverride?: boolean;
  /** This party's VAT/tax ID. */
  taxId?: string;
  /**
   * Reference to an exemption certificate stored in Clearvo ECM (the
   * `certificate_ref`, not the party's tax ID). Meaningful only for
   * `customer` on a `sale`; accepted but ignored on `supplier`.
   */
  exemptionRef?: string;
  /**
   * Your own reference for this party. `supplier.ref` (on a `purchase`)
   * resolves saved supplier master data (see `listSuppliers`/
   * `createSupplier` etc.) — the vendor's name/taxId/address are filled
   * in from the stored record, and any fields you also supply directly
   * take precedence over it. An unknown `supplier.ref` is rejected with
   * 422 `SUPPLIER_REF_NOT_FOUND` rather than silently falling through.
   *
   * `customer.ref` (on a `sale`) does NOT resolve customer master data —
   * it does not fill in name/taxId/address the way `supplier.ref` does.
   * Its only effect is auto-applying a US exemption certificate: when the
   * transaction's jurisdiction is the US and this entity uses Exemption
   * Certificate Management (ECM), Clearvo looks up an active certificate
   * on file for this `ref` and applies it. Elsewhere, or with no matching
   * certificate, `customer.ref` has no effect on the calculation.
   */
  ref?: string;
  billingAddress?: TaxCalcAddressInput;
  /** Meaningful only for `customer`; accepted but ignored on `supplier`. */
  shippingAddress?: TaxCalcAddressInput;
}

/**
 * A party address on a calculation. Only `country` is required. For a US address the street (`line1`, `line2`) and `city` are sent to the
 * address check for rooftop-precision rates (`postalCode` alone gives ZIP-level rates); anywhere else they never affect tax. The request is
 * kept as sent. Names, emails and phone numbers are not accepted.
 */
export interface TaxCalcAddressInput {
  /** Street address, max 200 characters. */
  line1?: string;
  /** Second address line, max 200 characters. */
  line2?: string;
  /** City, max 100 characters. */
  city?: string;
  /** State or region code. Required for a US address, for example "TX". */
  region?: string;
  /** Postal or ZIP code, max 20 characters. Detects special VAT territories; a full ZIP code gives the most precise US rate. */
  postalCode?: string;
  /** ISO 3166-1 alpha-2. */
  country: string;
}

/**
 * `supplier` and `customer` are both optional, direction-aware party
 * fields — the counterparty for the resolved `transactionDirection` is
 * required, the entity side is optional (auto-enriched from your entity's
 * own master data, or validated against it if you supply it).
 *
 * **Direction rule** (`transactionDirection`, default `'sale'`):
 * - `'sale'` — an outgoing transaction: the entity is the `supplier`, and
 *   the counterparty goes in `customer`, which is REQUIRED (422
 *   `CUSTOMER_REQUIRED` if omitted). `supplier` is OPTIONAL — omit it and
 *   Clearvo auto-fills it from your entity's own master data; supply it
 *   and it must be one of the entity's registered tax IDs (any country),
 *   rejecting a mismatch with 422
 *   `SUPPLIER_TAX_ID_MISMATCH` (the registered value is never silently
 *   substituted).
 * - `'purchase'` — an incoming, input-tax transaction: party roles
 *   invert. The entity is the `customer` (buyer) and the counterparty is
 *   the `supplier` (vendor), which is REQUIRED (422 `SUPPLIER_REQUIRED`
 *   if omitted). `customer` is now OPTIONAL and entity-side — omit it and
 *   Clearvo auto-fills it from your entity's own master data; supply it
 *   and it is validated the same way, rejecting a mismatch with 422
 *   `CUSTOMER_TAX_ID_MISMATCH`.
 *
 * The response's top-level `entityRole` (`'supplier'` for a sale,
 * `'customer'` for a purchase) tells you which response party block is
 * your own entity.
 */
/** The closed set of stored and echoed `accountAssignment` values on a tax calculation line. */
export type AccountAssignment = 'stock' | 'expense' | 'asset' | 'project';

/**
 * Error `code` values on the calculate and rules-engine routes that concern `customProperties`.
 * `BUILT_IN_PROPERTY_AS_CUSTOM` (HTTP 400): a built-in field name (glAccount, costCenter, intendedUse, accountAssignment,
 * commodityCode, commodityCodeScheme, ...) was sent under `customProperties`, or named as `customProperties.<built-in>` in a rule.
 * Its message names the flat field to send instead, e.g. `lineItems[1].glAccount`.
 * `UNKNOWN_CUSTOM_PROPERTY` (HTTP 400): a `customProperties` key has no property definition.
 * `ClearvoError.code` is typed as this union plus an open string, because the API has other codes.
 */
export type CustomPropertyErrorCode = 'BUILT_IN_PROPERTY_AS_CUSTOM' | 'UNKNOWN_CUSTOM_PROPERTY';

export interface TaxCalculateRequest {
  currency: string;
  commit?: boolean;
  /**
   * Optional company code (a division of the entity; Enterprise plans only). Trimmed, max 50, matched without regard
   * to case against the entity's active codes (`listCompanyCodes()`). Omitted: the entity's default company code,
   * else none. An unknown or archived code is a 422 `company_code_unknown` before anything is calculated or stored; a code not valid on the transaction's own invoice/tax-point date (outside its `validFrom`/`validTo` window) is a 422 `company_code_not_valid_on_date` (an entity default outside its window is just not applied: `companyCodeSource` 'none' plus a warning);
   * a plan without company codes is a 403 `company_codes_not_included`.
   */
  companyCode?: string;
  idempotencyKey?: string;
  /**
   * `'sale'` (default) — an outgoing transaction: the entity is the
   * supplier and `customer` (the counterparty) is required. `'purchase'`
   * — an incoming transaction: the entity is the customer and `supplier`
   * (the counterparty) is required. See this interface's own doc comment
   * for the full direction rule. `'purchase'` is the Purchases (AP) sub-solution: Enterprise only, and
   * switched on per business under Settings > Solutions; otherwise HTTP 403 `ap_not_included` (plan)
   * or `ap_not_enabled` (switch it on).
   */
  transactionDirection?: 'sale' | 'purchase';
  /**
   * The supplier party. Required when `transactionDirection` is
   * `'purchase'` — the actual vendor on the purchase invoice (422
   * `SUPPLIER_REQUIRED` if missing). Optional when `transactionDirection`
   * is `'sale'` or omitted — there it is the entity side, auto-enriched
   * from your entity's own master data when omitted; if supplied, it
   * must be one of the entity's registered tax IDs (any country) (422
   * `SUPPLIER_TAX_ID_MISMATCH` on a mismatch).
   */
  supplier?: TaxCalcPartyInput;
  /**
   * Where the goods are dispatched from. With duties on, a dispatch place in a
   * different customs territory from the destination makes a customs crossing;
   * a line-level `shipFrom` overrides it for that line. `customsStatus:
   * 'bonded'` marks stock held under customs control.
   */
  shipFrom?: TaxCalcShipFrom;
  /**
   * Purchase only: where the goods or service are delivered, i.e. where use tax is owed. A US address makes the line US
   * consumer's use tax at that address (`lineItems[].useTax`; a US state not enabled for use tax still returns 422
   * `us_jurisdiction_purchase_unsupported`); an address in the entity's own country refines a goods line's destination; an
   * address in any other country is not used and the response warns (`ship_to_country_not_supported`). Omitted: the
   * entity's own address, as before. A line-level `shipTo` overrides it. A sale ignores it.
   */
  shipTo?: TaxCalcShipTo;
  /**
   * Explicit importer of record on a customs-crossing shipment; wins over
   * `incoterms`. With duties on it decides who bears the import charges.
   */
  importerOfRecord?: 'SELLER' | 'BUYER';
  /** Consignment insurance, a customs-value component under CIF. Read only when duties are requested. */
  insurance?: { amount: number; currency?: string };
  /**
   * Estimated import duty, import VAT/GST and customs fees for a cross-border
   * consignment. Never included in `totalTax`/`totalAmountWithTax`; see
   * `summary.importChargesAtCheckout` for the one amount a checkout may add.
   * `include` overrides the account `dutiesEnabled` setting either way.
   */
  duties?: DutiesRequest;
  /**
   * Incoterms 2020 rule for the shipment. Does not gate IOSS eligibility
   * (applies whenever ship-from is non-EU, destination is EU, and value is
   * <=EUR150, regardless of incoterms). Above that threshold — or for any
   * B2C cross-border physical-goods shipment with no applicable
   * value-threshold scheme at all — this determines import-VAT liability:
   * omitted or 'DDP' (seller is importer of record) leaves the ordinary
   * registration-based treatment unchanged; any other value (buyer is
   * importer of record) makes the line outside the scope of Clearvo tax
   * calculation (taxCode 'O', tax charged 0), since the buyer's own customs
   * process collects import VAT separately. Never affects B2B transactions.
   */
  incoterms?: 'EXW' | 'FCA' | 'FAS' | 'FOB' | 'CFR' | 'CIF' | 'CPT' | 'CIP' | 'DAP' | 'DPU' | 'DDP';
  /**
   * The customer party. Required when `transactionDirection` is `'sale'`
   * or omitted — the counterparty on a sale (422 `CUSTOMER_REQUIRED` if
   * missing). Optional when `transactionDirection` is `'purchase'` —
   * there it is the entity side, auto-enriched from your entity's own
   * master data when omitted; if supplied, it must be one of the
   * entity's registered tax IDs (any country) (422
   * `CUSTOMER_TAX_ID_MISMATCH` on a mismatch).
   *
   * B2B/B2C is inferred from `taxId` (present + verified = B2B) rather
   * than declared with an explicit `type` field — use `b2bOverride` to
   * force B2B treatment when you know the buyer is a business but don't
   * have their VAT ID at checkout time.
   */
  customer?: TaxCalcPartyInput;
  evidence?: {
    ipAddress?: string;
    binCountry?: string;
  };
  lineItems: Array<{
    id: string;
    /**
     * Line total in the transaction currency. Supply EITHER `amount` OR
     * `unitPrice` together with `quantity` — never both forms, and never
     * neither (the API rejects both cases). When you supply `unitPrice`
     * instead, the engine derives `amount = round2(unitPrice * quantity)` and
     * taxes that.
     */
    amount?: number;
    /**
     * Per-unit price in the transaction currency — the alternative to
     * supplying `amount` directly. When present, `quantity` is REQUIRED and
     * the line total is computed once as `round2(unitPrice * quantity)` and
     * taxed as `amount`, so you do not pre-multiply and absorb per-unit
     * rounding error. Mutually exclusive with `amount`; a `unitPrice` with no
     * `quantity` is rejected (never silently assumed to be 1). Non-negative.
     */
    unitPrice?: number;
    /**
     * Number of units. REQUIRED when `unitPrice` is supplied (the two together
     * define the line total); otherwise informational only — when `amount` is
     * supplied directly, quantity is not consumed by the engine. Non-negative.
     */
    quantity?: number;
    productName: string;
    taxCategory?: string;
    /**
     * Optional external classification codes for this line (max 5), tried in
     * order; the first that maps to a Clearvo tax category wins. Skipped when
     * `taxCategory` is supplied. A code with no mapping falls through to the
     * product cache, name classification and the entity default. The result
     * reports the decision as `classificationSource: 'CODE_MAP'` plus
     * `classificationSystem` / `classificationMatchedCode`.
     */
    classificationCodes?: ClassificationCode[];
    /**
     * Caller-forced rate band for this line — names a band only, never a raw
     * rate; the engine still resolves the actual percentage for the line's
     * own jurisdiction from that band. Highest-precedence input to rate-band
     * resolution, checked before commodityCode and taxCategory. Does not
     * affect classification, place-of-supply, or upstream B2B/reverse-charge/
     * exemption logic — those run unconditionally first and are unaffected.
     */
    taxTreatmentOverride?: 'STANDARD' | 'MIDDLE' | 'REDUCED' | 'SUPER_REDUCED' | 'SPECIAL' | 'EXEMPT' | 'ZERO';
    /**
     * Optional tariff/customs classification code for this line (HS, CN, or
     * UK Trade Tariff). For rate-band lookup, matching is
     * jurisdiction-scoped by the line's own resolved country. With duties on, this is the code the duty is priced at (see `commodityCodeScheme`). Looked up
     * hierarchy-aware (own digit precision, then progressively shorter
     * prefixes). Consulted only when taxTreatmentOverride is absent — a
     * total miss re-enters the ordinary taxCategory/classification cascade
     * exactly as if this field had never been supplied.
     */
    commodityCode?: string;
    /**
     * Scheme of `commodityCode`, read only when duties are requested. A
     * national code is exact only in its own territory; anywhere else its
     * first six digits are used. Omitted: inferred from the digit count and
     * the destination (`schemeInferred` is then true on the duty block).
     */
    commodityCodeScheme?: DutyCodeScheme;
    /** ISO 3166-1 alpha-2 country the goods were made in, read only when duties are requested. Never inferred from `shipFrom`. */
    countryOfOrigin?: string;
    /** Weight of ONE unit, for per-kilogram duties; the line weight is value x quantity. Read only when duties are requested. */
    weight?: { value: number; unit: 'kg' | 'g' | 'lb' | 'oz' };
    /** Per-line dispatch address; overrides the transaction `shipFrom` for this line (a second warehouse is a second consignment). */
    shipFrom?: TaxCalcShipFrom;
    /** Purchase only: where this line is delivered; used for US use tax and as the destination. Overrides the transaction `shipTo`; omitted falls back to it, then to the entity address. A US address makes the line US consumer's use tax. */
    shipTo?: TaxCalcShipTo;
    /** Purchase only: goods or services (upper case). Without it the line still gets a rate but its outcome is `UNKNOWN_TREATMENT` / `missing_supply_type`. Ignored on a sale. */
    supplyType?: 'GOODS' | 'SERVICES';
    amountIncludesTax?: boolean;
    /**
     * Shipping/handling lines, US only: who delivers the goods. Omitted, the account's default shipping rule
     * (template `default_shipping_carrier`) may fill it; otherwise the cautious taxable assumption applies.
     * A value sent here is never overwritten, and the shipping rules always decide the tax.
     */
    shippingCarrier?: 'common' | 'seller_vehicle';
    /** Shipping/handling lines, US only: whether the customer could have avoided this charge. Omitted, the default rule `default_shipping_charge_avoidable` may fill it; else not avoidable. */
    chargeAvoidable?: boolean;
    /** Shipping/handling lines, US only: whether this charge is exactly the actual cost of shipment. Omitted, the default rule `default_shipping_actual_cost` may fill it; else not the actual cost. */
    actualCostOfShipment?: boolean;
    /**
     * When true, the customer claims exemption for this line item with no
     * ECM certificate on file yet. A real certificate — matched via a
     * direct certificate reference, or auto-looked-up by `customer.ref` —
     * always takes precedence when one covers the line; this only fires
     * when none does.
     */
    exempt?: boolean;
    /**
     * Self-asserted reason for THIS line's exempt claim — only meaningful
     * alongside `exempt: true` on this SAME line; supplying it without
     * `exempt: true` on that line returns a 422. Different lines in one
     * request may carry different reasons. Omit while `exempt: true` to
     * default to `'BLANKET_OTHER'`. Echoed back on the response line item's
     * own `exemptionReason` field.
     */
    exemptionReason?: 'RESALE' | 'MANUFACTURING' | 'AGRICULTURAL' | 'ENERGY' | 'EXEMPT_ORG' | 'GOVERNMENT' | 'DIRECT_PAY' | 'BLANKET_OTHER';
    /**
     * Rules-engine (M.14/RE-6) — this line's own purchase-order header id,
     * for `documentStage: 'invoice'` to link back against a previously
     * calculated `documentStage: 'purchase_order'` line (see the response's
     * `poLink`/`poComparison`). Ignored when `purchaseOrderId` is absent.
     */
    purchaseOrderId?: string;
    /** Which PO line `poLink` resolves against, when the PO header may omit it. */
    purchaseOrderLineNumber?: string;
    /** Purchase side: the general-ledger account this line is booked to (free text, max 50 characters). Rules read and write it as `glAccount`. Echoed post-rule on the response line. Never goes inside `customProperties`. */
    glAccount?: string;
    /** Purchase side: the cost centre this line is booked to (free text, max 50 characters). Rules read and write it as `costCenter`. Echoed post-rule. Never goes inside `customProperties`. */
    costCenter?: string;
    /** Purchase side: what the buyer intends to use the goods or services for (free text, max 100 characters), e.g. "resale", "manufacturing", "raw material". Used to match a buyer-held exemption certificate. Rules read and write it as `intendedUse`. Echoed post-rule. */
    intendedUse?: string;
    /**
     * Purchase side: how the line is assigned in the buyer's books. On input, one of `stock`, `expense`, `asset`, `project`, or a raw ERP code (an SAP KNTTP letter such as K/A/P/F/C/Q/E/N, or a Coupa account-type string),
     * which the `account_assignment_map` dataset maps onto those four; a code with no mapping is dropped with the `AP_ACCOUNT_ASSIGNMENT_UNKNOWN` warning.
     * The response always echoes one of the four (see {@link AccountAssignment}). Max 50 characters. Rules read and write it as `accountAssignment`.
     */
    accountAssignment?: AccountAssignment | (string & {});
    /**
     * Per-line custom facts for data that is NOT part of the platform schema.
     * A rules-engine condition/action reads/writes one as `customProperties.<key>`.
     * Every key must be defined first with createRulePropertyDefinition(); an undefined key
     * is a 400 `UNKNOWN_CUSTOM_PROPERTY`. A built-in field name here (glAccount, costCenter,
     * intendedUse, accountAssignment, commodityCode, commodityCodeScheme, ...) is a
     * 400 `BUILT_IN_PROPERTY_AS_CUSTOM`: send it as the regular line field instead.
     */
    /** Optional SKU or product code (max 40 characters). When given, the classification is cached per account so the product is not re-classified every time. */
    productCode?: string;
    /** Optional short description of the item, max 500 characters. Used to classify the product when no `productCode` or `taxCategory` matches. */
    productDescription?: string;
    /** Optional EN16931 tax code for this line, max 100 characters. An escape hatch; usually leave it to the engine. */
    taxCode?: string;
    /** Line discount in the transaction currency. It reduces the taxable base: `amount` minus `discount` is what tax is charged on. */
    discount?: number;
    /** Discount amount for audit and display only. Never used in the tax arithmetic; use `discount` for a discount that reduces the taxable base. */
    discountAmount?: number;
    /** Purchase only: the tax amount the vendor actually invoiced on this line, in the transaction currency. Clearvo verifies it against its own figure. */
    statedTaxAmount?: number;
    /** Purchase only: overrides this line's input-tax recoverable percentage (0-100). */
    recoverablePercentOverride?: number;
    /** Diagonal screen size in inches of a TV, monitor, laptop, tablet or portable DVD player. Read only by the California Covered Electronic Device recycling fee; never affects tax. */
    screenSizeInches?: number;
    customProperties?: Record<string, string | number | boolean>;
  }>;
  /** The date the tax rate is selected for (YYYY-MM-DD or an ISO 8601 timestamp). Defaults to today. This decides the rate; `transactionDate` decides the return period. */
  date?: string;
  /** The calendar date (YYYY-MM-DD, as written) the sale is attributed to for tax return periods. Defaults: a sale uses `orderDate`, else the date of `date`, else today (UTC); a credit note uses its own, else today. Does not change the rate. Echoed on the response. */
  transactionDate?: string;
  /** The date the order was placed (YYYY-MM-DD). The default `transactionDate` for a sale. Echoed on the response. */
  orderDate?: string;
  /** The date the goods shipped (YYYY-MM-DD). Recorded for return-period attribution. Echoed on the response. */
  shippedAt?: string;
  /** The date the order was fulfilled or delivered (YYYY-MM-DD). Recorded for return-period attribution. Echoed on the response. */
  fulfilledAt?: string;
  /** A currency the tax amounts are also reported in, when different from `currency` (max 20 characters). */
  taxReportingCurrency?: string;
  /** Your own reference for the end customer or order, max 100 characters. Stored with the calculation and echoed on the response. */
  merchantRef?: string;
  /** Informational only: how the customer paid. Never changes tax. */
  paymentMethod?: 'card' | 'bank_transfer' | 'digital_wallet' | 'cash' | 'other';
  /** An order-level discount (code, promotion, bundle, loyalty) not tied to one line, in the transaction currency. Allocated across lines in proportion to each line's taxable base. */
  orderDiscount?: number;
  /** True when a marketplace facilitated the whole order. Where a US state's marketplace-facilitator law applies, the facilitator and not the seller collects the tax. */
  isMarketplaceFacilitatedSale?: boolean;
  /** `'invoice'` (default) or `'credit_note'`. A credit note names its original with exactly one of `relatedCalculationId` or `externalOriginalReference`. */
  transactionType?: 'invoice' | 'credit_note';
  /** Credit note only: the `calculationId` of the original invoice Clearvo calculated for this entity (max 50 characters). The credit note takes the original's treatment, rate and jurisdiction per line with the same `id`. Use this or `externalOriginalReference`, never both. */
  relatedCalculationId?: string;
  /** Credit note only: your own reference for an original invoice Clearvo has no record of (max 200 characters). `date` is then required. Use this or `relatedCalculationId`, never both. */
  externalOriginalReference?: string;
  /** How the consignment travels. Duties only: selects the low-value regime (Canada: courier versus post thresholds). */
  shippingMode?: 'post' | 'courier';
  vatValidation?: 'full' | 'format' | 'none';
  vatUnverifiableFallback?: 'conservative' | 'permissive';
  /**
   * Rules-engine (M.14/RE-6) — which stage of a purchase document this
   * calculation represents. `'purchase_order'` binds `lineItems[].poLink`
   * resolution and later invoice-stage `poComparison`; `'invoice'` is the
   * ordinary default. Only meaningful on `transactionDirection: 'purchase'`.
   * Enterprise only (the Purchases (AP) sub-solution): `purchase_order` is refused with HTTP 403
   * `ap_not_included` (plan) or `ap_not_enabled` (switch it on under Settings > Solutions).
   */
  documentStage?: 'purchase_order' | 'invoice';
  /**
   * Header-level custom facts for data that is NOT part of the platform schema,
   * read/written by a rules-engine condition/action as `customProperties.<key>`
   * (listRulePropertyDefinitions() returns the keys defined in this key's own
   * scope). Same contract as the per-line `customProperties` below, including the
   * 400 `BUILT_IN_PROPERTY_AS_CUSTOM` for a built-in field name.
   */
  customProperties?: Record<string, string | number | boolean>;
}

/**
 * One resolved party (`supplier` or `customer`) on a TaxCalculateResponse.
 * The entity-side block never carries validation fields; the counterparty
 * block additionally carries `b2bOverride`/`taxIdValidated`/
 * `taxIdValidationStatus`. See `TaxCalculateResponse.entityRole` for which
 * block is which.
 */
export interface TaxCalcParty {
  /** This party's resolved country. */
  country: string | null;
  /** State/region code, when resolved (e.g. a US party). Omitted, not null, when absent. */
  region?: string;
  /** Omitted, not null, when absent. */
  postalCode?: string;
  /** This party's tax/VAT ID, when known. Omitted, not null, when absent. */
  taxId?: string;
  /**
   * True when this block is your own entity (auto-enriched from master
   * data, or matched against it if you supplied it); false when it is the
   * counterparty.
   */
  isEntity: boolean;
  /** Present only on the counterparty block. Echoes the request's `b2bOverride`, if supplied. */
  b2bOverride?: boolean;
  /** Present only on the counterparty block. True when the supplied `taxId` passed live-authority (e.g. VIES) verification. */
  taxIdValidated?: boolean;
  /** Present only on the counterparty block. Outcome of taxId verification, e.g. VALID, INVALID, UNVERIFIED, SKIPPED. */
  taxIdValidationStatus?: string;
}

/**
 * The treatment POST /v1/tax/calculate reports for the representative line.
 * `UNSUPPORTED_JURISDICTION` (taxCode `O`, 0 tax) means the destination is a
 * well-formed country we do not calculate tax for: the response is a 200, not
 * an error, and carries `unsupportedJurisdiction` and a `country_not_supported`
 * warning. `RATE_UNAVAILABLE` (taxCode `O`, 0 tax) means a supported non-US
 * country or region has no tax rate on file: also HTTP 200, with `degraded: true`,
 * `degradedReason: 'RATE_NOT_FOUND'`, a `rate_not_found` warning and line outcome
 * `UNKNOWN_TREATMENT` / `rate_not_found`; it is not a real zero-rated sale, do not
 * rely on the amount. The `(string & {})` arm keeps the type open to treatments added
 * later.
 */
export type TaxCalculateTreatment =
  | 'STANDARD'
  | 'REVERSE_CHARGE'
  | 'ZERO_RATED'
  | 'EXEMPT'
  | 'OUT_OF_SCOPE'
  | 'SELLER_NOT_REGISTERED'
  | 'IOSS'
  | 'SIMPLIFIED'
  | 'UNSUPPORTED_JURISDICTION'
  | 'RATE_UNAVAILABLE'
  | (string & {});

/** A warning on a calculation. `country`, `party` and `hint` are set on `country_not_supported` only. */
export interface TaxCalculateWarning {
  ruleCode: string;
  scopeLevel: string;
  message?: string;
  /** `country_not_supported` only: the unsupported country (ISO 3166-1 alpha-2). */
  country?: string;
  /** `country_not_supported` only: whose country it is. */
  party?: 'customer' | 'seller';
  /** `country_not_supported` only: points to GET /v1/tax/jurisdictions. */
  hint?: string;
}

export interface TaxCalculateResponse {
  calculationId: string;
  /** The company code this calculation was recorded under (the casing configured on the entity). Present only when a code resolved or the entity uses company codes. */
  companyCode?: string;
  /** Where `companyCode` came from ('none' when no code resolved, e.g. the entity default is outside its validity window, with a warning). A lapsed plan with a default still configured keeps applying it and adds a `company_codes_entitlement_lapsed` warning. */
  companyCodeSource?: 'request' | 'entity_default' | 'none';
  /** US use tax only: the sum of the lines' `useTax.selfAssessedTaxAmount`. */
  selfAssessedTaxAmount?: number;
  /** Present with `selfAssessedTaxAmount`; `USE_TAX` for a use tax calculation. */
  selfAssessedKind?: 'REVERSE_CHARGE' | 'IMPORT_VAT_POSTPONED' | 'USE_TAX';
  entityId: string;
  committed: boolean;
  sandbox: boolean;
  degraded: boolean;
  degradedReason?: string;
  currency: string;
  taxTreatment: TaxCalculateTreatment;
  taxCode: string;
  /**
   * Present only when a line resolved to a country we do not calculate tax for
   * (`taxTreatment: 'UNSUPPORTED_JURISDICTION'`, 0 tax, HTTP 200). Test for its
   * presence: 0 tax means "not covered", not "no tax due". Each affected line
   * has outcome `UNKNOWN_TREATMENT` / `unsupported_jurisdiction`. A country
   * code that is not valid ISO 3166-1 alpha-2 is instead a 422 `invalid_country`
   * naming the field. Supported countries: GET /v1/tax/jurisdictions.
   */
  unsupportedJurisdiction?: { country: string; party: 'customer' | 'seller' };
  jurisdiction: {
    country: string;
    region: string | null;
    method: string;
    precision: string;
  };
  /**
   * The supplier party for this calculation. On a `'sale'` this is your
   * own entity (`isEntity: true`, no validation fields). On a
   * `'purchase'` this is the counterparty — the vendor (`isEntity: false`,
   * with `b2bOverride`/`taxIdValidated`/`taxIdValidationStatus`). See
   * `entityRole`.
   */
  supplier: TaxCalcParty;
  /**
   * The customer party for this calculation. On a `'sale'` this is the
   * counterparty — the buyer (`isEntity: false`, with
   * `b2bOverride`/`taxIdValidated`/`taxIdValidationStatus`). On a
   * `'purchase'` this is your own entity (`isEntity: true`, no validation
   * fields). See `entityRole`.
   */
  customer: TaxCalcParty;
  /**
   * Which of the two party blocks above is your own entity — `'supplier'`
   * for a `'sale'`, `'customer'` for a `'purchase'`. The other block is
   * the counterparty.
   */
  entityRole: 'supplier' | 'customer';
  summary: {
    totalAmount: number;
    totalTax: number;
    totalAmountWithTax: number;
  } & Partial<DutiesSummary>;
  /**
   * Present when duties were requested (`duties.include`, or the account
   * `dutiesEnabled` setting), or as status `'disabled'` when the cart carries
   * duty inputs while duties are off. A duty failure sets `duties.status` to
   * `'degraded'` here and never sets the calculation's own `degraded`.
   */
  duties?: DutiesBlock;
  /** One entry per customs border crossing in the cart. Estimates, never tax. */
  consignments?: DutyConsignment[];
  lineItems: Array<{
    id: string;
    /** Estimated import duty for this line; present only when duties were quoted for it. Never part of the line's tax. */
    duty?: LineDuty;
    taxCode: string;
    rate: number;
    rateBand: string;
    taxableAmount: number;
    taxAmount: number;
    totalAmount: number;
    classification: {
      slug: string;
      confidence: number;
      status: string;
    };
    /**
     * HOW this line's tax category was resolved — the provenance signal
     * alongside `classification`. Always populated when classification data
     * is present, even when taxTreatmentOverride or commodityCode later
     * determined the line's actual rate band (classification runs
     * unconditionally before jurisdiction/rate-band resolution).
     * AI_FALLBACK: no real classification signal existed — confidence
     * carries no real meaning and must never be presented as a percentage.
     */
    classificationSource?: 'EXPLICIT' | 'CODE_MAP' | 'CACHED' | 'AI' | 'AI_FALLBACK' | null;
    /**
     * Set only when `classificationSource` is 'CODE_MAP': which classification
     * system (e.g. 'stripe', 'shopify', 'hs') decided this line.
     */
    classificationSystem?: string;
    /**
     * Set only when `classificationSource` is 'CODE_MAP': the code that
     * actually matched. For hierarchical systems this can be an ancestor of
     * the code sent (e.g. sent 'aa-1-13-5', matched 'aa-1-13').
     */
    classificationMatchedCode?: string;
    sourcingRationale?: {
      /** This line's resolved rate band (STANDARD/MIDDLE/REDUCED/SUPER_REDUCED/SPECIAL/ZERO/EXEMPT/etc). Always present when sourcingRationale is. */
      rateBand?: string;
      /**
       * Which resolution tier decided `rateBand` above. 'OVERRIDE' confirms
       * taxTreatmentOverride was honoured; 'COMMODITY_CODE' confirms
       * commodityCode matched a row. Any other value means neither field
       * applied and the band came from the ordinary taxCategory-driven
       * chain instead.
       */
      bandTier?: 'OVERRIDE' | 'COMMODITY_CODE' | 'EXPLICIT' | 'COUNTRY' | 'SCOPE_EU' | 'SCOPE_US' | 'SCOPE_GLOBAL' | 'FALLBACK' | 'DEGRADED';
      [key: string]: unknown;
    };
    /**
     * This line's tax broken out by component, on every taxed line in every jurisdiction. The component `rate`s add
     * up to this line's `rate` and the `taxAmount`s to this line's `taxAmount`, to the cent (negative on a credit
     * note). Outside the US one component for most jurisdictions (VAT 20% in FR, HST 13% in ON, GST 5% in AB) and
     * several where a real split exists (QC: GST 5% + QST 9.975%; BC: GST + PST; MB: GST + RST; SK: GST + PST); in
     * the US one per taxing authority (state / county / district / city / local). Absent on a line with no tax
     * (exempt, zero-rated, reverse charge, out of scope). A rule that replaced the rate marks the components
     * `overridden`.
     */
    jurisdictionBreakdown?: Array<{
      /** Outside the US COUNTRY, FEDERAL, PROVINCIAL, STATE, REGIONAL, COUNTY, CITY or DISTRICT; US: STATE, COUNTY, DISTRICT (county district), CITY, or LOCAL (city district). */
      level: string;
      /** Label to show: the tax name outside the US (VAT, GST, HST, QST, PST, RST), the taxing-authority name in the US (e.g. "CALIFORNIA"). */
      name: string;
      /** Stable code: the tax code outside the US (VAT, GST, HST, QST, PST, RST, IGIC); the US tax_type code (01 state, 02 county, 03 county district, 04 city, 05 city district). */
      taxType: string;
      /** This component's own rate as a fraction, e.g. 0.09975 for QST 9.975%. */
      rate: number;
      /** This component's share of the line's tax. */
      taxAmount: number;
      /** `true` only when a rule replaced the rate. */
      overridden?: boolean;
      overrideRuleCode?: string;
      /** The component's rate before the rule replaced it. */
      previousRate?: number;
    }>;
    /**
     * Present only when this line's exemption came from an inline
     * `exempt: true` claim with NO certificate on file — the request's own
     * `exemptionReason`, or `'BLANKET_OTHER'` if omitted. A plain echo; it
     * never implies a certificate record exists (unlike a real certificate
     * match, which this SDK does not yet type separately — see
     * `pendingCertificates` below for the audit-trail record a real
     * certificate match would instead attach to).
     */
    exemptionReason?: 'RESALE' | 'MANUFACTURING' | 'AGRICULTURAL' | 'ENERGY' | 'EXEMPT_ORG' | 'GOVERNMENT' | 'DIRECT_PAY' | 'BLANKET_OTHER';
    /** US consumer's use tax detail; present only on a purchase line delivered to a US state enabled for use tax. */
    useTax?: TaxCalcUseTax;
    /**
     * An exemption certificate was applied to this line. On a purchase line this is a buyer-held certificate
     * (`holderRole: 'BUYER_HELD'`), applied only when it is category-scoped or the line's intended use maps to its type.
     * Absent when no certificate was applied.
     */
    exemption?: ExemptionCertificateApplied;
    /**
     * Purchase lines only: a buyer-held certificate was found for this line's destination but not applied (the use is not
     * confirmed to be the exempt use, or the certificate had lapsed on the document date). The line's tax is unchanged.
     */
    certificateHint?: CertificateHint;
    /**
     * Purchase lines only: present on a line an applied buyer-held certificate covers and the supplier charged tax on.
     * `amount` is the tax charged; recover it from the supplier first (credit or refund). There is no state refund path.
     */
    recovery?: HeldCertificateRecovery;
    /**
     * `transactionDirection: 'purchase'` only — the vendor-charged-tax
     * verification result for this line (AP decision layer, lib/ap/decision.ts
     * on the backend). Always present alongside a supplied statedTaxAmount on
     * a purchase line; absent for a 'sale' line and for a genuine
     * border-paid-import line (see `reasonCode: 'IMPORT_TAX_PAID_AT_BORDER'`,
     * served with `outcome: null`, for that distinction from "never checked").
     */
    taxVerification?: {
      outcome: 'ACCEPTED_AS_CHARGED' | 'UNDERCHARGED' | 'OVERCHARGED' | 'HELD' | null;
      reasonCode:
        | 'WITHIN_TOLERANCE' | 'TRUSTED_SUPPLIER_OVERRIDE' | 'OVERCHARGE_EXCEEDS_TOLERANCE'
        | 'UNDERCHARGE_EXCEEDS_TOLERANCE' | 'PO_DISPOSITION_HOLD' | 'REVERSE_CHARGE_VAT_WRONGLY_CHARGED'
        | 'TAX_CHARGED_ON_ZERO_LIABILITY_LINE' | 'NO_TAX_DUE_NONE_CHARGED' | 'IMPORT_TAX_PAID_AT_BORDER'
        | 'USE_TAX_SELF_ASSESSED' | 'USE_TAX_SHORTFALL_SELF_ASSESSED' | 'USE_TAX_VENDOR_CHARGE_REVIEW'
        | 'EXEMPT_CERT_ON_FILE_TAX_CHARGED';
      /** statedTaxAmount - calculatedTaxAmount, rounded to 2dp. */
      legalDelta: number;
      /** 0 when outcome is ACCEPTED_AS_CHARGED; equal to legalDelta otherwise — the true remaining reportable exposure. */
      appliedDelta: number;
      /** Non-null only for a reverse-charge/PVA/exempt/zero-rated line. */
      zeroLiabilityBasis: 'REVERSE_CHARGE' | 'PVA' | 'EXEMPT' | 'ZERO_RATED' | null;
      /** US use tax lines only: the charge above the sales tax the delivery address calls for (0 when none). Use it as the "difference" on a use tax line. */
      overchargeVsExpected?: number;
      /**
       * The PO<->invoice fact-diff (M.14/RE-6) — present only when this
       * line's `poLink` (below) resolved to `'LINKED'`. A plain fact-diff,
       * never a tax-correctness verdict.
       */
      poComparison?: {
        exceedsThreshold: boolean;
        poTaxCode: string | null;
        poRate: number | null;
        poTaxAmount: number | null;
        invoiceTaxCode: string;
        invoiceRate: number;
        invoiceTaxAmount: number;
        taxAmountDelta: number | null;
        /** US use tax lines only: the sales tax the supplier should charge, per the PO line and per this invoice line. */
        poTaxExpectedFromVendor?: number | null;
        invoiceTaxExpectedFromVendor?: number | null;
      };
    };
    /**
     * `transactionDirection: 'purchase'` with `documentStage: 'invoice'`
     * only — whether this line's own `purchaseOrderId`/`purchaseOrderLineNumber`
     * resolved against a real, previously-calculated purchase_order-stage
     * line. `'NONE'` when the line carried no `purchaseOrderId` at all.
     */
    poLink?: 'NONE' | 'NOT_FOUND' | 'LINKED';
    /** This line's customProperties bag, post-rule (the effective values the engine actually used, echoing back any rule-authored writes). */
    customProperties?: Record<string, string | number | boolean>;
    /** Post-rule value, including one carried through from the linked purchase order line. Omitted when the line has none. */
    glAccount?: string;
    /** Post-rule value (see `glAccount`). Omitted when the line has none. */
    costCenter?: string;
    /** Post-rule value, including one carried through from the linked purchase order line when the request did not state it. Omitted when the line has none. */
    intendedUse?: string;
    /** Post-rule value; always one of the four, never a raw ERP code (an unmappable code is dropped, not echoed). Omitted when the line has none. */
    accountAssignment?: AccountAssignment;
  }>;
  /**
   * Rules-engine (docs/features/rules-engine/discovery.md's Resolved
   * decisions #20/Q22) — every rule that fired on this calculation, in
   * firing order, scope-reduced for the public API: a Global/Tenant
   * (platform) row never carries its internal ruleId/code, only an
   * Entity/Organisation row (your own rule) keeps `ruleCode`. Absent
   * entirely (never an empty array) when no rule fired.
   */
  ruleLog?: Array<{
    ruleKind: 'NORMALIZATION' | 'ENRICHMENT' | 'ADJUSTMENT' | 'WARNING' | 'ERROR';
    /** Customer-facing group label, e.g. "Normalization". */
    label: string;
    /** Present only for an Entity-/Organisation-scoped rule (your own). */
    ruleCode?: string;
    property: string | null;
    beforeValue: unknown;
    afterValue: unknown;
  }>;
  /** true only when the full rule-log entry count exceeded the public-response cap (100) — absent (never false) otherwise. Call getRulesTrace() for the complete, uncapped trace. */
  ruleLogTruncated?: true;
  /**
   * The actual header facts (post pre-calc-rules-pass) the engine resolved
   * jurisdiction/rate/classification against — never your raw, pre-rules
   * request. Lets you see what a NORMALIZATION/ENRICHMENT rule actually
   * changed a header fact TO, complementing `ruleLog`'s "what changed".
   */
  effectiveInput?: {
    country: string | null;
    customerCountry: string | null;
    supplierCountry: string | null;
    customerType: string | null;
    currency: string | null;
  };
  /**
   * Every matched WARNING-kind rules-engine rule (pre- or post-calculation)
   * — absent entirely (never an empty array) when none fired. An unsupported
   * country adds a `country_not_supported` warning (with `country`, `party`,
   * `hint`).
   */
  warnings?: TaxCalculateWarning[];
  /**
   * Present only on a calculation replayed by a CONFIRMED FORCED_INPUT
   * manual adjustment (proposeManualAdjustment) — names the id of the
   * superseding calculation; re-fetch/re-poll that id rather than trust this
   * replayed figure. Absent on a fresh (non-replay) calculation and on a
   * replay that hasn't been superseded.
   */
  supersededBy?: string;
  /**
   * Present when one or more inline `exempt: true` claims (with no matching
   * active ECM certificate) created new PENDING_CERTIFICATE
   * exemption-certificate records on this call — only when `customer.ref`
   * was also supplied.
   */
  pendingCertificates?: Array<{
    certId: string;
    certRef: string;
    /** Link to review/upload the actual certificate in the Clearvo dashboard. */
    ecmUrl: string;
    /** The reason recorded on this row — that line's own `exemptionReason`, or `'BLANKET_OTHER'` if it omitted one. */
    certificateType: 'RESALE' | 'MANUFACTURING' | 'AGRICULTURAL' | 'ENERGY' | 'EXEMPT_ORG' | 'GOVERNMENT' | 'DIRECT_PAY' | 'BLANKET_OTHER';
  }>;
}

/** What the tax authority returned for a check. Fields the authority does not provide are absent. */
export interface TaxNumberAuthorityResult {
  /** Whether the authority was contacted for this answer. */
  checked: boolean;
  valid?: boolean;
  /** Registered name the authority holds for the number. */
  name?: string;
  /** Registered address the authority holds for the number. */
  address?: string;
  status?: string;
  entityType?: string;
  /** The authority's own reference number for the check (the proof of the consultation). */
  requestId?: string;
  /** The date the authority gives for the check (ISO 8601), or null when it gives none. */
  requestDate?: string | null;
  /** When the authority was consulted (ISO 8601). */
  checkedAt?: string;
  /** Authority detail keyed by source (for example `anaf`, `mfcr`, `fs` for Slovakia, `aade`); its shape varies by country, so it is left open. Slovak register data (`extra.fs`) carries a required CC BY 4.0 `attribution` string to show wherever that data is displayed. */
  extra?: Record<string, unknown>;
  error?: string;
  [key: string]: unknown;
}

export interface TaxNumberValidateResponse {
  valid: boolean;
  /** ISO 3166-1 alpha-2 country code the number was checked under. */
  countryCode?: string;
  /** Deprecated alias seen on older responses; use `countryCode`. */
  country?: string;
  taxNumber: string;
  /** The number in its normalised spelling. */
  normalized?: string;
  registryType?: string;
  /** Format check result. */
  format?: { valid: boolean; normalized?: string; error?: string };
  /** Shortcut for `format.valid`. */
  formatValid?: boolean;
  name?: string;
  address?: string;
  status?: 'VALID' | 'INVALID' | 'UNVERIFIED';
  /** Present only when `companyName` was sent and the number's format is valid. A warning only: it never changes `valid`. */
  nameMatch?: NameMatch;
  /** Authority detail, including the reference number (`requestId`) and its date (`requestDate`). */
  authority?: TaxNumberAuthorityResult;
  /** Whether the answer came from a recent stored check. */
  cached?: boolean;
  checkedAt?: string;
  [key: string]: unknown;
}

/** How a supplied company name compares with the name the tax authority holds for the tax number. */
export interface NameMatch {
  /** `close` means a score of 0.85 or more. `not_provided` is part of the type but is never returned (the field is absent instead). */
  status: 'exact' | 'close' | 'mismatch' | 'authority_name_unavailable' | 'not_provided';
  /** 0 to 1 (3 decimals), or null when the authority returned no name. */
  score: number | null;
  supplied?: string;
  authority?: string;
}

export interface ValidateTaxNumberOptions {
  /** Optional expected company name (trimmed, max 300 characters; blank is ignored). Adds `nameMatch` to the result. It only verifies the number; it never finds a number from a name. */
  companyName?: string;
}

/** One country and mandate on the public coverage list (GET /v1/coverage). */
export interface CountryCoverageEntry {
  /** ISO 3166-1 alpha-2 country code. */
  country: string;
  name: string;
  /** The mandate or reporting regime this row describes. */
  mandate: string;
  status: 'live' | 'beta' | 'coming_soon' | 'not_supported' | 'no_mandate';
  /** Mandate go-live date (YYYY-MM-DD) where confirmed, otherwise null. */
  goLiveDate: string | null;
}

/** GET /v1/coverage response. Public: needs no API key. A country that is not listed has no confirmed status yet. */
export interface CountryCoverageResponse {
  ok: true;
  data: { countries: CountryCoverageEntry[] };
}

export interface CountryRequirements {
  country: string;
  countryName: string;
  eInvoicingMandatory: boolean;
  mandatoryFrom?: string;
  supportedDocumentTypes: Array<{ code: string; name: string }>;
  peppolScheme?: string;
  vatNumberRequired: boolean;
  vatNumberFormat?: string;
  vatNumberRegex?: string;
  authority?: string;
  authorityPortal?: string;
  notes?: string;
  /** What an invoice for this country must or should carry, from the invoice-content registry. */
  invoiceContent?: { requirements: InvoiceContentRequirement[]; total: number; truncated?: boolean };
  /**
   * The exchange-rate publishers a registration in this country may elect (`exchangeRateSource` on a registration), in priority order,
   * and the one that applies when none is elected. Absent when none is on file.
   */
  currencyConversion?: { permittedSources: Array<{ code: string; name: string }>; defaultSource: { code: string; name: string } | null } | null;
}

/** Where a value is supplied: the invoice, the supplier's business profile, the customer's record (or the invoice's customer block), or nowhere because Clearvo derives it. */
export type FixWhere = 'invoice' | 'supplier_profile' | 'customer_record' | 'automatic';

/** How to describe and collect the value a finding or requirement asks for. */
export interface FindingField {
  key: string;
  label: string;
  type: 'string' | 'select' | 'multiselect' | 'boolean' | 'text' | 'date' | 'number';
  /** Present for `select` and `multiselect`. */
  options?: Array<{ value: string; label: string }>;
  placeholder?: string;
  helpText?: string;
  /** The EN 16931 business term the value is carried in, when there is one (for example `BT-10`). */
  btRef?: string;
}

/** Where and how to fix a validation finding. */
export interface FindingFix {
  where: FixWhere;
  /** RFC 6901 JSON Pointer of the value to supply (the first missing one when several are). */
  path: string;
  /** The invoice-content requirement the finding comes from, when it comes from one (see getRequirements). */
  requirementKey?: string;
  field?: FindingField;
}

/**
 * One thing an invoice for a country must or should carry. `obligationClass`: `format_authority` (the format, the tax
 * authority or the mandate rejects the invoice without it; the only class that blocks), `legal_content` (national invoice or
 * company law the format accepts the invoice without; a warning the business can switch off) or `presentation` (layout only).
 */
export interface InvoiceContentRequirement {
  key: string;
  obligationClass: 'format_authority' | 'legal_content' | 'presentation' | null;
  kind: 'FIELD' | 'DISCLOSURE_TEXT' | 'STATUTORY_WORDING';
  mode: 'REQUIRED' | 'FORBIDDEN';
  /** ERROR blocks the invoice, WARNING reports it and sends on, NONE is layout only. */
  enforcement: 'ERROR' | 'WARNING' | 'NONE';
  mandate: string | null;
  /** An ISO 3166-1 alpha-2 code, or `ALL` for a requirement every country shares. */
  country: string;
  /** The closed predicate saying when the requirement applies (`type` plus keys that depend on it). */
  appliesWhen: { type: string; [k: string]: unknown };
  /** JSON Pointers of the values that must be present; null for a FORBIDDEN requirement or one with no value of its own. */
  requiredPaths: string[] | null;
  requiredMode: 'ANY' | 'ALL' | null;
  capture: 'profile' | 'invoice' | 'jurisdiction' | 'derived' | 'customer' | null;
  where: FixWhere | null;
  field: FindingField | null;
  presentation: { label: string | null; section: string | null; channels: Array<'pdf' | 'page' | 'email'> | null; format: string | null } | null;
  btRef: string | null;
  /** The statute or format rule the requirement rests on; null for a presentation requirement. */
  source: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
}

export type ProductTier = 'CONFIRMED' | 'STANDARD_MAPPING' | 'AI_CLASSIFIED' | 'UNCLASSIFIED';

/**
 * An external classification code. `system` is lowercase `[a-z0-9_]{1,30}`.
 * Known systems: 'stripe' (Stripe product tax code, `txcd_*`), 'shopify'
 * (Shopify product taxonomy category id, e.g. `aa-1-13`), 'hs' (customs
 * commodity code).
 */
export interface ClassificationCode {
  system: string;
  code: string;
}

export interface Product {
  id: string;
  entityId: string;
  name: string;
  sku?: string;
  description?: string;
  taxCategory?: string;
  /** Classification codes stored on the product (max 5). */
  classificationCodes?: ClassificationCode[];
  /** AI classification confidence (0-1). Only populated when tier is 'AI_CLASSIFIED'. */
  confidence?: number | null;
  /** Trust tier derived from the classification source — see ProductTier. */
  tier?: ProductTier;
  /** Ready-to-render display label for `tier`, e.g. "Confirmed". */
  tierLabel?: string;
  /** Ready-to-render description of how/when this product was added, e.g. "Synced from WooCommerce". */
  addedLabel?: string;
  /** Ready-to-render description of who confirmed this classification, or null if unconfirmed. */
  confirmedByLabel?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProductInput {
  name: string;
  sku?: string;
  description?: string;
  taxCategory?: string;
  /** External classification codes (max 5), e.g. [{ system: 'stripe', code: 'txcd_10000000' }]. */
  classificationCodes?: ClassificationCode[];
  entityId?: string;
}

export interface UpdateProductInput {
  name?: string;
  sku?: string;
  description?: string;
  taxCategory?: string;
  /** Replaces the product's classification codes (max 5). */
  classificationCodes?: ClassificationCode[];
}

export interface ListProductsParams {
  entityId?: string;
  limit?: number;
  page?: number;
  /** Sort order. 'newest' (default) = most recently created first. 'name' = A-Z. 'confidence' = highest AI confidence first (unconfirmed/non-AI products sort last). */
  sort?: 'newest' | 'name' | 'confidence';
}

export interface ListProductsResponse {
  products: Product[];
  total: number;
}

// ── Supplier Master Data ──────────────────────────────────────────────────
// Mirrors Customer for the other side of a transaction. A received inbound
// e-invoice is linked to a supplier master row (matched by entity/country/
// tax ID), and `supplier.ref` on a `transactionDirection: 'purchase'` tax
// calculation resolves this record exactly like `customer.ref` resolves a
// saved customer.

export type SupplierSource = 'manual' | 'API' | 'bulk_import' | 'auto_captured';

export interface SupplierTaxIdEntry {
  country: string;
  taxId: string;
}

export interface Supplier {
  /** Clearvo's internal supplier ID. */
  id: string;
  /**
   * Your own reference for this supplier (e.g. an ERP vendor id). Pass as
   * `supplier.ref` on `calculateTax()` (transactionDirection: 'purchase')
   * to reuse a saved supplier without resending full details.
   */
  supplierRef?: string | null;
  name: string;
  /**
   * ISO 3166-1 alpha-2 country code of the PRIMARY tax registration
   * (taxIds[0]). Required together with taxId; a supplier with no known
   * VAT registration may have neither.
   */
  country?: string | null;
  /**
   * Tax ID of the primary registration, format-validated and normalized
   * against country. See taxIds for a supplier registered in more than
   * one country.
   */
  taxId?: string | null;
  /**
   * Every tax registration on file for this supplier, primary first
   * (mirrors country/taxId above). A supplier registered in more than one
   * country has more than one entry here.
   */
  taxIds?: SupplierTaxIdEntry[];
  /**
   * ISO 3166-1 alpha-2 country code of this supplier's own place of
   * establishment — independent of `country` (the primary tax
   * registration's country above). Defaults to the primary tax
   * registration's country when not given explicitly.
   */
  establishmentCountry?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  region?: string | null;
  postalCode?: string | null;
  /**
   * How this record was created: entered manually on the dashboard,
   * created via this API, bulk/CSV-imported, or auto-captured from a
   * received inbound e-invoice's supplier details.
   */
  source?: SupplierSource;
  /**
   * AP decision layer full override (rules-engine B7) — when true, every
   * vendor-charged-tax verification for this supplier resolves
   * ACCEPTED_AS_CHARGED / TRUSTED_SUPPLIER_OVERRIDE regardless of delta,
   * skipping tolerance comparison entirely. Set via updateSupplier(); never
   * settable on createSupplier().
   */
  trusted?: boolean;
  /**
   * Per-supplier tolerance override for vendor-charged-tax verification —
   * takes precedence over the entity's own default apTolerance (see
   * getTaxSettings()/updateTaxSettings()). null means "no override, use the
   * entity default".
   */
  toleranceOverride?: { absoluteAmount: number; percent: number } | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSupplierInput {
  name: string;
  /** Required together with taxId. Mutually exclusive with taxIds. */
  country?: string;
  /** Required together with country; format-validated and normalized. Mutually exclusive with taxIds. */
  taxId?: string;
  /**
   * A supplier registered in more than one country: the full ordered list
   * of registrations, first entry is the primary (mirrored onto
   * country/taxId in the response). Mutually exclusive with the flat
   * country/taxId fields above.
   */
  taxIds?: SupplierTaxIdEntry[];
  /** Your own reference (e.g. ERP vendor id). Must be unique per entity. */
  supplierRef?: string;
  establishmentCountry?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  region?: string;
  postalCode?: string;
  /** Entity to create the supplier under. Required for account-scoped keys; omit for entity-scoped keys. */
  entityId?: string;
}

export interface UpdateSupplierInput {
  name?: string;
  country?: string | null;
  taxId?: string | null;
  /**
   * Full replacement list of this supplier's tax registrations (pass []
   * to clear every one); first entry becomes the primary, mirrored onto
   * country/taxId in the response. Mutually exclusive with the flat
   * country/taxId fields. Omit this field entirely to leave existing
   * registrations untouched.
   */
  taxIds?: SupplierTaxIdEntry[];
  supplierRef?: string | null;
  /** Omit to leave unchanged; null clears it. */
  establishmentCountry?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  region?: string | null;
  postalCode?: string | null;
  /** AP decision layer full override (lib/ap/decision.ts on the backend) — see Supplier.trusted. */
  trusted?: boolean;
  /** null clears it (falls through to the entity default again). See Supplier.toleranceOverride. */
  toleranceOverride?: { absoluteAmount: number; percent: number } | null;
}

export interface ListSuppliersParams {
  entityId?: string;
  /** Case-insensitive substring match against the stored name. */
  search?: string;
  /** Page number, 1-based (default 1). */
  page?: number;
  /** Results per page (default 25, max 100). */
  limit?: number;
}

export interface ListSuppliersResponse {
  suppliers: Supplier[];
  total: number;
  page?: number;
  limit?: number;
}

// ── Bank Account Master Data ─────────────────────────────────────────────────
//
// Entity-owned IBAN/BIC master data. Exactly one account is the default
// (`isDefault`): the first account added is the default automatically. When an
// invoice's payment.means[].iban is omitted, submitInvoice/calculateTax's send step
// uses the account for the invoice's own currency if there is one, otherwise the
// default account — a payment.means[].iban given directly on the invoice always
// wins outright.

export interface BankAccount {
  id: string;
  /** ISO 4217 alpha-3 this account is used for, or null if it is not tied to a currency. Optional; it no longer means "default". */
  currency: string | null;
  /** True for the one account used when no account matches the invoice currency. Exactly one account is the default. */
  isDefault: boolean;
  iban: string;
  bic?: string | null;
  accountHolderName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBankAccountInput {
  /** ISO 4217 alpha-3 currency this account is used for. Optional. */
  currency?: string;
  /** true makes this the default account (the previous default is demoted). The first account is the default automatically. */
  isDefault?: boolean;
  /** Format/checksum-validated before storing. */
  iban: string;
  bic?: string;
  accountHolderName?: string;
  /** Entity to create the bank account under. Required for account-scoped keys; omit for entity-scoped keys. */
  entityId?: string;
}

export interface UpdateBankAccountInput {
  /** Currency this account is used for; null clears it. */
  currency?: string | null;
  /** true makes this the default account. false is refused (422 DEFAULT_BANK_ACCOUNT_REQUIRED): make another account the default instead. */
  isDefault?: true;
  /** Re-validated (format/checksum) if provided. */
  iban?: string;
  bic?: string | null;
  accountHolderName?: string | null;
}

export interface ListBankAccountsResponse {
  bankAccounts: BankAccount[];
}

// ── Company codes (Enterprise) ───────────────────────────────────────────────
// An internal split of ONE entity's transactions (an SAP company code, a Coupa
// business unit): same taxable person and registrations, a separate bucket for
// rules and Explore. Codes are never deleted (archive them) and never change.

export interface CompanyCode {
  id: string;
  code: string;
  name: string | null;
  status: 'active' | 'archived';
  /** First day (YYYY-MM-DD, inclusive) the code may be used on a transaction; null = no start limit. */
  validFrom: string | null;
  /** Last day (YYYY-MM-DD, inclusive) the code may be used on a transaction; null = no end limit. */
  validTo: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ListCompanyCodesParams {
  /** Pass 'active' to leave archived codes out. */
  status?: 'active';
  entityId?: string;
}

export interface ListCompanyCodesResponse {
  ok: true;
  companyCodes: CompanyCode[];
}

export interface CreateCompanyCodeInput {
  /** The code as your ERP writes it, trimmed, 1 to 50 characters. A repeat (case-insensitive) is a 409 `company_code_exists`. */
  code: string;
  name?: string | null;
  /** First day (YYYY-MM-DD, inclusive) the code is valid. Omitted or null: no start limit. */
  validFrom?: string | null;
  /** Last day (YYYY-MM-DD, inclusive) the code is valid. Omitted or null: no end limit. Must not be before `validFrom`. */
  validTo?: string | null;
  entityId?: string;
}

export interface UpdateCompanyCodeInput {
  name?: string | null;
  /** 'archived' stops the code being accepted on new transactions. Archiving the entity default is a 409 `company_code_is_default`. */
  status?: 'active' | 'archived';
  /** `null` clears the start limit; omit to leave unchanged. */
  validFrom?: string | null;
  /** `null` clears the end limit; omit to leave unchanged. Must not be before `validFrom`. */
  validTo?: string | null;
  entityId?: string;
}

export interface CompanyCodeResponse {
  ok: true;
  companyCode: CompanyCode;
}

export interface Webhook {
  id: string;
  url: string;
  events: string[];
  /** Only for `invoice.status_changed`: the statuses delivered. Empty means every status change. */
  statuses?: Array<InvoiceStatus | InvoiceReason>;
  entityId: string | null;
  active: boolean;
  createdAt: string;
}

export interface CreateWebhookInput {
  url: string;
  /**
   * Include `invoice.status_changed` to be told about every status change; the specific events keep working (subscribing to both
   * gives two deliveries). `*` does NOT include `invoice.status_changed`: list it by name.
   */
  events?: WebhookEventName[] | string[];
  /** Only for `invoice.status_changed`: which new statuses to receive. Omit or leave empty for all. */
  statuses?: Array<InvoiceStatus | InvoiceReason>;
}

export interface CreateWebhookResponse extends Webhook {
  secret: string;
}

export interface ListWebhooksResponse {
  webhooks: Webhook[];
  pagination: { total: number; page: number; limit: number; pages: number; hasNext: boolean; hasPrev: boolean };
}

export interface TestWebhookInput {
  webhookId: string;
  /** Event to simulate (default 'invoice.received'): invoice.received, .accepted, .rejected, .duplicate, .undelivered, .pending, .business_status_changed or .status_changed. */
  event?: string;
  /** Only with event `invoice.status_changed`: the new status the sample reports (default: the invoice's own status, else ACCEPTED). */
  to?: InvoiceStatus | InvoiceReason;
  /** Build the payload from one of your own invoices instead of sample values. */
  invoiceId?: string;
}

export interface TestWebhookResponse {
  webhookId: string;
  event: string;
  /** True when your endpoint answered with a 2xx status. A failing endpoint is still an HTTP 200 here, with delivered: false. */
  delivered: boolean;
  status: number | null;
  durationMs: number;
  /** False when the webhook is not subscribed to `event`, so a real event of that type would not be sent to it. */
  subscribed: boolean;
  /** The exact JSON body sent (it carries `test: true`). */
  payload: Record<string, unknown>;
  error?: { code: string; message: string };
  note?: string;
}

export interface TaxNumberBatchItem {
  countryCode: string;
  taxNumber: string;
  /** Optional expected company name; adds `nameMatch` to that item's result. Max 300 characters. */
  companyName?: string;
}

/** Options for `validateTaxNumbersBatch`. */
export interface ValidateTaxNumbersBatchOptions {
  /** Check the number format only (no live authority lookup). */
  formatOnly?: boolean;
}

/**
 * The 202 answer to a batch of 21 to 1,000 tax numbers: the batch runs in the background. Read the progress and results
 * with `getTaxNumberBatchJob(jobId)`, or use `validateTaxNumbersBatchAndWait`.
 */
export interface TaxNumberBatchJobAccepted {
  jobId: string;
  total: number;
  status: 'pending';
}

export type TaxNumberBatchJobStatus = 'pending' | 'processing' | 'completed' | 'failed';

/** One background batch validation job (`GET /v1/tax-numbers/validate-batch/{jobId}`). `results` fills in as items complete. */
export interface TaxNumberBatchJob {
  jobId: string;
  status: TaxNumberBatchJobStatus;
  total: number;
  completed: number;
  passed: number;
  failed: number;
  results: TaxNumberBatchResult['results'];
  sandbox?: boolean;
  createdAt?: string;
  completedAt?: string | null;
  /** Present when `status` is `failed`: why the job stopped. */
  error?: string;
}

/** Options for `validateTaxNumbersBatchAndWait`. */
export interface ValidateTaxNumbersBatchWaitOptions extends ValidateTaxNumbersBatchOptions {
  /** Milliseconds between polls of a background job (default 3000). */
  pollIntervalMs?: number;
  /** Give up waiting after this many milliseconds (default 600000). The job keeps running; poll it later with its jobId. */
  timeoutMs?: number;
  /** Called after every poll of a background job. */
  onProgress?: (job: TaxNumberBatchJob) => void;
}

export interface TaxNumberBatchResult {
  results: Array<{ index: number; countryCode: string; taxNumber: string; format: { valid: boolean; error?: string }; authority: { checked: boolean; valid?: boolean; name?: string; extra?: Record<string, unknown> }; nameMatch?: NameMatch; error?: string }>;
  total: number;
  valid: number;
  invalid: number;
  errors: number;
  sandbox: boolean;
}

export interface RegistrationSecondaryIdentifier {
  key: string;
  label: string;
  value: string;
}

export interface TaxRegistration {
  country: string;
  scheme: string;
  taxNumber: string | null;
  taxType: string | null;
  taxNumberId: string | null;
  obligationId: string | null;
  registrationStatus: string;
  obligationStatus: string | null;
  threshold: { amount: number; currency: string } | null;
  currentPeriodAmount: number | null;
  collectFromDate: string | null;
  collectionStatus: 'COLLECTING' | 'DEFERRED' | 'SETUP_NEEDED' | null;
  canCollectTax: boolean;
  /** Jurisdiction-specific secondary identifiers on file (e.g. France's SIRET, Germany's Steuernummer). */
  secondaryIdentifiers: RegistrationSecondaryIdentifier[];
  /** The elected exchange-rate source code, or null when none is elected (the country's default source applies). */
  exchangeRateSource: string | null;
}

export interface ListRegistrationsResponse {
  ok: boolean;
  entityId: string;
  entityName: string;
  homeCountry: string;
  iossNumber: string | null;
  taxCalcEnabled: boolean;
  taxCalcSetupRequired: boolean;
  registrations: TaxRegistration[];
}

export interface SetCollectionInput {
  collectFromDate: string | null;
}

export interface SetCollectionResponse {
  ok: boolean;
  collectionStatus: 'COLLECTING' | 'DEFERRED';
  collectFromDate: string;
}

export interface AddRegistrationInput {
  type: 'VAT' | 'IOSS' | 'UNION_OSS' | 'NON_UNION_OSS' | 'VOEC';
  country?: string;
  taxNumber?: string;
  iossNumber?: string;
  entityId?: string;
  /** Exchange-rate source for this registration: one of `currencyConversion.permittedSources` from getRequirements for the country. Any other value is a 400 (EXCHANGE_RATE_SOURCE_NOT_PERMITTED). */
  exchangeRateSource?: string;
}

export interface UpdateRegistrationInput {
  /** Sets (a source code) or clears (`null`) the registration's exchange-rate source; must be one of the country's permitted sources, otherwise a 400. Omit to leave it unchanged. */
  exchangeRateSource?: string | null;
  /** New registration/VAT number. Pass null or '' to clear it. Omit entirely to leave it unchanged. */
  taxNumber?: string | null;
  /**
   * Secondary identifiers to merge in, per key: a string value overwrites
   * that key, an explicit `null` deletes it, an omitted key is left
   * unchanged — e.g. { fr_siret: '12345678901234' } or
   * { de_handelsregisternummer: 'HRB 12345' }. Germany (DE) accepts, in
   * addition to `de_steuernummer`: `de_registered_seat`,
   * `de_handelsregisternummer`, `de_registergericht`, `de_geschaeftsfuehrer`,
   * and `de_kleinunternehmer` ('true'/'false') — see
   * `SubmitInvoiceInput.countrySpecific`'s `de.*` doc comments for what each
   * one means and when it's enforced. Legal form is NOT here — it's an
   * entity-level fact, not scoped to any one country registration; set it
   * via `UpdateEntityInput.entityFacts.legalForm` instead. Spain (ES)
   * accepts `es_tax_territory` (`mainland`, `canary_islands` or `both`) —
   * which part of Spain you sell from; an IGIC (Canary Islands) line cannot
   * be registered with VeriFactu until it is set.
   */
  extraFields?: Record<string, string | null>;
}

export interface UpdateRegistrationResponse {
  ok: boolean;
  exchangeRateSource?: string | null;
  taxNumber?: string | null;
  secondaryIdentifiers?: RegistrationSecondaryIdentifier[];
}

export interface TaxCalculationSummary {
  id: string;
  entityId: string | null;
  /** The company code the calculation was recorded under, if any. */
  companyCode?: string | null;
  jurisdictionCountry: string;
  jurisdictionRegion: string | null;
  transactionType: string;
  totalAmount: number | null;
  totalTax: number | null;
  currency: string | null;
  customerType: string | null;
  merchantRef: string | null;
  degraded: boolean;
  resolvedAt: string;
  createdAt: string;
  sandbox: boolean;
  transactionDirection: 'sale' | 'purchase';
  /** 'purchase_order' for a purchase-order estimate (excluded from every obligation total), otherwise 'invoice'. */
  documentStage: 'invoice' | 'purchase_order';
  /** The purchase-order reference: a purchase_order row's own id, otherwise the first line's purchaseOrderId; null when not linked. */
  purchaseOrderId: string | null;
  purchaseOrderLineNumber: string | null;
  /**
   * Link summary (null on a purchase_order row): NONE (no PO referenced), LINKED (the referenced PO exists) or NOT_FOUND (the
   * invoice references a PO that does not exist for this entity), resolved when the calculation was committed. A row committed
   * before this was recorded reads LINKED when it carries a reference.
   */
  poLink: { status: 'NONE' | 'LINKED' | 'NOT_FOUND'; purchaseOrderId: string | null; purchaseOrderLineNumber: string | null } | null;
  /** Tax self-assessed on a purchase (reverse charge / postponed import VAT). 0 for sales and rows recorded before this field existed. */
  selfAssessedTaxAmount: number;
  /** Why it was self-assessed. USE_TAX is reserved for US consumer's use tax and is not returned yet. */
  selfAssessedKind: 'REVERSE_CHARGE' | 'IMPORT_VAT_POSTPONED' | 'USE_TAX' | null;
}

export interface ListTaxCalculationsParams {
  entityId?: string;
  country?: string;
  /** 'invoice' or 'purchase_order'. Omit for both. `purchase_order` is Enterprise only (Purchases (AP)): 403 `ap_not_included` or `ap_not_enabled` otherwise. */
  documentStage?: 'invoice' | 'purchase_order';
  /** 'sale' or 'purchase'. Omit for both. `purchase` is Enterprise only (Purchases (AP)): 403 `ap_not_included` or `ap_not_enabled` otherwise. */
  direction?: 'sale' | 'purchase';
  /** Exact purchase-order reference: the PO calculation itself plus every calculation whose lines reference it. */
  purchaseOrderId?: string;
  limit?: number;
  page?: number;
}

export interface ListTaxCalculationsResponse {
  calculations: TaxCalculationSummary[];
  pagination: { page: number; limit: number; total: number };
}

// ── Calculation request ledger ───────────────────────────────────────────────

export type CalculationLedgerOutcome = 'ok' | 'degraded' | 'rejected' | 'error' | 'replayed';

export interface CalculationLedgerQuoteLink {
  id: string;
  match: 'inputs_hash' | 'transaction_ref';
  quotesInWindow: number | null;
  differsFromQuote: boolean | null;
  inputsChanged: boolean | null;
  taxDelta: number | null;
  amountDelta: number | null;
}

export interface CalculationLedgerRow {
  id: string;
  createdAt: string;
  entityId: string | null;
  apiKeyId: string | null;
  endpoint: 'tax_calculate' | 'tax_calculate_partner' | 'csv_import' | 'integration' | 'dashboard';
  partnerMerchantId: string | null;
  calculationId: string | null;
  transactionRef: string | null;
  committed: boolean;
  sandbox: boolean;
  transactionType: string | null;
  currency: string | null;
  lineCount: number | null;
  origin: { country: string | null; region: string | null };
  destination: { country: string | null; region: string | null };
  totalAmount: number | null;
  totalTax: number | null;
  inputsHash: string | null;
  resultHash: string | null;
  degraded: boolean;
  outcome: CalculationLedgerOutcome;
  statusCode: number;
  errorCode: string | null;
  durationMs: number | null;
  contentVersion: string | null;
  sourceIpHash: string | null;
  userAgentHash: string | null;
  quote: CalculationLedgerQuoteLink | null;
}

export interface ListCalculationRequestsParams {
  committed?: boolean;
  differsFromQuote?: boolean;
  outcome?: CalculationLedgerOutcome;
  minStatus?: number;
  endpoint?: CalculationLedgerRow['endpoint'];
  keyId?: string;
  from?: string;
  to?: string;
  summary?: 'key' | 'entity';
  limit?: number;
  cursor?: string;
}

export interface ListCalculationRequestsResponse {
  rows?: CalculationLedgerRow[];
  nextCursor?: string | null;
  /** Present instead of rows when `summary` is set. */
  groups?: Array<Record<string, unknown>>;
}

// ── Tax Reporting obligations ────────────────────────────────────────────────

/** Customer-toggleable reporting regimes surfaced by GET /tax/reporting-obligations. */
export type ReportingObligationRegime = 'fr_ereporting' | 'es_sii';

/**
 * Any regime code the platform knows — accepted as a key on PATCH (e.g. enabling
 * es_verifactu alongside es_sii), not only the toggleable subset GET surfaces.
 */
export type RegimeCode =
  | ReportingObligationRegime
  | 'es_verifactu' | 'fr_einvoicing' | 'it_einvoicing' | 'pl_einvoicing' | 'sa_einvoicing'
  | 'pt_einvoicing' | 'de_einvoicing' | 'ro_einvoicing' | 'hu_einvoicing' | 'gr_einvoicing'
  | 'my_einvoicing' | 'il_einvoicing' | 'eg_einvoicing' | 'ar_einvoicing' | 'jo_einvoicing'
  | 'peppol_einvoicing';

export type RegimeSubmissionMode = 'immediate' | 'batch_auto' | 'batch_review';

export type RegimeSetupStatus = 'not_started' | 'awaiting_customer' | 'awaiting_authority' | 'ready' | 'blocked';

export interface ReportingObligation {
  obligation: ReportingObligationRegime;
  /** ISO 3166-1 alpha-2 country the regime applies to. */
  country: string;
  /** false when no row exists — never derived, never defaulted on. */
  enabled: boolean;
  /**
   * Whether the entity holds a current STANDARD tax registration in that country.
   * false means an enabling PATCH is refused 400 REGISTRATION_REQUIRED — see
   * `registrationGate` for the fixUrl to send the user to first. Disabling is never gated.
   */
  registered: boolean;
  /** Date the obligation started (or starts) applying; null when never enabled. */
  effectiveFrom: string | null;
  /**
   * es_sii allows 'immediate' | 'batch_auto' | 'batch_review'; fr_ereporting allows 'batch_review' | 'batch_auto'
   * (default 'batch_review' — nothing is filed until a human confirms the batch; with 'batch_auto' an unconfirmed
   * French batch is sent the day before its filing deadline).
   * Null when never set.
   */
  submissionMode: RegimeSubmissionMode | null;
  /** Ops-maintained setup progress — read-only on the public surface. */
  setupStatus: RegimeSetupStatus | null;
  setupStatusNote: string | null;
  /** Display label for the regime, e.g. "Spain · SII". */
  label: string;
  /** Plain-language description of the regime. */
  help: string;
  /** Modes PATCH accepts for this regime (SUBMISSION_MODE_NOT_ALLOWED otherwise). */
  allowedSubmissionModes: RegimeSubmissionMode[];
  /** Mode a new enable starts on when none is chosen — 'batch_review' for es_sii/fr_ereporting. */
  defaultSubmissionMode: RegimeSubmissionMode | null;
  submissionModeLabel: string | null;
  setupStatusLabel: string | null;
  setupStatusNextStep: string | null;
  setupStatusTone: 'neutral' | 'warning' | 'info' | 'success' | 'danger' | null;
  /** Plain-language facts about this row's current state. */
  notes: string[];
  /**
   * Non-null whenever `registered` is false (regardless of `enabled`): the row cannot be
   * enabled yet. `fixUrl` is an absolute, tenant-aware URL to the Registrations page.
   */
  registrationGate: { message: string; fixUrl: string } | null;
  /**
   * Non-null only when the row is ENABLED but the registration has since lapsed —
   * submissions are held until it is restored. `fixUrl` is a tenant-relative path.
   */
  registrationWarning: { message: string; fixUrl: string } | null;
  /** True when a Spain SII batch is currently OPEN for this regime (see listReportingBatches). */
  openBatch: boolean;
  /** Non-null exactly when openBatch is true — a mode change won't affect the running batch. */
  modeChangeNotice: string | null;
}

export interface ReportingObligationsVocabulary {
  submissionModes: Array<{ code: RegimeSubmissionMode; label: string; description: string }>;
  setupStatuses: Array<{ code: RegimeSetupStatus; label: string; nextStep: string | null; tone: string }>;
}

export interface ListReportingObligationsResponse {
  ok: boolean;
  entityId: string;
  obligations: ReportingObligation[];
  vocabulary: ReportingObligationsVocabulary;
}

/**
 * One value in the PATCH `obligations` map. A bare boolean is shorthand for
 * `{ enabled }` and only ever succeeds for a disable — enabling requires the
 * object form with `effectiveFrom` (EFFECTIVE_FROM_REQUIRED otherwise).
 */
export type ReportingObligationPatch =
  | boolean
  | {
      enabled: boolean;
      /** Required when enabled is true. YYYY-MM-DD. */
      effectiveFrom?: string;
      /**
       * Must be one the regime allows — SUBMISSION_MODE_NOT_ALLOWED otherwise. es_sii allows
       * all three and fr_ereporting allows 'batch_review' | 'batch_auto'; omitted on a first enable, the regime's default
       * ('batch_review') applies. A change never affects a batch that is already open.
       */
      submissionMode?: RegimeSubmissionMode;
    };

export interface UpdateReportingObligationsInput {
  obligations?: Partial<Record<RegimeCode, ReportingObligationPatch>>;
  /** Stamp the entity's tax-reporting confirmation, even when obligations is empty. */
  confirm?: boolean;
  /**
   * Disable es_sii even though a reporting batch still needs attention (bypasses the
   * 409 OBLIGATION_HAS_PENDING_BATCH). The batch is left completely untouched.
   */
  force?: boolean;
}

/**
 * 400 body when enabling fr_ereporting/es_sii for a country the entity has no current
 * registration in. `fixUrl` deep-links to the Registrations page for `country`.
 */
export interface RegistrationRequiredError {
  ok: false;
  code: 'REGISTRATION_REQUIRED';
  message: string;
  country: string;
  entityId: string;
  fixUrl: string;
}

/** 409 body when disabling es_sii while a batch is open / ready_for_review / overdue. */
export interface ObligationHasPendingBatchError {
  ok: false;
  code: 'OBLIGATION_HAS_PENDING_BATCH';
  error: string;
  message: string;
  batchIds: string[];
  reportByDates: (string | null)[];
  fixUrl: string;
}

/**
 * Body of POST /send (HTTP 200, stored REJECTED) when a caller-supplied supplier.taxId differs from the entity's
 * own registration for the resolved mandate's country (every regime). Omit supplier.taxId to
 * have the registered value applied automatically.
 */
export interface SupplierTaxIdMismatchError {
  ok: false;
  code: 'SUPPLIER_TAX_ID_MISMATCH';
  message: string;
  country: string;
  entityId: string;
  fixUrl: string;
  mandateCountry: string;
  registeredTaxId: string;
  suppliedTaxId: string;
}

export interface UpdateReportingObligationsResponse {
  ok: boolean;
  entityId: string;
  /** Regime code -> enabled, for every regime this request touched. */
  obligations: Record<string, boolean>;
  /** Present only when a non-blocking warning applies — today only SII_EXEMPTS_VERIFACTU. */
  warnings?: Array<{ code: 'SII_EXEMPTS_VERIFACTU' | string; message: string }>;
}

// ── Spain SII reporting batches ──────────────────────────────────────────────

export type ReportingBatchStatus = 'open' | 'closed' | 'ready_for_review' | 'submitted' | 'filed';
export type ReportingBatchSubmissionMode = 'batch_auto' | 'batch_review';
export type SiiBook = 'issued' | 'received';
/** AEAT per-record estado, PENDING before submission, or EXCLUDED for a record moved out of this batch. */
export type ReportingBatchRecordState = 'PENDING' | 'Correcto' | 'AceptadoConErrores' | 'Incorrecto' | 'EXCLUDED';

export interface ReportingBatch {
  /** Batch UUID — the path parameter for getReportingBatch/confirm/exclude. */
  id: string;
  /** Human-readable batch key — the `batchId` POST /send returns and the reporting_batch.* webhooks carry. */
  batchId: string;
  entityId: string;
  country: string;
  obligation: string;
  book: SiiBook | null;
  status: ReportingBatchStatus;
  statusLabel: string;
  /** Fixed for the life of the batch — a later obligation change applies from the next batch. */
  submissionMode: ReportingBatchSubmissionMode | string | null;
  submissionModeLabel: string | null;
  periodStart: string | null;
  /** The batch's filing deadline — same value as reportBy. */
  periodEnd: string | null;
  /** Earliest AEAT report-by date across the batch's records. */
  reportBy: string | null;
  /** Server-computed "N Spanish business day(s) overdue"; null when not overdue. */
  overdueLabel: string | null;
  recordCount: number;
  submittedLate: boolean;
  closedAt: string | null;
  submittedAt: string | null;
  filedAt: string | null;
  readyAt: string | null;
  createdAt: string;
}

export interface ReportingBatchRecordWarning {
  ruleCode: string;
  fieldPath: string;
  errorCode: string;
  suggestedAction: string;
  checkFamily: string;
  legalBasisTag: string;
  fixUrl: string | null;
  createdAt: string;
}

export interface ReportingBatchRecord {
  /** Mandate transaction id — the `transactionId` for excludeFromReportingBatch. */
  id: string;
  /** Invoice record id (getInvoice), when linked. */
  recordId: string | null;
  invoiceNumber: string | null;
  counterpartyNif: string | null;
  /** AEAT TipoFactura (F1, F2, R1–R5, …). */
  tipo: string | null;
  tipoLabel: string | null;
  book: SiiBook | null;
  base: number | null;
  cuota: number | null;
  classification: { code: string | null; label: string | null };
  warnings: ReportingBatchRecordWarning[];
  reportBy: string | null;
  isLate: boolean;
  isRectification: boolean;
  overdueLabel: string | null;
  aeatOutcome: { estado: ReportingBatchRecordState | string; code: string | null; text: string | null };
  excludedBy: { reason: string; actor: string | null; at: string; movedToPeriodId: string | null } | null;
}

export interface ReportingBatchDetail extends ReportingBatch {
  reviewedBy: string | null;
  reviewedAt: string | null;
  /** Optimistic-concurrency token — echo it on confirmReportingBatch (409 BATCH_STALE otherwise). */
  snapshotVersion: number;
  snapshotHash: string | null;
  records: ReportingBatchRecord[];
}

export interface ReportingBatchVocabulary {
  periodStatuses: Record<string, { label: string; description: string }>;
  recordStates: Record<string, { label: string; description: string }>;
  submissionModes: Array<{ code: ReportingBatchSubmissionMode; label: string }>;
  books: Record<string, string>;
  tipoFactura: Record<string, string>;
  claveRegimen: { issued: Record<string, string>; received: Record<string, string> };
}

export interface ListReportingBatchesParams {
  status?: ReportingBatchStatus;
  /** Organisation-scoped keys only; must be a UUID (400 otherwise). */
  entityId?: string;
  page?: number;
  /** 1–200, default 50. */
  limit?: number;
}

export interface ListReportingBatchesResponse {
  ok: true;
  batches: ReportingBatch[];
  pagination: { total: number; page: number; limit: number; pages: number; hasNext: boolean; hasPrev: boolean };
  vocabulary: ReportingBatchVocabulary;
}

export interface GetReportingBatchResponse {
  ok: true;
  batch: ReportingBatchDetail;
  vocabulary: ReportingBatchVocabulary;
}

export interface ConfirmReportingBatchInput {
  /** The batch's CURRENT snapshotVersion from getReportingBatch(). */
  snapshotVersion: number;
}

export interface ConfirmReportingBatchResponse {
  ok: true;
  /** Present and true when the batch had already been confirmed — idempotent no-op. */
  alreadyConfirmed?: true;
  batch: { id: string; status: ReportingBatchStatus; enqueued?: boolean };
}

export interface ExcludeFromReportingBatchInput {
  /** A `records[].id` from getReportingBatch(). */
  transactionId: string;
  /** Required, non-empty — written to the audit trail. */
  reason: string;
}

export interface ExcludeFromReportingBatchResponse {
  ok: true;
  /** The batch the record now belongs to. */
  movedToPeriodId: string;
  /** The SOURCE batch's recomputed report-by deadline. */
  reportBy: string | null;
}

export interface RunReportingBatchSweepInput {
  /** YYYY-MM-DD; defaults to the entity's earliest open batch report-by date. */
  today?: string;
  /** YYYY-MM-DD Europe/Madrid clock; defaults the same way as today. */
  madridToday?: string;
}

export interface RunReportingBatchSweepResponse {
  ok: true;
  today: string | null;
  madridToday: string | null;
  closeSweep: Record<string, unknown>;
  scheduler: Record<string, unknown>;
  batchNotify: Record<string, unknown>;
}

// ── Spain SII block 3: amend (A1) / cancel (Baja) / Consulta reconciliation ─

/**
 * Identical shape to SubmitInvoiceInput (the full corrected invoice) — an amendment
 * corrects CONTENT of an already-registered registro, so `invoiceNumber`/`issueDate`
 * must exactly match the original registro; it is never a rectificativa and never
 * changes the invoice number.
 */
export type AmendReportInput = SubmitInvoiceInput;

export interface AmendReportResponse {
  ok: true;
  /** The SAME record id as the original A0 — an amendment never creates a new record. */
  id: string;
  operation: 'A1';
  /** The new AEAT communication ledger row id — distinct per attempt, so a full A0→A1→A1 history is always reconstructible. */
  communicationId: string;
  /** The communication's own lifecycle state (e.g. PENDING until AEAT's real answer comes back). */
  state: string;
  /** true only when this response is a same-idempotency-key replay of an already-recorded attempt, not a fresh one. */
  idempotentReplay?: boolean;
}

export interface CancelReportInput {
  /** Optional free text (<=100 chars) — recorded for audit, never sent to AEAT (Baja's own envelope is identity-only). */
  reason?: string;
}

/** POST /v1/invoices/{id}/cancel-report's 200 — either a fresh Baja was filed, or the invoice was already cancelled (idempotent no-op, no error). */
export type CancelReportResponse =
  | { ok: true; id: string; operation: 'BAJA'; communicationId: string; state: string; idempotentReplay?: boolean }
  | { ok: true; id: string; cancelled: true; cancelledAt: string };

/** The invoice actions listed in `availableActions` on GET /v1/invoices/{id}. `use_master_data` is present when a customer record holds a different tax number than the one sent; `rerun` when the invoice was never sent to an authority or network and can be re-checked against the current rules. */
export type InvoiceAvailableAction = 'use_master_data' | 'rerun' | (string & {});

export interface RetryWithMasterDataInput {
  /** Check the retry without sending anything: answers with the one field change that would be made. */
  dryRun?: boolean;
  /** Hosted MCP only: the token a dry run returned. Not needed on the public API. */
  confirmationToken?: string;
}

/** The one field changed by a master-data retry: always `customer.taxId`. */
export interface MasterDataRetryChange {
  field: 'customer.taxId';
  before: string | null;
  after: string;
}

/** POST /v1/invoices/{id}/retry-with-master-data's 200 (completed) or 202 (re-sent, still processing). */
export interface RetryWithMasterDataResult {
  ok: true;
  /** The NEW invoice. */
  invoiceId: string;
  /** The refused invoice that was retried. */
  previousInvoiceId: string;
  status: string;
  clearanceStatus: string;
  changes: MasterDataRetryChange[];
  completed: boolean;
}

/** The 200 answer to a dryRun: nothing was sent. */
export interface RetryWithMasterDataPreview {
  ok: true;
  wouldSubmit: { operation: 'use_master_data'; invoiceId: string };
  changes: MasterDataRetryChange[];
}

export interface RerunInvoiceInput {
  /** Check the re-run without changing anything. */
  dryRun?: boolean;
  /** Hosted MCP only: the token a dry run returned. Not needed on the public API. */
  confirmationToken?: string;
}

/** POST /v1/invoices/{id}/rerun's 200 (finished) or 202 (accepted, still processing). The invoice id does not change. */
export interface RerunInvoiceResult {
  ok: true;
  invoiceId: string;
  status: string;
  clearanceStatus: string;
  previousClearanceStatus: string;
  completed: boolean;
}

/** Which invoices a bulk re-run covers when you do not list ids: the same filters as the invoice list. */
export interface RerunInvoicesFilter {
  status?: string;
  reason?: string;
  /** The error code recorded on the invoice. */
  errorCode?: string;
  country?: string;
  mandate?: string;
  search?: string;
}

/** POST /v1/invoices/rerun: send `ids` or a `filter`, not both. A large selection is worked through in chunks: pass back the `nextCursor` of one answer as `cursor` until it is null. */
export interface RerunInvoicesInput {
  ids?: string[];
  filter?: RerunInvoicesFilter;
  /** Check the request without changing anything: answers with how many would be re-run and why others would be skipped. */
  dryRun?: boolean;
  /** Hosted MCP only: the token a dry run returned. Not needed on the public API. */
  confirmationToken?: string;
  /** Continue a large selection: the `nextCursor` of the previous answer, passed back unchanged (an opaque string). */
  cursor?: string;
  /** Invoices handled per request (default 10, at most 50). It only bounds one request; the whole selection is always handled by following `nextCursor`. */
  batchSize?: number;
}

/** One invoice in a bulk re-run answer. `outcome` is `rerun` (with the new `status`), `skipped` (not eligible: `code` and plain `message` say why) or `failed` (try again later). */
export interface RerunInvoicesResultItem {
  invoiceId: string;
  /** The invoice's own number; null when the id was not found or the invoice has no number. */
  invoiceNumber: string | null;
  ok: boolean;
  outcome: 'rerun' | 'skipped' | 'failed';
  status?: string;
  clearanceStatus?: string;
  previousClearanceStatus?: string;
  completed?: boolean;
  code?: string;
  message?: string;
}

export interface RerunInvoicesSummary {
  requested: number;
  rerun: number;
  skipped: number;
  failed: number;
}

/** POST /v1/invoices/rerun's answer for one request. Send the same request again with `cursor: nextCursor` until `done` is true. */
export interface RerunInvoicesResult {
  ok: true;
  results: RerunInvoicesResultItem[];
  summary: RerunInvoicesSummary;
  done: boolean;
  nextCursor: string | null;
  /** How many invoices of the selection are still to be handled. */
  remaining: number;
}

/** The 200 answer to a dryRun of a bulk re-run: nothing was changed. `matched` is how many invoices the selection would re-run (for a filter, only never-sent invoices count). */
export interface RerunInvoicesPreview {
  ok: true;
  wouldSubmit: { operation: 'rerun_bulk'; matched: number };
  matched: number;
}

/** The 200 answer to a dryRun: nothing was changed. */
export interface RerunInvoicePreview {
  ok: true;
  wouldSubmit: { operation: 'rerun'; invoiceId: string };
  currentClearanceStatus: string;
}

/** Optional free-text reason (up to 1000 characters), stored with who voided the invoice and when. */
export interface VoidInvoiceInput {
  reason?: string;
}

export interface VoidInvoicesInput {
  /** 1 to 500 invoice ids. */
  ids: string[];
  reason?: string;
}

/** The stored status a void writes. A voided invoice reads as `status: 'SKIPPED'`, `reason: 'MERCHANT_VOIDED'` on the invoice status model; the old DISCARDED reads as VOIDED. */
export type VoidedStatus = 'VOIDED';

/** POST /v1/invoices/{id}/void's 200. Voiding twice answers the same shape with `result: 'already_voided'`. */
export interface VoidInvoiceResponse {
  ok: true;
  id: string;
  result: 'voided' | 'already_voided';
  status: VoidedStatus;
  voidedAt: string | null;
  voidedBy: string | null;
  voidReason: string | null;
}

/** An invoice that was voided (or already was) in a bulk, upload-batch or reporting-batch void. */
export interface VoidItemVoided {
  id: string;
  result: 'voided' | 'already_voided';
  status: VoidedStatus;
  voidedAt: string | null;
  voidedBy: string | null;
  voidReason: string | null;
}

/**
 * An invoice that could not be voided; it never stops the others. `code` is CANNOT_VOID_<STATUS> (already transmitted, for
 * example CANNOT_VOID_COMPLETED), BATCH_LOCKED or BATCH_ALREADY_SUBMITTED (its reporting batch is confirmed or submitted),
 * or NOT_FOUND. `status` is the invoice's current stored status when known.
 */
export interface VoidItemSkipped {
  id: string;
  result: 'skipped';
  code: string;
  reason: string;
  status?: string;
}

export type VoidItem = VoidItemVoided | VoidItemSkipped;

/** POST /v1/invoices/void's 200: always 200, with one item per id. */
export interface VoidInvoicesResponse {
  ok: true;
  voided: number;
  alreadyVoided: number;
  skipped: number;
  items: VoidItem[];
}

/** POST /v1/send/bulk/{batchId}/void's and POST /v1/reporting-batches/{id}/void's 200. */
export interface VoidBatchResponse extends VoidInvoicesResponse {
  batchId: string;
  /** Upload batches only: invoices of a batch still awaiting review that were discarded first (same as discarding the upload). */
  discardedInvoices?: number;
}

export interface SiiAuthorityView {
  ranAt: string;
  /** The sandbox tier this run executed under — mock/prewww1/prod. */
  tier: string;
  /** Count of registros AEAT's own Consulta returned for this (book, ejercicio, periodo). */
  aeatCount: number;
  /** Count of this platform's own locally-registered registros for the same scope. */
  localCount: number;
  /** Count where AEAT's own state (including an Anulada observed via Consulta) was adopted locally. */
  adopted: number;
  /** Count registered locally as accepted but absent from AEAT's own Consulta response — a platform-fault alert condition, never silently ignored. */
  missingAtAeat: number;
  /** Count where AEAT's own estado disagrees with what this platform has stored. */
  mismatchedEstado: number;
  /** Number of Consulta result pages the sweep paged through. */
  pageCount: number;
  /** Non-null only when the run itself failed partway through. */
  error: string | null;
}

export interface SiiReconciliationRun extends SiiAuthorityView {
  id: string;
  entityId: string;
  book: SiiBook;
  /** 4-digit year. */
  ejercicio: string;
  /** 2-digit month. */
  periodo: string;
}

export interface GetSiiReconciliationSummaryResponse {
  ok: true;
  /** Null only when the Consulta sweep has never run for this entity. */
  id: string | null;
  authorityView: {
    status: 'never_checked' | 'matched' | 'mismatch';
    lastCheckedAt: string | null;
    matchedCount: number;
    mismatchCount: number;
  };
}

export interface GetSiiReconciliationResponse {
  ok: true;
  run: SiiReconciliationRun;
  /** The SAME run's counters restructured under a name that reads as authority-observed fact — "what AEAT's own Consulta showed us". */
  authorityView: SiiAuthorityView;
}

// ── Data Query Tool ──────────────────────────────────────────────────────────

export type QueryDataset = 'einvoicing_records' | 'tax_calculations' | 'tax_calculation_line_items';

export type QueryFilterOperator = 'eq' | 'ne' | 'gt' | 'lt' | 'between' | 'in' | 'contains' | 'isNull';

export interface QueryFilter {
  field: string;
  operator: QueryFilterOperator;
  /** Required for every operator except 'in' and 'between' (which use `values`) and 'isNull' (optional boolean). */
  value?: string | number | boolean;
  /** Valid with operator 'in' (a list) and 'between' ([min, max]). */
  values?: Array<string | number | boolean>;
}

export interface QueryRequestParams {
  dataset: QueryDataset;
  filters?: QueryFilter[];
  /** Allowlisted field names to return per row. Omit for the dataset's default column set. */
  columns?: string[];
  /** Rows per page. Default 25, max 100. */
  limit?: number;
  /** Inclusive lower bound on the dataset's canonical timestamp field (ISO date or datetime). */
  from?: string;
  /** Inclusive upper bound on the dataset's canonical timestamp field (ISO date or datetime). */
  to?: string;
  /** Opaque keyset cursor from a previous response's nextCursor. */
  cursor?: string;
}

export interface QueryResponse {
  ok: true;
  rows: Array<Record<string, unknown>>;
  hasMore: boolean;
  nextCursor: string | null;
  asOf: string;
}

export interface QueryFieldDefinition {
  field: string;
  type: string;
  operators: QueryFilterOperator[];
  /** Allowed values with their labels. Absent in compact mode on an enum of more than 25 values (see enumCount). */
  enumValues?: Array<{ code: string; label: string }>;
  /** Compact mode only: size of the omitted enum list. */
  enumCount?: number;
  /** Compact mode only: the first few codes of the omitted list. */
  enumSample?: string[];
  /** Compact mode only: how to fetch the complete list (pass `dataset` and `field`). */
  valuesHint?: string;
  indexed: boolean;
  computed?: boolean;
  sortable?: boolean;
  currencySemantics?: string;
}

export interface QueryFieldsParams {
  /** Return this dataset only. */
  dataset?: QueryDataset;
  /** Reference enums of more than 25 values (countries, tax codes) as enumCount / enumSample instead of inlining them. */
  compact?: boolean;
  /** With `dataset`: return only this field, with its complete enum list. */
  field?: string;
}

export interface QueryDatasetSchema {
  dataset: QueryDataset;
  timestampField: string;
  limits: { defaultPageSize: number; maxPageSize: number; maxSpanDays: number };
  dateSemantics: { field: string; timezone: string; description: string };
  fields: QueryFieldDefinition[];
  defaultColumns: string[];
}

export interface QueryFieldsResponse {
  schemaVersion: string;
  /** Present (true) only on a compact response. */
  compact?: boolean;
  /** Every dataset, or only the one asked for with `dataset`. */
  datasets: Partial<Record<QueryDataset, QueryDatasetSchema>>;
}

export type ClientTaxCodeDirection = 'sale' | 'purchase';

// A client tax code maps your own ERP tax code (e.g. a SAP two-digit code)
// to the Tax Decision it represents. The EN16931 taxCode and rate are always
// computed live from the fields below — never stored or caller-supplied.
export type ClientTaxCodeMovement = 'local' | 'intra_community' | 'export' | 'distance_sale' | 'import' | 'own_goods_movement';
export type ClientTaxCodeTaxability = 'taxable' | 'exempt' | 'out_of_scope';
export type ClientTaxCodeCustomerType = 'b2b' | 'b2c';
export type ClientTaxCodeSupplyType = 'goods' | 'digital_service' | 'general_service';
export type ClientTaxCodeRateBand = 'standard' | 'middle' | 'reduced' | 'super_reduced' | 'special' | 'zero';
export type ClientTaxCodeFilingTag =
  | 'cash_accounting_settled' | 'cash_accounting_unsettled' | 'split_payment' | 'statement_of_intent'
  | 'withholding' | 'bad_debt_adjustment' | 'triangular_party_b' | 'triangular_party_c';
/** Purchase-side input-tax recoverability only. 'restricted' is the only value where recoverablePercentage carries real data — 'full'/'blocked' already imply 100/0. */
export type ClientTaxCodeRecoverabilityType = 'full' | 'blocked' | 'restricted';

export interface ClientTaxCode {
  id: string;
  entityId: string;
  /** Your own ERP tax code, e.g. "A1". Unique per entity. */
  code: string;
  /** 2- or 3-letter ISO country code. */
  country: string;
  /** Sub-national scope (e.g. a US state), or null for a country-wide code. */
  region: string | null;
  movement: ClientTaxCodeMovement;
  taxability: ClientTaxCodeTaxability;
  /** Null means this code applies to either b2b or b2c. */
  customerType: ClientTaxCodeCustomerType | null;
  supplyType: ClientTaxCodeSupplyType;
  /** Only meaningful when taxability=taxable and the movement/reverseCharge combination doesn't already fix the EN16931 code. */
  rateBand: ClientTaxCodeRateBand | null;
  reverseCharge: boolean;
  useTaxSelfAssessed: boolean;
  /** Pure metadata for a future Taxsure integration — never consumed by any computation. */
  filingTag: ClientTaxCodeFilingTag | null;
  /** Optional scope. null (default) means the code applies to both sale and purchase. */
  direction: ClientTaxCodeDirection | null;
  /** Purchase-side input-tax recoverability only. null for a sale code, or a purchase code with no recoverability position yet. */
  recoverabilityType: ClientTaxCodeRecoverabilityType | null;
  /** Decimal-fraction-free percentage (50 = 50%), set only when recoverabilityType="restricted". null otherwise. */
  recoverablePercentage: number | null;
  /** Free-text reason code for an exempt/out-of-scope row — pure metadata, never validated against an enum. Max 30 characters. */
  exemptionReasonCode: string | null;
  /** EN16931 tax category code: S, AA, AB, AC, AE, K, G, E, O, or Z. Response-only, computed live from the fields above — never a stored or caller-supplied value. */
  taxCode: string;
  /**
   * Response-only, computed live from country + the derived taxCode (and,
   * for a US row, the region's own state sales tax rate) — never a stored or
   * caller-supplied value. Decimal fraction (0.19 = 19%). null when the rate
   * can't currently be determined.
   */
  rate: number | null;
  description: string | null;
  /** Free-text exemption wording, only meaningful for an exempt/out-of-scope/reverse-charge code — passed through verbatim onto every invoice using this code. Never derived or auto-generated. */
  invoiceReferenceText: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateClientTaxCodeInput {
  code: string;
  country: string;
  region?: string;
  movement: ClientTaxCodeMovement;
  taxability: ClientTaxCodeTaxability;
  /** Omit for a code that applies to either b2b or b2c. */
  customerType?: ClientTaxCodeCustomerType;
  supplyType: ClientTaxCodeSupplyType;
  /** Required when taxability=taxable and the movement/reverseCharge combination doesn't already fix the EN16931 code. */
  rateBand?: ClientTaxCodeRateBand;
  /** Defaults to false. Independent of movement. */
  reverseCharge?: boolean;
  /** Defaults to false. */
  useTaxSelfAssessed?: boolean;
  filingTag?: ClientTaxCodeFilingTag;
  direction?: ClientTaxCodeDirection;
  /** Purchase-side input-tax recoverability only. Omit for a sale code, or a purchase code with no recoverability position yet. */
  recoverabilityType?: ClientTaxCodeRecoverabilityType;
  /** Required (and only meaningful) when recoverabilityType="restricted" — a percentage strictly between 0 and 100 (0 and 100 are already "blocked"/"full"). */
  recoverablePercentage?: number;
  /** Free-text reason code for an exempt/out-of-scope row — pure metadata, never validated against an enum. Max 30 characters. */
  exemptionReasonCode?: string;
  description?: string;
  /** Only meaningful for an exempt/out-of-scope/reverse-charge code — passed through verbatim onto every invoice using this code. Never derived or auto-generated. */
  invoiceReferenceText?: string;
  /** Required for account-scoped keys; omit for entity-scoped keys. */
  entityId?: string;
}

/** Any subset of CreateClientTaxCodeInput's fields (minus entityId) — omitted fields keep their current value. */
export type UpdateClientTaxCodeInput = Partial<Omit<CreateClientTaxCodeInput, 'entityId'>>;

export interface DuplicateTreatmentWarning {
  code: 'DUPLICATE_TREATMENT';
  message: string;
  conflictingCodeId: string;
  conflictingCode: string;
}

export interface ListClientTaxCodesResponse {
  ok: boolean;
  clientTaxCodes: ClientTaxCode[];
}

// ── GET /v1/tax/codes — canonical tax-code catalogue ────────────────────────
// Every tax-code row this platform knows about (Clearvo's own system_enum/
// fact content) plus this caller's own client_tax_codes rows, folded into
// one shape (vocabulary='client'). Use to validate a clientTaxCode/
// taxTreatment value before calling submitInvoice, or to build a picker.

export type TaxCodeVocabulary = 'system_enum' | 'fact' | 'client' | 'tax_calc';

export interface ListTaxCodesParams {
  /** Substring match against `code`, case-insensitive. */
  code?: string;
  /** Omit to list every vocabulary. */
  vocabulary?: TaxCodeVocabulary;
  /** ISO 3166-1 alpha-2 — narrows to this country's rows. */
  country?: string;
  /** e.g. 'xero' — narrows to one connector's system_enum rows; never matches a client row. */
  sourceSystem?: string;
  /** YYYY-MM-DD — resolves each row's live rate as of this date. Defaults to now. */
  date?: string;
  entityId?: string;
}

export interface CanonicalTaxCodeRow {
  id: string;
  vocabulary: TaxCodeVocabulary;
  country: string;
  region: string | null;
  sourceSystem: string | null;
  code: string;
  movement: string;
  taxability: string;
  customerType: string | null;
  supplyType: string;
  rateBand: string | null;
  reverseCharge: boolean;
  label: string | null;
  description: string | null;
  /** Live-resolved rate as a percent (23 = 23%) — null when this platform can't currently price this row's jurisdiction/date. */
  ratePercent: number | null;
  outputPerFormat: Array<{
    format: 'PEPPOL' | 'IT' | 'PL';
    category: string | null;
    exemptionReasonCode: string | null;
    hold: boolean;
  }> | null;
}

export interface ListTaxCodesResponse {
  ok: boolean;
  codes: CanonicalTaxCodeRow[];
}

export interface ClientTaxCodeResponse {
  ok: boolean;
  clientTaxCode: ClientTaxCode;
  /** Present only when another code for this entity already maps to the identical treatment — the write still succeeds. */
  warning?: DuplicateTreatmentWarning;
}

// ── GET /v1/tax/client-codes/options — valid field combinations for building/
// filtering a Client Tax Code form. Call before createClientTaxCode/
// updateClientTaxCode rather than guessing an enum value — the same source
// of truth the dashboard's own form uses.

export interface GetClientTaxCodeOptionsParams {
  /** 2- or 3-letter ISO code, e.g. "DE". Omit to get the unfiltered global option set. */
  country?: string;
  /** Sub-country scope (e.g. a US state) — refines rateBands' resolved rate percentages. Only meaningful alongside country. */
  region?: string;
  /** Further narrows movements to sale- or purchase-relevant values. */
  direction?: ClientTaxCodeDirection;
  entityId?: string;
}

export interface ClientTaxCodeOptionsResponse {
  ok: boolean;
  countries: string[];
  movements: Array<{ value: ClientTaxCodeMovement; label: string; valid: boolean }>;
  supplyTypes: Array<{ value: ClientTaxCodeSupplyType; label: string }>;
  rateBands: Array<{ value: ClientTaxCodeRateBand; label: string; valid: boolean; rate: number | null }> | null;
  regionRequired: boolean | null;
  /** Selectable sub-country regions when the country offers a fixed list (e.g. ES -> Canary Islands); null otherwise. */
  regionOptions: Array<{ value: string; label: string }> | null;
  /** Label for the empty choice when regionOptions is offered (e.g. ES -> mainland); null otherwise. */
  regionNoneLabel: string | null;
  reverseChargeRelevant: boolean | null;
  useTaxSelfAssessedRelevant: boolean | null;
  zeroRatedGuidance: string | null;
}

// ── GET /v1/tax/client-codes/exemption-reasons — candidate exemptionReasonCode
// values for an in-progress (not yet saved) client tax code.

export interface GetClientTaxCodeExemptionReasonOptionsParams {
  country?: string;
  movement?: ClientTaxCodeMovement;
  taxability?: ClientTaxCodeTaxability;
  reverseCharge?: boolean;
  supplyType?: ClientTaxCodeSupplyType;
  customerType?: ClientTaxCodeCustomerType;
  rateBand?: ClientTaxCodeRateBand;
  direction?: ClientTaxCodeDirection;
  entityId?: string;
}

export interface ClientTaxCodeExemptionReasonOptionsResponse {
  ok: boolean;
  reasons: Array<{
    code: string;
    text: string;
    /** Every output format (PEPPOL/IT/PL) that would emit this exact code for this decision — deduped by code, not repeated once per format. */
    formats: string[];
  }>;
}

// ── GET /v1/mandate-transactions — consolidated cross-jurisdiction
// transaction view. One row per resolved (or in-progress) mandate decision,
// whatever mechanism it resolved to (per-document e-invoicing clearance, an
// aggregate accumulate-then-flush e-report, or no mandate at all).

export type MandateTransactionStateFilter =
  | 'PENDING' | 'RESOLVED' | 'NEEDS_INFO' | 'HELD_UNKNOWN_MANDATE' | 'OBLIGATION_DISABLED'
  | 'HELD_UNMAPPED_DECISION' | 'RECEIVED'
  | 'HELD'
  | 'OPEN' | 'ACCUMULATED-OPEN-PERIOD'
  | 'CLOSED' | 'SUBMITTED' | 'FILED'
  | 'CLEARED';

export interface ListMandateTransactionsParams {
  /** Every row a specific bulk upload (sync or async) produced. NULL for a row from a single-document submitInvoice, so this filter naturally excludes those. */
  uploadBatchId?: string;
  /** Case-insensitive. See MandateTransactionStateFilter for the full vocabulary, including the HELD/OPEN/CLOSED aliases. */
  state?: MandateTransactionStateFilter;
  /** Exact match against the resolved Compliance Mandate, e.g. "FR_EINVOICING", "FR_EREPORTING", "ES_SII", "NONE". */
  mandate?: string;
  /** Exact match against the reporting period key, e.g. "2026-09-D1" for a France décade. */
  period?: string;
  /** ISO-3166-1 alpha-2, exact match, case-insensitive. */
  country?: string;
  /** YYYY-MM-DD — issue_date >= this date. */
  from?: string;
  /** YYYY-MM-DD — issue_date <= this date. */
  to?: string;
  page?: number;
  limit?: number;
  entityId?: string;
}

export type MandateTransactionTerminalArtifact =
  | { type: 'einvoice'; einvoicingRecordId: string; status: InvoiceStatus; stage: InvoiceStage | null; reason: InvoiceReason; statusLabel: string; terminal: boolean; referenceId: string | null; ksefNumber: string | null; clearedAt: string | null; rejectedAt: string | null }
  | { type: 'period'; periodId: string; periodKey: string; periodStatus: string; closedAt: string | null; submittedAt: string | null; filedAt: string | null }
  | { type: 'recorded_only' }
  | null;

export interface MandateTransaction {
  id: string;
  entityId: string;
  country: string;
  sourceChannel: string;
  idempotencyKey: string;
  state: string;
  issueDate: string | null;
  taxPointDate: string | null;
  paymentDate: string | null;
  currency: string | null;
  totalNet: number | null;
  totalTax: number | null;
  totalGross: number | null;
  payableAmount: number | null;
  supplierTaxId: string | null;
  customerTaxId: string | null;
  isLate: boolean;
  isRectification: boolean;
  rectifiesTransactionId: string | null;
  dispatchedAt: string | null;
  createdAt: string;
  updatedAt: string;
  mandate: string | null;
  mandateClass: string | null;
  /** Free-text reason this row is held or needs info — e.g. HELD_UNMAPPED_TAX_CODE's message naming the missing client tax code. Null for a row that was never held. */
  holdReason: string | null;
  /** Who must act to clear a held/needs-info row: 'platform' (an engineering/config gap) or 'customer' (a data gap only the merchant can fill, e.g. createClientTaxCode). Null for a row that was never held. */
  actionOwner: string | null;
  reportByDate: string | null;
  provenance: {
    matchedRuleId: string | null;
    matchedRuleVersion: string | null;
    resolvedAt: string | null;
    matchedRule: { country: string; movement: string | null; customerType: string | null; description: string | null } | null;
  };
  period: {
    id: string;
    periodKey: string;
    periodStart: string | null;
    periodEnd: string | null;
    status: string;
    closedAt: string | null;
    submittedAt: string | null;
    filedAt: string | null;
    latestSubmissionAttempt: { status: string; receiptReference: string | null; error: string | null; createdAt: string | null } | null;
  } | null;
  terminalArtifact: MandateTransactionTerminalArtifact;
}

export interface ListMandateTransactionsResponse {
  transactions: MandateTransaction[];
  pagination: { total: number; page: number; limit: number; pages: number; hasNext: boolean; hasPrev: boolean };
}

// ── Bulk CSV ingestion (POST /v1/send/bulk, GET /v1/send/bulk/{batchId},
// GET /v1/send/bulk/{batchId}/errors) ───────────────────────────────────────
// The public API used to split sync/async across two endpoints (/send/bulk vs
// /send/bulk-async); that split was folded into one door 2026-09-18
// (unify-bulk-send-endpoint) — the server decides the real transport by
// request size regardless of which SDK method is called.

export type BulkUploadBatchStatus = 'UPLOADED' | 'VALIDATING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
export type BulkSendRowOutcome = 'ACCEPTED' | 'ACCUMULATED' | 'NEEDS_INFO' | 'HELD' | 'NO_OBLIGATION' | 'SKIPPED_DUPLICATE' | 'ERRORED';

export interface BulkSendRow {
  rowNumber: number;
  outcome: BulkSendRowOutcome;
  invoiceNumber?: string;
  sourceReference?: string | null;
  /** The transaction's Clearvo id when it reached dispatch. */
  recordId?: string;
  mandate?: string | null;
  status?: InvoiceStatus | null;
  reason?: InvoiceReason | null;
  /** The idempotency key this row was dispatched under — present whenever the row passed structural validation, regardless of outcome. */
  idempotencyKey?: string;
  /** The row's own `country` CSV column — present under the same conditions as idempotencyKey. */
  country?: string;
  /** Set when outcome is ERRORED (or a per-row structural validation failure). */
  errorCode?: string;
  errorMessage?: string;
  /** Per-field detail for a rejection carrying one (validation-rules or a country-specific schema validator) — the field-level reasons behind a generic top-level errorMessage. */
  errorDetails?: Array<{ field?: string; message: string }>;
  /** Present only for a HELD outcome — why the row is held and who must act. */
  holdReason?: string | null;
  actionOwner?: string | null;
}

export interface BulkSendSummary {
  total: number;
  /** Rows that cleared (or are pending clearance) under a per-document mandate. */
  accepted: number;
  /** Rows folded into an aggregate reporting period. */
  accumulated: number;
  needsInfo: number;
  skippedDuplicate: number;
  held: number;
  noObligation: number;
  errored: number;
}

/** Present (non-null) only when the file had more data rows than the synchronous 500-row cap — the excess rows were hashed off, UNMODIFIED, to a brand-new async batch rather than discarded. */
export interface BulkSendContinuation {
  /** Rows past the first 500 that were handed off, never reflected in `rows`/`summary`. */
  rowCount: number;
  /** Present when the hand-off succeeded — poll getBulkUploadStatus(batchId). */
  batchId?: string;
  status?: string;
  /** Present when the hand-off itself failed — these rows were NEVER queued; resubmit them (a fresh call with only the unprocessed rows — already-completed ones dedupe safely by content). */
  error?: { code: string; message: string };
}

export interface SubmitInvoicesBulkInput {
  /** The raw CSV text (not base64) — header row plus up to 500 data rows for the synchronous transport. */
  csvContent: string;
  /** Required for account-scoped keys; omit for entity-scoped keys. */
  entityId?: string;
}

export interface SubmitInvoicesBulkAsyncInput {
  /** The raw CSV text (not base64) — no row-count ceiling enforced client-side (the route itself bounds total upload size). */
  csvContent: string;
  /** Optional filename to record against the batch. Ignored if the file ends up processed synchronously. */
  filename?: string;
  entityId?: string;
}

/** Returned when the upload was processed synchronously in-request (the whole file fit under the 500-row/25MB cap). */
export interface SubmitInvoicesBulkResponse {
  ok: boolean;
  summary: BulkSendSummary;
  rows: BulkSendRow[];
  continuation: BulkSendContinuation | null;
}

/** Returned by submitInvoicesBulkAsync when the file was queued rather than processed synchronously. status is 'UPLOADED' for a freshly-queued batch; on a `duplicate: true` response it reflects whatever status the pre-existing matched batch is actually in (VALIDATING/COMPLETED/FAILED/CANCELLED), not necessarily 'UPLOADED'. */
export interface SubmitInvoicesBulkAsyncQueuedResponse {
  ok: boolean;
  batchId: string;
  status: BulkUploadBatchStatus;
  /** True means this exact file was already processed by an earlier call — nothing new was queued. */
  duplicate?: boolean;
}

export interface GetBulkUploadStatusResponse {
  batchId: string;
  status: BulkUploadBatchStatus;
  filename: string | null;
  uploadedBy: string | null;
  total: number;
  /** Same keys as the synchronous response's per-row `outcome` field. Zero for any outcome this batch had no rows land in. */
  outcomeCounts: Partial<Record<BulkSendRowOutcome, number>>;
  /** e.g. "4,102 added to a filing, 12 missing information, 3 errored" — always derived from outcomeCounts. */
  summary: string;
  outcomeLabels: Record<BulkSendRowOutcome, string>;
  createdAt: string;
  validatedAt: string | null;
  completedAt: string | null;
}

export interface BulkUploadStructuralErrorRow {
  rowNumber: number;
  errorCode: string;
  errorMessage: string | null;
  rawRow: Record<string, unknown>;
  createdAt: string;
}

export interface ListBulkUploadErrorsParams {
  /** Page number, 1-based (default 1). */
  page?: number;
  /** Results per page (default 50, max 200). */
  limit?: number;
  entityId?: string;
}

export interface ListBulkUploadErrorsResponse {
  batchId: string;
  status: BulkUploadBatchStatus;
  page: number;
  limit: number;
  total: number;
  errors: BulkUploadStructuralErrorRow[];
}

// ── Tax Calculation CSV bulk import (POST /v1/tax/calculate/import) ────────
// A dedicated, calc-only ingestion path — deliberately separate from
// submitInvoicesBulk*/getBulkUploadStatus above, which are e-invoicing
// methods. Always async. Every import is a FINAL calculation: there is no
// preview or confirm step — clean transactions are committed immediately and
// errored ones are reported, never committed. Poll getTaxCalculationImportStatus.

export type TaxCalcImportBatchStatus = 'UPLOADED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
/** COMMITTED = a final tax calculation was recorded; ERROR = nothing was committed for this transaction. */
export type TaxCalcImportOutcome = 'COMMITTED' | 'ERROR';

export interface ImportTaxCalculationsInput {
  /** The raw CSV text (not base64) — required columns transactionRef, transactionDate, currency, customerCountry, productName. One or more adjacent rows sharing the same transactionRef become one multi-line transaction. */
  csvContent: string;
  /** Optional filename to record against the batch. */
  filename?: string;
  entityId?: string;
}

/** Returned immediately — this call only lands the file and queues it; it never calculates anything in-request. */
export interface ImportTaxCalculationsResponse {
  ok: boolean;
  batchId: string;
  status: 'UPLOADED';
}

export interface TaxCalcImportBatch {
  id: string;
  entityId: string;
  accountId: string;
  uploadedBy: string | null;
  filename: string | null;
  status: TaxCalcImportBatchStatus;
  /** Ready-to-render label for `status`. */
  statusLabel: string;
  blobPath: string | null;
  contentHash: string | null;
  /** Transactions processed so far (final once status is COMPLETED). */
  total: number;
  committedCount: number;
  errorCount: number;
  structuralError: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface TaxCalcImportTransaction {
  id: string;
  batchId: string;
  entityId: string;
  transactionRef: string;
  rowStart: number;
  rowEnd: number;
  requestJson: unknown;
  outcome: TaxCalcImportOutcome;
  /** Ready-to-render label for `outcome`. */
  outcomeLabel: string;
  /** The committed calculation's id; null for ERROR rows. */
  calculationId: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  createdAt: string;
}

export interface GetTaxCalculationImportStatusParams {
  /** Page number for the transactions list, 1-based (default 1). */
  page?: number;
  /** Transactions per page (default 25, max 100). */
  limit?: number;
  /** Filter the transactions page to only this outcome. */
  status?: TaxCalcImportOutcome;
  entityId?: string;
}

export interface GetTaxCalculationImportStatusResponse {
  ok: boolean;
  batch: TaxCalcImportBatch;
  transactions: TaxCalcImportTransaction[];
  pagination: { total: number; page: number; limit: number; pages: number };
}

export interface TaxCalcImportErrorRow {
  transactionRef: string;
  rowStart: number;
  rowEnd: number;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface ListTaxCalculationImportErrorsResponse {
  ok: boolean;
  errors: TaxCalcImportErrorRow[];
}

// ── France platform credentials (POST/GET /v1/fr/credentials) ──────────────
// No secret is stored here — this is a status-visibility endpoint for the
// entity's own French VAT number (numéro de TVA intracommunautaire), not a
// per-entity credential like the other countries' set*Credentials calls.
// Status is reported per capability because the platform's connection to
// its interim France delivery partner is granted per capability, not
// all-or-nothing. Mirrors components.schemas.FrCapabilityPresentation and
// the POST/GET /fr/credentials response shape in clearvo-marketing's
// public/openapi.json — keep in sync by hand (this endpoint is out of scope
// for scripts/generate-from-openapi.mjs, which only covers the
// TaxTreatment tax-code-mapping contract and the invoice status model).

/** Per-capability outcome. `active` — the platform's own France connection is configured, this tax number is
 *  authorised for this capability, and the platform's France channel is the production gateway. `pending_activation`
 *  — any of those is not yet true; nothing is needed from the caller unless contacted. `sandbox` — a sandbox API
 *  key; sandbox sends work now regardless of the production verdict either way. */
export type FrCapabilityStatus = 'active' | 'pending_activation' | 'sandbox';

/** Top-level rollup: the less-advanced of the two capabilities, or `not_registered` when the entity has no French
 *  tax number on file at all yet (GET only — POST always writes one). */
export type FrCredentialStatus = FrCapabilityStatus | 'not_registered';

export interface FrCapabilityPresentation {
  status: FrCapabilityStatus;
  /** Plain-language capability name, ready to render verbatim. */
  label: string;
  /** Ready-to-render, calm, partner-neutral one-liner for this capability. */
  message: string;
  /** Who owes the next step. Always 'platform' while pending; null once active. */
  actionOwner: 'platform' | null;
}

/** One field inside FrNextStep.body the caller must replace with a real value before sending —
 *  the platform has no way to determine it (it's a fact about the entity's own tax position, not
 *  something derivable from the registration itself). `options` is present only for a field with
 *  a closed set of valid values (currently only vatRegime). */
export interface FrNextStepRequiredInput {
  field: string;
  description: string;
  options?: readonly { value: string; label: string }[];
}

/** A static follow-on call this response documents, not one it performs itself — registering a French VAT number
 *  never flips a reporting obligation on its own. */
export interface FrNextStep {
  action: string;
  method: string;
  path: string;
  body: Record<string, unknown>;
  applicableTo: string;
  /** Fields inside `body` that are null placeholders, not real values — sending `body` verbatim
   *  will 400 (e.g. EFFECTIVE_FROM_REQUIRED); the caller must replace each one with a real fact
   *  about the entity before calling. Omitted when `body` needs no such replacement. */
  requiredInputs?: FrNextStepRequiredInput[];
}

export interface SetFrCredentialsInput {
  /** French VAT number. FR-prefixed, lowercase, spaced/punctuated, or the bare 11-character SIREN+key form are all
   *  accepted and normalised. Rejected as 400 INVALID_FORMAT if the shape, SIREN check digit, or key don't match. */
  taxNumber: string;
  /** Entity to configure. Required for account-scoped keys; omit for entity-scoped keys. */
  entityId?: string;
}

/** Where an entity's connection to our French e-invoicing partner stands. `pending_verification`: the customer has
 *  connected but the identity or company check is not finished. `needs_reconnect`: the authorisation lapsed or was
 *  withdrawn; create a new link. `failed`: the check was refused or the wrong company was connected (see `reason`). */
export type FrPlatformConnectState = 'not_connected' | 'pending_verification' | 'active' | 'needs_reconnect' | 'failed';

/** What a connect link asks the customer to enable. `receive` is for a customer that only receives invoices. */
export type FrPlatformCapability = 'send' | 'receive' | 'both';
export type FrPlatformReceiving = 'not_applicable' | 'unknown' | 'active' | 'pending' | 'not_active';

/** Mirrors components.schemas.FrPlatformConnection in clearvo-marketing's public/openapi.json. */
export interface FrPlatformConnection {
  state: FrPlatformConnectState;
  /** The company check. Null before the customer has connected. */
  companyVerification?: 'verified' | 'needs_review' | 'failed' | null;
  /** The identity check of the person who connected. Null before the customer has connected. */
  identityVerification?: 'verified' | 'needs_review' | 'failed' | 'not_verified' | null;
  /** What the link asked for; records the request, not proof the customer accepted receiving. */
  requestedCapability?: FrPlatformCapability | null;
  /** Whether the connected company can receive supplier invoices: `not_applicable` (requested for sending only),
   *  `unknown` (not checked yet), `active`, `pending` (registration in progress) or `not_active` (suppliers cannot
   *  reach the company). The customer manages the registration on the partner's page; Clearvo only reports it. */
  receiving?: FrPlatformReceiving;
  /** Present only when it helps: `not_configured`, `company_verification_failed`, `company_mismatch`
   *  (a different company was connected; nothing was stored) or `company_unreadable` (checked again automatically). */
  reason?: 'not_configured' | 'company_verification_failed' | 'company_mismatch' | 'company_unreadable';
}

export interface CreateFrPlatformConnectLinkInput {
  /** https URL the customer is sent back to after connecting. Its origin must be on the allowlist. */
  returnUrl: string;
  /** Optional email address to pre-fill on the sign-in page, typically the customer's legal representative. */
  loginHint?: string;
  /** What the customer needs. Default `both`; use `receive` for a receiving-only customer. */
  requestedCapability?: FrPlatformCapability;
  /** Entity to connect. Required for account-scoped keys; omit for entity-scoped keys. */
  entityId?: string;
}

export interface FrPlatformConnectLinkResponse {
  ok: boolean;
  /** Forward this to the customer. Single use and short-lived. */
  connectUrl: string;
}

/** Where the entity's appointment of Taxually's accredited UAE e-invoicing provider stands. The customer appoints the
 *  provider in their own EmaraTax account; `pending` means they said they did and it is not yet confirmed. */
export type AeProviderAppointmentStatus = 'not_appointed' | 'pending' | 'appointed' | 'revoked' | 'failed';

export interface AeProviderAppointment {
  status: AeProviderAppointmentStatus;
  /** Always "Taxually". */
  providerName: string;
  /** Step-by-step instructions for the customer, in order, for the current status. */
  instructions: string[];
  /** ISO timestamp the customer said they had appointed the provider. Absent before that. */
  requestedAt?: string;
  /** ISO timestamp the appointment was confirmed. Absent until `appointed`. */
  appointedAt?: string;
  /** Present only when it helps, for example why an appointment `failed` or was `revoked`. */
  reason?: string;
}

export interface FrCredentialsResponse {
  ok: boolean;
  entityId: string;
  /** True when this call ran against the sandbox environment — matches the API key used, not a
   *  request field. Sandbox always reads every capability (and credentialStatus) as 'sandbox',
   *  regardless of platform configuration. */
  sandbox: boolean;
  /** null only on a GET for an entity with no French registration yet. */
  taxNumber: string | null;
  /** The entity's own 14-digit SIRET when one is stored; null otherwise. Never a 9-digit SIREN (see `siren`).
   *  Optional: nothing requires it. */
  siret?: string | null;
  /** Present only when a POST changed an already-stored tax number — the value it replaced. */
  previousTaxNumber?: string;
  /** The less-advanced of the two capabilities below, or 'not_registered'. */
  credentialStatus: FrCredentialStatus;
  capabilities: {
    einvoicing: FrCapabilityPresentation;
    ereporting: FrCapabilityPresentation;
  };
  /** States what kind of check this is, and when — never a claim that the tax authority or the platform's France
   *  delivery partner was actually asked. */
  verification: { method: 'platform_configuration'; checkedAt: string };
  /** The last 9 digits of taxNumber, derived read-only — null only when nothing is registered yet. */
  siren: string | null;
  /** Static follow-on actions this response documents, never performed automatically — today only ever the
   *  e-reporting PATCH, shown to every caller (seller or buyer) since this endpoint has no way to know
   *  whether the registering entity has an e-reporting obligation; read nextSteps[].applicableTo before
   *  assuming it applies. Inbound receiving starts automatically once einvoicing shows active — no separate
   *  step needed (code review finding, 2026-09-22: the previous wording told every buyer-side integrator to
   *  disregard e-reporting for every client, which this endpoint cannot determine on the caller's behalf). */
  nextSteps: FrNextStep[];
  /** One plain-language sentence summarising both capabilities. */
  message: string;
  /** The customer's connection to our French e-invoicing partner; read it until `state` is `active`
   *  (see createFrPlatformConnectLink). Null when it cannot be read right now; retry. */
  platformConnection?: FrPlatformConnection | null;
  /** When this entity's French tax registration was first created. */
  createdAt: string | null;
  /** When this entity's French tax registration was last written — this POST, if it changed
   *  anything. Null only on a GET for an entity with no French registration yet. */
  updatedAt: string | null;
}

// ── Italy profile field (Regime Fiscale) ────────────────────────────────────
// Not a credential — Clearvo (Blue Arrow Solutions) is the accredited SDI
// intermediary, so Italy has no per-entity credential to register at all.
// Regime Fiscale is a required PROFILE field the FatturaPA generator reads
// at send time; this is the SDK's way to set it ahead of time instead of
// discovering the gap as a failed send.

export interface ItRegimeFiscaleOption {
  value: string;
  label: string;
}

export interface SetItProfileInput {
  /** Regime Fiscale code, e.g. 'RF01'. Call getItProfile first to see the full option list. */
  regimeFiscale: string;
  /** Entity to configure. Required for account-scoped keys; omit for entity-scoped keys. */
  entityId?: string;
}

export interface ItProfileResponse {
  entityId: string;
  /** False when the entity has no current Italy tax registration on file at all — setItProfile
   *  is guaranteed to reject with 422 MISSING_IT_REGISTRATION in that state; register one via
   *  the Tax Registrations API first. */
  hasItRegistration: boolean;
  /** True once regimeFiscale is set. */
  configured: boolean;
  /** null until a value has been set. */
  regimeFiscale: string | null;
  /** The full set of valid Regime Fiscale codes with labels. */
  options: ItRegimeFiscaleOption[];
}

// ── Business (customer-lifecycle) status ────────────────────────────────────
// Mirrors PATCH /v1/invoices/{id}/business-status — the one shared route
// every registered regime goes through: France (partner push via the
// Marosa/PPF bridge), Germany (platform-only decision, no partner push),
// and Brazil (Manifestação do Destinatário, committed synchronously through
// a signed SEFAZ event registration). Only valid for an INBOUND (received)
// invoice — the calling entity is the customer recording their own
// decision on it. Only the values belonging to the invoice's own
// country/regime are ever a valid transition for it — check
// businessStatusActions on the invoice itself before guessing from this
// union alone.

export type BusinessStatus =
  | 'IN_HAND'
  | 'APPROVED'
  | 'PARTIALLY_APPROVED'
  | 'DISPUTED'
  | 'SUSPENDED'
  | 'REFUSED'
  | 'COMPLETED'
  | 'PAYMENT_SENT'
  | 'PAYMENT_RECEIVED'
  /** Brazil: acknowledge receipt (Ciência da Operação). Auto-registered by Clearvo when autoCiencia is on. */
  | 'CIENCIA'
  /** Brazil: confirm the operation occurred (Confirmação da Operação). */
  | 'CONFIRMACAO'
  /** Brazil: the operation did not occur — rejectionDetail.message required (15–255 characters). */
  | 'OPERACAO_NAO_REALIZADA'
  /** Brazil: "I don't recognize this transaction" — rejectionDetail is forbidden (SEFAZ's own event schema has no field for one). */
  | 'DESCONHECIMENTO'
  /** Brazil only, never a valid PATCH target: the day-90 deemed-acceptance presumption SEFAZ's own statutory silence writes, not a customer request. Readable on GET, listed here only so a caller checking `=== 'PRESUMIDA'` type-checks. */
  | 'PRESUMIDA';

export interface UpdateBusinessStatusInput {
  /** Invoice id or referenceId of a received (inbound) invoice. */
  id: string;
  status: BusinessStatus;
  /** Required when status is DISPUTED, REFUSED, or SUSPENDED (FR/DE — reason required), or
   *  OPERACAO_NAO_REALIZADA (Brazil — message required, 15–255 characters; reason accepted but never
   *  required). Forbidden for Brazil's DESCONHECIMENTO. Also accepted as a bare string (treated as message).
   *  For a French invoice received through the connected e-invoicing platform a reason is also required to
   *  partially approve, and SUSPENDED takes one of five reason codes: JUSTIF_ABS (a supporting document is
   *  missing), SIRET_ERR (the company registration number is wrong), COORD_BANC_ERR (the bank details are
   *  wrong), CMD_ERR (the purchase order reference is wrong) or REF_CT_ABSENT (the contract reference is
   *  missing); any other value is refused with a message listing them. */
  rejectionDetail?: { reason?: string; message?: string } | string;
  /** Entity that owns the invoice. Required for account-scoped keys; omit for entity-scoped keys. */
  entityId?: string;
}

export interface UpdateBusinessStatusResponse {
  ok: boolean;
  /** The invoice's new native status value. */
  businessStatus: BusinessStatus;
  /** The buyer's decision in the shared, regime-agnostic vocabulary (`status`), with the native value alongside. */
  customerResponse?: CustomerResponse | null;
  updatedAt: string;
}

// ── France inbound poll (Marosa interim bridge) ─────────────────────────────
// Mirrors POST /v1/fr/inbound/poll's entity-API-key mode: resolves status on
// this entity's own PENDING outbound submissions and discovers newly
// RECEIVED inbound documents. DELIBERATELY TEMPORARY, part of the Marosa
// interim bridge while Taxually's own DGFiP PA accreditation is pending —
// see the clearvo-fr-marosa skill.

export interface FrInboundPollResult {
  entityId: string;
  resolved: number;
  newInvoices: number;
  errors: string[];
}

export interface FrInboundPollResponse {
  ok: boolean;
  results: FrInboundPollResult[];
  totalNewInvoices: number;
}

// ── Rules Engine (B7 propagation, docs/features/rules-engine/discovery.md) ──
// SDK twins of every /v1/rules-engine/* operation (docs/openapi/rules-engine.yaml
// on the backend) plus the AP manual-adjustments surface
// (/v1/tax/calculate/{id}/adjustments, /adjustment-options). Scope (Entity vs
// Organisation) is always derived server-side from the API key — never a
// request field here.

export type RuleDomain = 'ap' | 'ar';
export type RuleRecordType = 'calculation' | 'purchase_order' | 'invoice';
export type RuleKind = 'NORMALIZATION' | 'ENRICHMENT' | 'ADJUSTMENT' | 'WARNING' | 'ERROR';
export type RuleStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
export type RuleLegalBasisTag = 'LEGAL_MANDATE' | 'BUSINESS_POLICY';

export interface RuleConditionLeaf {
  property: string;
  /**
   * One of the operators getRulesEngineSchema() lists for the property, including the date operators
   * `on_or_after` / `before` (strict ISO date; an absent or unparseable date never matches) and the
   * closed-vocabulary format checks `matches_format` / `not_matches_format` (value is a name from
   * the schema's `formatVocabulary`, e.g. `ISO_DATE`, `ISO_CURRENCY`, `MAX_LENGTH:n`).
   */
  operator: string;
  value?: unknown;
  /** String comparisons only. true = exact-case match, false = case-insensitive. Omit to use the property's default case handling. */
  caseSensitive?: boolean;
}

/** An OR (`any`) or AND (`all`) group — exactly one key, at least one child. Groups nest at most 2 levels deep; a rule carries at most 50 leaf conditions in total. */
export type RuleConditionGroup =
  | { any: RuleConditionItem[]; all?: never }
  | { all: RuleConditionItem[]; any?: never };

/** A leaf or a group. A rule's `conditions` array is ANDed at the top level; a flat array of leaves behaves exactly as before. */
export type RuleConditionItem = RuleConditionLeaf | RuleConditionGroup;

/** @deprecated Use RuleConditionLeaf; kept so existing imports keep compiling. */
export type RuleCondition = RuleConditionLeaf;

export interface RuleAction {
  property: string;
  /** A literal value to write. Mutually exclusive with `fn`. */
  value?: unknown;
  /** A closed function dispatch (see getRulesEngineSchema()'s `fns`, which carries each function's argument schema: REGEX_REPLACE, NEGATE, MULTIPLY, DIVIDE, PARSE_DATE with a named `format`, and the text/lookup functions). Mutually exclusive with `value`. */
  fn?: string;
  args?: Record<string, unknown>;
}

/** The one Rule shape returned by every rules-engine mutation/read — createRule/updateRule/activateRule/moveRule/getRule/each entry of listRules(). */
export interface Rule {
  id: string;
  tenantId: string | null;
  organisationId: string | null;
  entityId: string | null;
  domain: RuleDomain;
  recordType: RuleRecordType;
  ruleKind: RuleKind;
  code: string;
  name: string;
  description: string | null;
  status: RuleStatus;
  enabled: boolean;
  /** A platform default (isSystem) can also be 'PLATFORM_INVARIANT' (a shape/vocabulary check) — system-authored only, never settable through createRule()/updateRule(). */
  legalBasisTag: RuleLegalBasisTag | 'PLATFORM_INVARIANT';
  sortOrder: number;
  conditions: RuleConditionItem[];
  /** The company code this rule is scoped to (Enterprise), or null for an entity-wide rule. A company-code rule fires only for requests carrying that code and outranks the entity-wide rule with the same `code`. */
  companyCode?: string | null;
  actions: RuleAction[];
  templateId: string | null;
  /** A platform default. A system LEGAL_MANDATE or PLATFORM_INVARIANT rule keeps its shape: changing its window, conditions, actions, checkpoint, sortOrder or legalBasisTag is rejected with 422 SYSTEM_RULE_SHAPE_FROZEN; name and description stay editable. */
  isSystem: boolean;
  version: number;
  /** The rule goes live on the platform at this instant, judged against when the platform ingests each document (`ingestedAt`), not the document's own date. A rule that applies only to documents dated from some day carries a date condition instead. */
  effectiveFrom: string | null;
  /** The rule stops being live on the platform at this instant (exclusive), judged against ingestion time. */
  effectiveTo: string | null;
  /** A citation link (legal basis, internal policy doc, ticket) — never required. */
  documentUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ListRulesParams {
  /** Deprecated — prefer direction. */
  domain?: RuleDomain;
  /** Deprecated. */
  recordType?: RuleRecordType;
  /** Inclusive — returns a row explicitly conditioned on this transactionDirection PLUS every direction-less row (which applies to both). */
  direction?: 'purchase' | 'sale';
  /** Only rules with a condition on this catalog property. */
  conditionProperty?: string;
  /** Combined with conditionProperty — narrows to a condition whose value equals this. */
  conditionValue?: string;
  /** Also return this scope's Global platform-default rules as `defaults[]`/`defaultsCount` (e.g. to find one worth suppressRule()-ing). A default that is off by default (opt-in) also carries `defaultEnabled: false`, `enabledForScope`, `enabledByAncestor` and `canEnable`; turn it on with enableRule(). */
  includeDefaults?: boolean;
  /** Only rules scoped to this company code (case-insensitive). */
  companyCode?: string;
  entityId?: string;
}

export interface ListRulesResponse {
  ok: true;
  rules: Rule[];
  /** Only present when `includeDefaults: true` was passed. */
  defaults?: DefaultRuleItem[];
  /** Only present when `includeDefaults: true` was passed. */
  defaultsCount?: number;
}

/** One row of a GET listRules({ includeDefaults: true }) `defaults[]` projection — a Global platform-default the caller's scope can see and, in some cases, opt out of. */
export interface DefaultRuleItem {
  id: string;
  code: string;
  name: string;
  /** Which system authored this default — a client renders the two sources identically (same DTO shape) but never conflates their write paths: a rules_engine row can be suppressed via suppressRule(); a validation_rules row never can (readOnly is always true for it). */
  source: 'rules_engine' | 'validation_rules';
  ruleKind: string;
  /** A rules_engine default's legalBasisTag can be 'PLATFORM_INVARIANT' (never settable via createRule()/updateRule(), only ever system-authored) in addition to the two caller-settable values. */
  legalBasisTag: RuleLegalBasisTag | 'PLATFORM_INVARIANT';
  scopeLabel: string;
  /** Always true for a validation_rules row (a separate, older system with no suppression/edit path from here at all); true for a rules_engine row only when its legalBasisTag is LEGAL_MANDATE or PLATFORM_INVARIANT (nothing here can ever weaken either). */
  readOnly: boolean;
  canSuppress: boolean;
  /** Effectively suppressed for the caller RIGHT NOW (ancestor-inclusive — matches evaluator behaviour), not just "did this exact scope suppress it". */
  suppressed: boolean;
  /** True when `suppressed` is true but NOT via the caller's own exact scope — a wider scope (this entity's organisation, or its tenant) suppressed it instead. The caller cannot toggle this off directly (canSuppress is also false whenever this is true); they'd need to act from that wider scope. */
  suppressedByAncestor: boolean;
  /** Only present for a rule that is off by default (opt-in): false. A rule that is on by default omits the four opt-in fields. */
  defaultEnabled?: boolean;
  /** Opt-in rules only: on for the caller's scope, through its own enable or a wider scope's. */
  enabledForScope?: boolean;
  /** Opt-in rules only: true when `enabledForScope` is true through a wider scope (organisation or tenant) rather than the caller's own. Turn it off from that scope. */
  enabledByAncestor?: boolean;
  /** Opt-in rules only: true when the caller's own scope may turn the rule on with enableRule(). */
  canEnable?: boolean;
  cannotDisableReason: string | null;
  /** Rule-list-item-shaped fields so a default row can render exactly like any other rule row. A validation_rules row has no rules-engine status/enabled/conditions concept at all — it's a standing legal-mandate check, always ACTIVE/enabled, never scoped by transactionDirection, so those three are fixed rather than derived. */
  status: RuleStatus;
  enabled: boolean;
  appliesTo: { directions: ('sale' | 'purchase')[]; label: string };
}

export interface GetRuleResponse {
  ok: true;
  rule: Rule;
}

export interface CreateRuleInput {
  domain: RuleDomain;
  /** Default 'calculation'. */
  recordType?: RuleRecordType;
  ruleKind: RuleKind;
  /** Letters, numbers, underscore, dot, hyphen only. Unique per (domain, recordType, scope) — re-POSTing the same code+scope with a byte-identical body returns the EXISTING rule (200, created: false), not an error; a different body with the same code is a 409 RULE_CODE_EXISTS. */
  code: string;
  name: string;
  description?: string;
  /** Default 'BUSINESS_POLICY'. */
  legalBasisTag?: RuleLegalBasisTag;
  sortOrder?: number;
  /** ANDed at the top level — empty (or omitted) means "always matches". An element is a leaf or an `{any: [...]}` / `{all: [...]}` group (at most 50 leaves, 2 levels deep). */
  conditions?: RuleConditionItem[];
  actions?: RuleAction[];
  templateId?: string;
  /** ISO datetime. Live from this instant, judged against ingestion time (not the document date). */
  effectiveFrom?: string;
  /** ISO datetime. Live until this instant (exclusive), judged against ingestion time. */
  effectiveTo?: string;
  /** Scope the rule to one of the entity's ACTIVE company codes (Enterprise; entity-scoped keys only; not for CONFIGURATION rules). Omit for an entity-wide rule. 422 `company_code_unknown`, 403 `company_codes_not_included`. */
  companyCode?: string;
  entityId?: string;
}

export interface CreateRuleResponse {
  ok: true;
  rule: Rule;
  /** false on the idempotent-replay 200 path (byte-identical re-POST of an existing code+scope). */
  created?: boolean;
}

export interface UpdateRuleInput {
  /** Optimistic concurrency — read from getRule()/listRules() first. A stale version returns a 409 ClearvoError naming the current version. */
  version: number;
  name?: string;
  description?: string;
  legalBasisTag?: RuleLegalBasisTag;
  sortOrder?: number;
  conditions?: RuleConditionItem[];
  actions?: RuleAction[];
  /** ISO datetime. Live from this instant, judged against ingestion time (not the document date). */
  effectiveFrom?: string;
  /** ISO datetime. Live until this instant (exclusive), judged against ingestion time. */
  effectiveTo?: string;
  /** Re-scope to another active company code; `null` makes the rule entity-wide again; omit to leave unchanged. */
  companyCode?: string | null;
  enabled?: boolean;
  /** The only status this may ever set — a one-way, terminal retirement. Reaching ACTIVE is only ever done via activateRule(). */
  status?: 'ARCHIVED';
  entityId?: string;
}

export interface SuppressRuleParams {
  /** Optional free-text note on why this scope opted out (1-2000 chars if present). */
  reason?: string;
  entityId?: string;
}

export interface SuppressRuleResponse {
  ok: true;
  suppressed: true;
}

export interface UnsuppressRuleResponse {
  ok: true;
  suppressed: false;
}

export interface EnableRuleParams {
  /** Optional free-text note on why this scope turned the rule on (1-2000 chars if present). */
  reason?: string;
  entityId?: string;
}

export interface EnableRuleResponse {
  ok: true;
  enabled: true;
}

export interface DisableRuleResponse {
  ok: true;
  enabled: false;
}

export interface RuleVersionSnapshot {
  id: string;
  ruleId: string;
  version: number;
  snapshot: Record<string, unknown>;
  changedBy: string | null;
  createdAt: string;
}

export interface ListRuleVersionsResponse {
  ok: true;
  versions: RuleVersionSnapshot[];
}

export interface SimulateSampleEntry {
  recordId: string;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
}

export interface SimulateConflict {
  ruleId: string;
  ruleCode: string;
  property: string;
}

export interface SimulateRuleDraft {
  domain?: RuleDomain;
  recordType?: RuleRecordType;
  ruleKind?: RuleKind;
  conditions?: RuleCondition[];
  actions?: RuleAction[];
}

export interface SimulateRuleInput {
  /** How many of the most recent records to sample against (1-500, default 50). */
  sampleSize?: number;
  /** Required when simulating a not-yet-saved rule (no ruleId in simulateRule's own argument); optional override when simulating an existing rule's in-flight edit. */
  draft?: SimulateRuleDraft;
  /** ISO 8601 instant to evaluate rule windows (effective from/to) at. Default: now, i.e. which rules are live on the platform right now. */
  evaluatedAt?: string;
  entityId?: string;
}

export interface SimulateRuleResponse {
  ok: true;
  matchedCount: number;
  sampleSize: number;
  sample: SimulateSampleEntry[];
  conflicts: SimulateConflict[];
}

export interface RulePropertyDefinition {
  id: string;
  tenantId: string | null;
  organisationId: string | null;
  entityId: string | null;
  /** The catalog path a condition/action actually names, e.g. "customProperties.poApprover". */
  property: string;
  propertyKey: string;
  label: string;
  dataType: 'string' | 'number' | 'boolean';
  appliesTo: 'line' | 'header';
  isWritable: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ListRulePropertyDefinitionsResponse {
  ok: true;
  definitions: RulePropertyDefinition[];
}

export interface CreateRulePropertyDefinitionInput {
  /** Must start with a letter; letters/numbers/underscore only. For data that is not in the platform schema: a built-in field name (glAccount, costCenter, intendedUse, accountAssignment, commodityCode, ...) is refused with HTTP 422. */
  propertyKey: string;
  label: string;
  dataType: 'string' | 'number' | 'boolean';
  /** Default 'line'. */
  appliesTo?: 'line' | 'header';
  /** Default true. false marks a derived-output fact no rule action may ever target. */
  isWritable?: boolean;
  entityId?: string;
}

export interface CreateRulePropertyDefinitionResponse {
  ok: true;
  definition: RulePropertyDefinition;
}

export type TemplateDisplayMode = 'settings_field' | 'add_row_table' | 'raw';
export type TemplateCardinality = 'single' | 'many';

export interface TemplateParamDto {
  key: string;
  label: string;
  type: string;
  required: boolean;
  options?: readonly string[];
  helpText?: string;
  suffix?: string;
  /** Plain-English label per allowed value: an enum's option values, or the keys "true" and "false" for a boolean. */
  optionLabels?: Record<string, string>;
}

export interface TemplateInstanceDto {
  ruleId: string;
  status: RuleStatus;
  enabled: boolean;
  /** The param values this rule was saved with, keyed by the template's param keys (for example `{ carrier: 'common' }`). */
  params: Record<string, unknown>;
  version: number;
}

export interface RuleTemplate {
  id: string;
  tenantId: string | null;
  organisationId: string | null;
  entityId: string | null;
  domain: RuleDomain;
  recordType: RuleRecordType;
  templateKey: string;
  name: string;
  description: string | null;
  displayMode: TemplateDisplayMode;
  cardinality: TemplateCardinality;
  surface: string | null;
  params: TemplateParamDto[];
  /** Only set for an 'add_row_table' template backed by a reference dataset (RE-5). */
  dataset: { id: string; name: string; keyColumns: string[] } | null;
  /** Every rule this scope already has for this template (0 for an unused 'many' template, 0 or 1 for 'single'). */
  instances: TemplateInstanceDto[];
  isSystem: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ListRuleTemplatesParams {
  domain?: RuleDomain;
  recordType?: RuleRecordType;
  entityId?: string;
}

export interface ListRuleTemplatesResponse {
  ok: true;
  templates: RuleTemplate[];
}

export interface GetRuleTemplateResponse {
  ok: true;
  template: RuleTemplate;
}

export interface InstantiateRuleTemplateInput {
  /** Keyed by the template's own paramsSchema field names — call getRuleTemplate() first to discover them. */
  params: Record<string, unknown>;
  entityId?: string;
}

export interface InstantiateRuleTemplateResponse {
  ok: true;
  rule: Rule;
  /** false when this call reused an existing 'single'-cardinality instance rather than creating a new rule. */
  created: boolean;
}

export interface RulesEngineDataset {
  id: string;
  tenantId: string | null;
  organisationId: string | null;
  entityId: string | null;
  datasetKey: string;
  name: string;
  keyColumns: string[];
  rowCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ListRulesEngineDatasetsResponse {
  ok: true;
  datasets: RulesEngineDataset[];
}

export interface CreateRulesEngineDatasetInput {
  datasetKey: string;
  name: string;
  /** 1-10 column names forming this dataset's composite key. */
  keyColumns: string[];
  entityId?: string;
}

export interface CreateRulesEngineDatasetResponse {
  ok: true;
  dataset: RulesEngineDataset;
  created: boolean;
}

export interface GetRulesEngineDatasetResponse {
  ok: true;
  dataset: RulesEngineDataset;
}

export interface DatasetRow {
  id: string;
  datasetId: string;
  /** The already-joined composite key string — pass back to deleteRulesEngineDatasetRow(). */
  rowKey: string;
  rowData: Record<string, unknown>;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  /** Citation — required for a Global row. */
  source: string | null;
  verified: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ListRulesEngineDatasetRowsParams {
  /** Default 1. */
  page?: number;
  /** Default 50, max 500. */
  limit?: number;
  entityId?: string;
}

export interface ListRulesEngineDatasetRowsResponse {
  ok: true;
  rows: DatasetRow[];
  total: number;
  page: number;
  limit: number;
}

export interface UpsertRulesEngineDatasetRowInput {
  /** Must include a value for every one of the dataset's own keyColumns. */
  rowData: Record<string, unknown>;
  source?: string;
  verified?: boolean;
  entityId?: string;
}

export interface UpsertRulesEngineDatasetRowResponse {
  ok: true;
  row: DatasetRow;
  created: boolean;
}

export interface ImportRowDiff {
  rowKey: string;
  rowData: Record<string, unknown>;
}

export interface ImportRulesEngineDatasetInput {
  /** Raw CSV text — header row + data rows. */
  csv: string;
  /** Default true — computes and returns the diff without writing anything. Call again with dryRun:false to apply that same diff (recomputed fresh, never a stale snapshot). */
  dryRun?: boolean;
  entityId?: string;
}

/** dryRun:true (or omitted) response — the computed diff, nothing written yet. */
export interface ImportRulesEngineDatasetDryRunResponse {
  ok: true;
  dryRun: true;
  adds: ImportRowDiff[];
  changes: ImportRowDiff[];
  deletes: ImportRowDiff[];
}

/** dryRun:false response — the diff has been applied. */
export interface ImportRulesEngineDatasetAppliedResponse {
  ok: true;
  dryRun: false;
  added: number;
  changed: number;
  deleted: number;
}

export type ImportRulesEngineDatasetResponse = ImportRulesEngineDatasetDryRunResponse | ImportRulesEngineDatasetAppliedResponse;

export type MappingStatus = 'ACTIVE' | 'ARCHIVED';

export interface FieldMappingTransform {
  fn: string;
  args?: Record<string, unknown>;
}

/** One field-mapping row — the mapping-config replacement for an integration's hand-written date/address/country normalization (e.g. source system "xero"). */
export interface FieldMapping {
  id: string;
  tenantId: string | null;
  organisationId: string | null;
  entityId: string | null;
  sourceSystem: string;
  targetShape: string;
  fieldPath: string;
  sourcePath: string | null;
  transform: FieldMappingTransform | null;
  status: MappingStatus;
  enabled: boolean;
  /** false once a customer has edited it. */
  isDefault: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

/** Field mappings are inherently per-entity — entityId is required (either directly, or via an entity-scoped key). */
export interface ListFieldMappingsParams {
  /** e.g. "xero" or "coupa". */
  sourceSystem: string;
  entityId?: string;
}

export interface ListFieldMappingsResponse {
  ok: true;
  rules: FieldMapping[];
}

export interface UpdateFieldMappingInput {
  sourcePath?: string;
  transform?: FieldMappingTransform;
  enabled?: boolean;
  sortOrder?: number;
  /** The only status a PATCH may ever set — retires the row. */
  status?: 'ARCHIVED';
  entityId?: string;
}

/** Adds one row to a source that maps a whole calculation request (today "coupa"). */
export interface CreateFieldMappingInput {
  sourceSystem: string;
  /** `companyCode`, or `customProperties.<key>` / `lineItems[].customProperties.<key>` for a custom property already defined for the entity. */
  fieldPath: string;
  /** Dot path into the source payload; `a||b` tries a then b. */
  sourcePath: string;
  transform?: FieldMappingTransform;
  entityId?: string;
}

export interface CreateFieldMappingResponse {
  ok: true;
  mapping: FieldMapping;
}

export interface GetFieldMappingResponse {
  ok: true;
  mapping: FieldMapping;
}

export interface UpdateFieldMappingResponse {
  ok: true;
  mapping: FieldMapping;
}

export interface ResetFieldMappingsResponse {
  ok: true;
  rules: FieldMapping[];
}

export interface RulesTraceEntry {
  ruleId: string;
  ruleCode: string;
  ruleVersion: number;
  ruleKind: RuleKind;
  ruleKindLabel: string;
  scopeLevel: string;
  scopeLabel: string;
  property: string | null;
  propertyLabel: string | null;
  beforeValue: unknown;
  afterValue: unknown;
  /** 'pre_calc' (this row shaped the calculation) or 'post_calc' (a read-only WARNING/ERROR observation). */
  phase: string;
  channel: string;
  createdAt: string;
  /** Backend-composed, customer-facing prose — never the raw property/kind names. */
  sentence: string;
  /** true when a more-specific same-code rule shadowed this one and its actions did NOT apply — the full trace still lists every shadowed row, explicitly marked. */
  shadowed: boolean;
}

export interface GetRulesTraceParams {
  recordType: RuleRecordType;
  /** The tax_calculations/einvoicing_records id (or purchase-order record id) to trace. */
  recordId: string;
  entityId?: string;
}

export interface GetRulesTraceResponse {
  ok: true;
  recordType: string;
  recordId: string;
  entries: RulesTraceEntry[];
}

export interface PlatformRuleChange {
  ruleId: string;
  version: number;
  code: string;
  name: string;
  domain: string;
  recordType: RuleRecordType;
  ruleKind: RuleKind;
  ruleKindLabel: string;
  /** Only 'global' or 'tenant' ever appears here. */
  scopeLevel: 'global' | 'tenant';
  scopeLabel: string;
  effectiveFrom: string | null;
  documentUrl: string | null;
  changedAt: string;
}

export interface ListPlatformRuleChangesParams {
  /** Default 50, max 200. */
  limit?: number;
  entityId?: string;
}

export interface ListPlatformRuleChangesResponse {
  ok: true;
  changes: PlatformRuleChange[];
}

/** getRulesEngineSchema()'s response — describe the rules-engine's own vocabulary. Call before authoring any rule. */
export interface RulesEngineSchema {
  ok: true;
  schema: {
    schemaVersion: string;
    domains: readonly string[];
    recordTypes: readonly string[];
    evaluatedRecordTypesByDomain: Record<string, readonly string[]>;
    ruleKinds: readonly string[];
    statuses: readonly string[];
    operators: readonly string[];
    /** The closed names `matches_format` / `not_matches_format` accept as a bare code; parameterised forms (MAX_LENGTH:n, NONBLANK_MAX_LENGTH:n, MAX_ENTRIES:n, TAX_ID:CC) are listed with their pattern. */
    formatVocabulary?: readonly string[];
    /** @deprecated use `fns` instead, which carries `simulatesOutcome` per entry. */
    functions: readonly string[];
    fns: Array<{ fn: string; simulatesOutcome: boolean; [key: string]: unknown }>;
    properties: Array<{
      property: string;
      type: string;
      operators: readonly string[];
      writable: boolean;
      taxDeterminative: boolean;
      [key: string]: unknown;
    }>;
    source: {
      values: readonly string[];
      labels: Record<string, string>;
      /** A channel not yet populated everywhere is 'partial'. */
      coverage: Record<string, 'full' | 'partial'>;
    };
  };
}

// ── AP manual adjustments (lib/ap/manual-adjustments.ts on the backend) ────
// Propose/list/read-options only — there is no SDK method (or MCP tool) to
// confirm/revert/reject: confirming is a dedicated, admin-only, dashboard-
// only action.

export type ManualAdjustmentMode = 'FORCED_INPUT' | 'POST_CALCULATION_OVERRIDE';
export type ManualAdjustmentTargetType = 'tax_calculation' | 'tax_calculation_line' | 'einvoicing_record';
export type ManualAdjustmentStatus = 'DRAFT' | 'CONFIRMED' | 'REJECTED' | 'REVERTED';

export interface ProposeManualAdjustmentInput {
  /** FORCED_INPUT only — {property: value}, keyed by catalog property name (e.g. taxCategory, customerType). See getManualAdjustmentOptions() for the exact allowed set. */
  forcedInputs?: Record<string, unknown>;
  /** POST_CALCULATION_OVERRIDE only — {column: value}, keyed by DB column name (e.g. total_tax, tax_code). See getManualAdjustmentOptions() for the exact allowed set. */
  overrides?: Record<string, unknown>;
  mode: ManualAdjustmentMode;
  /** What the engine actually computed for the field(s) being changed — captured for audit comparison. */
  originalValue: Record<string, unknown>;
  /** Mandatory — why this adjustment is being made. */
  reason: string;
  /** Effectively required for POST_CALCULATION_OVERRIDE. */
  documentUrl?: string;
  /** Default 'tax_calculation'. */
  targetType?: ManualAdjustmentTargetType;
  /** Overrides the calculationId path segment as the actual target id — only needed when targeting something other than the calculation itself. */
  targetId?: string;
  /** Set for a line-level FORCED_INPUT adjustment — the line's own wire id from the original calculateTax() request. */
  targetLineId?: string;
  entityId?: string;
}

export interface ProposeManualAdjustmentResponse {
  ok: true;
  adjustmentId: string;
}

export interface ManualAdjustment {
  id: string;
  entityId: string;
  targetType: ManualAdjustmentTargetType;
  targetId: string;
  targetLineId: string | null;
  mode: ManualAdjustmentMode;
  forcedInputs: Record<string, unknown> | null;
  overrides: Record<string, unknown> | null;
  originalValue: Record<string, unknown>;
  resultingRecordId: string | null;
  status: ManualAdjustmentStatus;
  reason: string | null;
  documentUrl: string | null;
  createdBy: string | null;
  confirmedBy: string | null;
  confirmedAt: string | null;
  revertedBy: string | null;
  revertedAt: string | null;
  rejectedBy: string | null;
  rejectedAt: string | null;
}

export interface ListManualAdjustmentsResponse {
  ok?: true;
  adjustments: ManualAdjustment[];
}

/** The backend-owned closed option lists for proposeManualAdjustment() — call before proposing rather than guessing a property name. */
export interface ManualAdjustmentOptions {
  modes: ManualAdjustmentMode[];
  targetTypes: ManualAdjustmentTargetType[];
  forcedInputProperties: {
    header: string[];
    line: string[];
  };
  overrideColumns: string[];
}

/**
 * One entry of a `POST /v1/send` rejection's `errors[]` — one per failed check, in primary-first order.
 * `path` is a JSON pointer into the request body (`/lines/2/quantity`, `/customer/address/country`).
 */
export interface SendRejectionEntry {
  errorCode: string;
  severity: 'ERROR' | 'WARNING';
  path: string;
  message: string;
  suggestedAction?: string;
  fixUrl?: string | null;
  isMerchantResolvable?: boolean;
  /** Present when a rule produced the entry: the rule's own name (the message a caller reads). */
  ruleName?: string;
  source?: 'rule';
  /** Present with `ruleName`: the status the stored record takes, REJECTED (a value is invalid) or WAITING_FOR_YOU with `reason` NEEDS_INFO (a required fact is missing; resend the corrected document to POST /v1/send with the same invoice number). */
  status?: 'REJECTED' | 'WAITING_FOR_YOU';
  reason?: 'REJECTED' | 'NEEDS_INFO';
  /** Why the finding exists: `format_authority` blocks (the format, the tax authority or the mandate rejects the invoice without it); `legal_content` and `business_policy` warn at most. */
  obligationClass?: 'format_authority' | 'legal_content' | 'business_policy';
  /** True when the business may switch this warning off for itself (`ruleId` for a rule, `ruleCode` for a validation rule). Never true for an error. */
  suppressible?: boolean;
  ruleCode?: string;
  ruleId?: string;
  /** Where and how to fix it: where the value lives and, when known, its label, type and options. Present on a finding about one value. */
  fix?: FindingFix;
  [key: string]: unknown;
}

/**
 * The `POST /v1/send` body of a stored rejection (HTTP 200, `ok: false`; the SDK throws it as a ClearvoError unless
 * `throwOnRejected` is false). A malformed or incomplete invoice is accepted, normalised, enriched and then
 * checked by the platform's rules: `error` is an object (never a string), `errors[]` carries every failure, and
 * the document is stored (NEEDS_INFO or REJECTED) unless it cannot be identified. The old `details[]` is gone.
 * A 503 with code `VALIDATION_RULES_UNAVAILABLE` means the rules could not be loaded — nothing was checked or stored;
 * retry with the same idempotency key.
 */
export interface SendRejectionBody {
  ok: false;
  error: { code: string; message: string; isMerchantResolvable?: boolean; fixUrl?: string | null; retryable?: boolean };
  errors: SendRejectionEntry[];
  /** What NORMALIZATION / ENRICHMENT rules changed before the failing check ran. */
  adjustments?: unknown[];
  warnings?: SendRejectionEntry[];
  code?: string;
  status?: 'REJECTED' | 'WAITING_FOR_YOU';
  reason?: 'REJECTED' | 'NEEDS_INFO' | 'UNROUTABLE';
  stage?: null;
  /** @deprecated Use `status`. */
  statusClass?: StatusClass;
  nextStep?: NextStep | null;
  terminal?: boolean;
  issues?: Issue[];
  customerResponse?: CustomerResponse | null;
  rejectionSource?: 'PRE_SUBMISSION_CHECK' | 'AUTHORITY';
  /** The stored record's id. */
  id?: string;
  /** Present only when a record was stored. */
  referenceId?: string;
}

/** Any JSON error body, with the extra fields the Filings upload routes add. */
export interface ClearvoErrorBody extends Record<string, unknown> {
  error?: unknown;
  message?: string;
  /** FILE_ALREADY_ADDED: the id of the file already in the month. */
  existingId?: string;
  /** FILE_ALREADY_ADDED: `same_name` or `same_content`. MONTH_LOCKED: why the month is locked. */
  reason?: string;
  /** PERIOD_PROCESSING: `processing`. */
  state?: string;
  /** FILE_ERRORS, SYSTEM_FILE_ERRORS: how many files in the month have errors. */
  filesWithErrors?: number;
  /** SYSTEM_FILE_ERRORS: where to contact support. */
  contactUrl?: string;
  /** DECLARATION_VERSION_MISMATCH: the version to send now. */
  currentVersion?: string;
  /** DECLARATION_VERSION_MISMATCH: the current declaration to show. */
  declaration?: { version: string; text: string };
}

/** The `error` codes of a Filings upload refusal (409 and 422), as in `ClearvoError.code`. */
export type FilingUploadErrorCode =
  | 'FILE_ALREADY_ADDED' | 'SYSTEM_FILE_NOT_DELETABLE' | 'MONTH_NOT_OPEN' | 'MONTH_CLOSED' | 'MONTH_LOCKED'
  | 'PERIOD_PROCESSING' | 'PERIOD_CONFLICT' | 'PROCESSING_REFUSED' | 'FILE_ERRORS' | 'SYSTEM_FILE_ERRORS'
  | 'SYSTEM_FILE_PENDING' | 'DECLARATION_REQUIRED' | 'DECLARATION_VERSION_MISMATCH'
  | 'month_not_available' | 'filing_backend_not_linked' | 'processing_backend_unavailable';

export class ClearvoError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly hint?: string,
    public readonly field?: string,
    /** The API's machine-readable error code when it sent one, e.g. `BUILT_IN_PROPERTY_AS_CUSTOM` (see {@link CustomPropertyErrorCode}) or `VALIDATION_RULES_UNAVAILABLE`. */
    public readonly code?: CustomPropertyErrorCode | (string & {}),
    /** The per-field failures of a `POST /v1/send` rejection (see {@link SendRejectionBody}). */
    public readonly errors?: SendRejectionEntry[],
    /** The whole JSON error body, so fields beyond `message` / `code` are reachable: for the Filings upload routes `existingId` and `reason` (FILE_ALREADY_ADDED), `filesWithErrors` (FILE_ERRORS, SYSTEM_FILE_ERRORS) and `contactUrl` (SYSTEM_FILE_ERRORS), `currentVersion` and `declaration` (DECLARATION_VERSION_MISMATCH). Narrow with {@link FilingUploadErrorBody}. */
    public readonly body?: ClearvoErrorBody
  ) {
    super(message);
    this.name = 'ClearvoError';
  }
}

// ── Customs duties (POST /v1/duties/quote and the duties block on calculate) ────

/** Scheme of a customs commodity code. */
export type DutyCodeScheme = 'HS6' | 'CN8' | 'TARIC10' | 'UK10' | 'HTS10';

/** A delivery address on a purchase calculation (`shipTo`). A US address needs `region`. */
export interface TaxCalcShipTo {
  country: string;
  region?: string;
  postalCode?: string;
  line1?: string;
  line2?: string;
  city?: string;
}

/** Who holds an exemption certificate. SELLER_COLLECTED: a certificate one of this entity's customers gave it. BUYER_HELD: a certificate this entity holds as a buyer (needs Purchases/AP, Enterprise); applied only to its own purchase-direction calculations. */
export type ExemptionHolderRole = 'SELLER_COLLECTED' | 'BUYER_HELD';

/** The certificate applied to a calculation line. */
export interface ExemptionCertificateApplied {
  certificateId: string;
  certificateRef: string;
  certificateType: string;
  effectiveTo: string | null;
}

/**
 * Result of the warn-only check of `certificateRef` against the state's documented certificate number format.
 * `OK` matches; `MISMATCH` does not (the certificate is still saved); `NO_RULE` means no format is held for the
 * state or certificate type, so nothing was checked. `null` on a certificate that was never checked.
 */
export type ExemptionCertificateNumberFormatStatus = 'OK' | 'MISMATCH' | 'NO_RULE';

/** A non-blocking notice on a certificate create response. */
export interface ExemptionCertificateWarning {
  /** `CERTIFICATE_NUMBER_FORMAT`: `certificateRef` does not match the state's documented number format. */
  code: 'CERTIFICATE_NUMBER_FORMAT';
  /** Plain-English text to show the user. */
  message: string;
}

/**
 * Number-format check fields carried by every exemption certificate returned by POST /v1/tax/exemptions,
 * GET /v1/tax/exemptions and GET /v1/tax/exemptions/{id}.
 */
export interface ExemptionCertificateNumberFormat {
  numberFormatStatus: ExemptionCertificateNumberFormatStatus | null;
  /** Plain-English message to show when `numberFormatStatus` is `MISMATCH`; null otherwise. */
  numberFormatWarning: string | null;
}

/** POST /v1/tax/exemptions 201 response: the saved certificate plus any non-blocking warnings (empty when none). */
export interface CreateExemptionCertificateResponse<C extends ExemptionCertificateNumberFormat = ExemptionCertificateNumberFormat> {
  certificate: C;
  warnings: ExemptionCertificateWarning[];
}

/** A certificate was found for the line's destination but not applied; the tax is unchanged. */
export type CertificateHint = 'CERT_COVERS_JURISDICTION_USE_UNCONFIRMED' | 'CERT_LAPSED_ON_PURCHASE_DATE';

/** Vendor-first recovery signal: the supplier charged tax on a line an applied certificate covers. */
export interface HeldCertificateRecovery {
  path: 'VENDOR_CREDIT_OR_REFUND';
  amount: number;
  certificateId: string;
}

/** Event names a webhook can subscribe to (`*` means every event except `invoice.status_changed`, which must be listed by name). */
export type WebhookEventName =
  | 'invoice.status_changed'
  | 'invoice.accepted'
  | 'invoice.rejected'
  | 'invoice.duplicate'
  | 'invoice.undelivered'
  | 'invoice.pending'
  | 'invoice.unroutable'
  | 'ap.decision'
  | '*'
  | (string & {});

/**
 * Payload of the `invoice.status_changed` webhook: fired on EVERY status transition of an e-invoice record. Lean: a pointer to
 * GET /v1/invoices/{id}, not the document. The older terminal events (`invoice.accepted` and so on) are frozen and keep working.
 */
export interface StatusChangedWebhookPayload {
  event: 'invoice.status_changed';
  /** Unique id of this event, the same on every delivery retry of it: dedupe on it. */
  eventId: string;
  /** Increases per invoice: order one invoice's events by it and ignore an event whose `seq` is lower than the one you applied (deliveries are retried and can arrive out of order). */
  seq: number;
  /** The e-invoice record id; same as `submissionId`. */
  id: string;
  submissionId: string;
  referenceId: string | null;
  country: string;
  documentType: string;
  /** The previous stored reason code; null for the first status of a record. Use `previousStatus`. */
  from: string | null;
  /** The new stored reason code. Use `status` and `reason`. */
  to: string;
  /** The status before the change; null for the first status of a record. */
  previousStatus: InvoiceStatus | null;
  /** The invoice's status after the change. */
  status: InvoiceStatus;
  statusLabel: string;
  stage: InvoiceStage | null;
  /** The public reason code ({@link InvoiceReason}). */
  reason: InvoiceReason;
  issues: Issue[];
  terminal: boolean;
  /** The buyer's decision, when the regime has one. */
  customerResponse?: CustomerResponse | null;
  /** @deprecated Use `status`. */
  statusClass?: StatusClass;
  /** Who and what caused the change. */
  cause: {
    code: string | null;
    message: string | null;
    actor: 'authority' | 'rule' | 'system' | 'merchant' | 'platform';
    fixUrl?: string;
  };
  /** What has to happen next; null when nothing is outstanding. */
  nextStep: NextStep | null;
  /** ISO 8601 time of the transition. */
  at: string;
  updatedAt: string;
  entityId: string | null;
  organisationId?: string;
  /** True only for a test event (POST /v1/webhooks/test). */
  test?: true;
}

/** Payload of the `ap.decision` webhook. */
export interface ApDecisionWebhookPayload {
  event: 'ap.decision';
  calculationId: string;
  entityId: string;
  supplierRef: string | null;
  outcome: 'ACCEPTED_AS_CHARGED' | 'UNDERCHARGED' | 'OVERCHARGED' | 'HELD';
  reasonCode: string;
  legalDelta: number;
  appliedDelta: number;
  warning: string | null;
  /** The buyer-held certificate applied to the calculation's lines; null when none. */
  certificateId: string | null;
  /** Vendor-first recovery across the covered lines the supplier charged tax on (amounts summed); null when none. */
  recovery: HeldCertificateRecovery | null;
  recordedAt: string;
}

/** What the vendor most plausibly charged, inferred from the stated tax (US use tax). */
export type TaxCalcVendorChargeStory =
  | 'MATCHES_DESTINATION' | 'MATCHES_ORIGIN_SOURCING' | 'MATCHES_SIMPLIFIED_REMOTE_SELLER_RATE' | 'SAME_STATE_PARTIAL'
  | 'OTHER_STATE_RATE' | 'STATE_ONLY_OR_NONE' | 'UNEXPLAINED' | 'NOT_PROVIDED';

/**
 * US consumer's use tax on a purchase line (`lineItems[].useTax`): present only when a purchase is delivered to a US state
 * enabled for use tax. The line's `taxAmount` is the use tax due at the use location.
 */
export interface TaxCalcUseTax {
  useLocation: {
    country: 'US';
    state: string;
    county: string | null;
    city: string | null;
    postalCode: string | null;
    precision: 'ROOFTOP' | 'ZIP' | 'STATE';
    /** `ENTITY_ADDRESS`: no ship-to was sent and the entity's own address was assumed. */
    basis: 'LINE_SHIP_TO' | 'HEADER_SHIP_TO' | 'ENTITY_ADDRESS';
  };
  /** Use tax at the use location before credit. Equals the line's `taxAmount`. */
  taxDueAtUseLocation: number;
  /** The line's `statedTaxAmount`; null when none was sent (on an invoice the vendor is then assumed to have charged 0; on a purchase order no assumption is made). */
  taxChargedByVendor: number | null;
  /** What the vendor should have charged at the use location; null when it could not be determined. */
  taxExpectedFromVendor: number | null;
  /** The combined sales rate behind `taxExpectedFromVendor`, as a fraction (0.0925 = 9.25%); null when unknown. Absent on a calculation made before this field existed. */
  taxExpectedFromVendorRate?: number | null;
  /** Vendor tax credited against the use tax due, capped at it. A charge matching no known rate is assumed local and credited; a charge at another state's rate is credited only when the delivery state's rule allows it (otherwise 0). */
  creditAllowed: number;
  /** What to claim back from the supplier; null when nothing. Absent on a calculation made before this field existed. `OVERCHARGE_VS_EXPECTED`: charge above `taxExpectedFromVendor`. `TAX_NOT_DUE`: the whole charge is treated as not legally due on this delivery. */
  vendorClaim?: { amount: number; basis: 'OVERCHARGE_VS_EXPECTED' | 'TAX_NOT_DUE' } | null;
  /** What the buyer self-assesses and accrues. `taxDueAtUseLocation = creditAllowed + selfAssessedTaxAmount + toleranceWaived + acceptedShortfall`. */
  selfAssessedTaxAmount: number;
  /** Use tax above what the vendor charged that is not self-assessed because the vendor's charge is accepted (origin-based in-state charge, remote seller's flat local rate); 0 otherwise. */
  acceptedShortfall: number;
  /** Use tax a use-tax tolerance rule waived on this line; 0 unless one applied. */
  toleranceWaived: number;
  /** Per taxing authority, state first; sums to the line figures. */
  breakdown: Array<{
    level: string;
    name: string;
    /** 01 state, 02 county, 03 county district, 04 city, 05 city district. */
    taxType: string;
    rate: number;
    taxDue: number;
    creditApplied: number;
    selfAssessed: number;
  }>;
  /** Closed list of machine-readable assumptions, e.g. `USE_LOCATION_ASSUMED_ENTITY_ADDRESS`, `VENDOR_TAX_NOT_PROVIDED_ASSUMED_ZERO`, `UNEXPLAINED_CHARGE_ASSUMED_LOCAL`, `OTHER_STATE_CHARGE_NOT_CREDITED`, `OTHER_STATE_CHARGE_CREDITED`. */
  assumptions: string[];
  vendorChargeStory: TaxCalcVendorChargeStory | null;
  /** True when a person should look at this line; never changes the arithmetic. */
  reviewRequired: boolean;
  reviewReasons: string[];
}

/** A dispatch address on a calculation. */
export interface TaxCalcShipFrom {
  country: string;
  region?: string;
  postalCode?: string;
  line1?: string;
  line2?: string;
  city?: string;
  /** `'bonded'`: goods held under customs control, so leaving them is a customs crossing even within one territory. Default `'free_circulation'`. */
  customsStatus?: 'free_circulation' | 'bonded';
}

/** Request-side duty controls (`TaxCalculateRequest.duties`). */
export interface DutiesRequest {
  /** Quote duties on this call; false suppresses them even when `dutiesEnabled` is on. */
  include: boolean;
  /** Ask for the estimated import charges to be collected at checkout. Requires `include: true`. */
  collectDeposit?: boolean;
  /** ISO 3166-1 alpha-2 origin for lines that name none. */
  defaultCountryOfOrigin?: string;
  /** How a six-digit code spanning several national tariff lines is resolved. A collected deposit always uses the highest rate. */
  ratePolicyForHs6?: 'modal' | 'highest';
}

/**
 * How a duty measure is charged: a closed union discriminated by `type`.
 * Ad valorem values are percent (16.5 = 16.5%). Nested nodes go at most six
 * levels deep. The root node may carry `not_if_measure_type_in`.
 */
export type DutyRateExpression = (
  | { type: 'ad_valorem_pct'; value: number }
  | { type: 'top_up_to_pct'; value: number }
  | { type: 'flat'; amount: number; currency: string }
  | { type: 'specific'; amount: number; currency: string; per: string }
  | { type: 'compound'; parts: DutyRateExpression[] }
  | { type: 'alternative'; mode: 'greater_of' | 'lesser_of'; options: DutyRateExpression[] }
  | { type: 'min_max'; base: DutyRateExpression; min?: DutyRateExpression; max?: DutyRateExpression }
) & { not_if_measure_type_in?: string[] };

/** Why `estimate` is true. Empty if and only if `estimate` is false. */
export type DutyEstimateReason =
  | 'precision_below_tariff_line' | 'origin_unknown' | 'origin_measures_apply' | 'fx_static' | 'measure_not_in_force'
  | 'preference_not_considered' | 'entry_type_assumed' | 'regime_threshold_near_boundary' | 'tax_treatment_mismatch'
  | 'quantity_missing' | 'b2c_personal_value_factor' | 'import_tax_rate_missing' | 'delegated_fee_missing';

/** How exactly a line was priced. The last three are never collected from a buyer. */
export type DutyPrecision =
  | 'TARIFF_LINE' | 'HS6_EXACT' | 'HS6_AMBIGUOUS' | 'PLATFORM_CODE' | 'CATEGORY_PROXY' | 'CHAPTER_PROXY' | 'UNRESOLVED';

export type DutyCodeSource = 'request' | 'catalogue' | 'platform_code' | 'category_proxy' | 'chapter_proxy' | 'none';
export type DutyOriginSource = 'request' | 'catalogue' | 'entity_default' | 'unknown';
export type DutyDegradedReason = 'fx_rate_missing' | 'territory_content_missing' | 'content_unavailable' | 'internal_error';
export type DutyNotApplicableReason = 'no_customs_crossing' | 'ship_from_unknown';
export type DutyCollectionReason =
  | 'collected' | 'not_requested' | 'precision_too_low' | 'seller_responsible' | 'importer_of_record_unresolved'
  | 'regime_vat_at_checkout' | 'measures_not_evaluated';

/** Outcome of the duty calculation. */
export interface DutiesBlock {
  status: 'quoted' | 'not_applicable' | 'degraded' | 'disabled';
  /** Present when `status` is not `'quoted'`. */
  reason?: DutyNotApplicableReason | DutyDegradedReason | 'no_goods_lines' | 'credit_note' | 'classification_unresolved' | 'not_enabled';
  /** The duty content version the quote was computed from; omitted when degraded or not applicable. */
  contentVersion?: number;
  /** Present when any amount used the static FX table, which is not live. */
  fx?: { source: 'static' };
}

/** A measure family that exists but could not be evaluated; it blocks collection. */
export interface DutyNotEvaluated {
  familyCode: string;
  measureType: string;
  reason: 'not_in_force' | 'origin_unknown' | 'invalid_rate_expression';
  legalStatus?: string;
}

/** One duty measure applied to a line. `type` is content-driven and open (MFN, SECTION_301_LIST_4A, ...). */
export interface DutyMeasure {
  type: string;
  /** Decimal fraction (0.165 = 16.5%) for a pure ad valorem expression; null otherwise. */
  rate: number | null;
  rateExpression: DutyRateExpression;
  /** In the transaction currency, rounded to its minor unit. */
  amount: number;
  legalBasis: string | null;
  effectiveFrom: string;
}

/** Estimated duty for one line. Never part of the line's tax. */
export interface LineDuty {
  consignmentId: string;
  commodityCode: string | null;
  scheme: DutyCodeScheme | null;
  /** Present (true) only when the scheme was inferred because the request omitted `commodityCodeScheme`. */
  schemeInferred?: true;
  codeSource: DutyCodeSource;
  /** Null when a flat or zero regime set the duty. */
  precision: DutyPrecision | null;
  origin: string | null;
  originSource: DutyOriginSource;
  customsValue: number;
  /** Sum of `measures[].amount`, or the regime's allocated flat amount. */
  amount: number;
  measures: DutyMeasure[];
  notEvaluated: DutyNotEvaluated[];
  policyApplied?: 'modal' | 'highest';
  rateRange?: { min: number; max: number };
  /** Inputs that would tighten the estimate, e.g. weight or quantity for a per-kilogram duty. */
  missingInputs: string[];
  estimateReasons: DutyEstimateReason[];
}

/** A priced consignment. Everything here is an estimate and none of it is tax. */
export interface QuotedDutyConsignment {
  id: string;
  lineIds: string[];
  status: 'quoted';
  dispatchTerritory: string | null;
  destinationTerritory: string | null;
  customsStatus: 'free_circulation' | 'bonded';
  valuation: { basis: 'FOB' | 'CIF'; goods: number; freight: number; insurance: number; customsValue: number; currency: string } | null;
  /** The low-value regime that applied (EU IOSS or Special Arrangements up to EUR 150, UK GBP 135, ...), when one did. */
  regime: {
    code: string;
    name: string;
    basis: 'intrinsic_value' | 'consignment_value';
    thresholdAmount: number;
    thresholdCurrency: string;
    comparedValue: number;
    nearThreshold: boolean;
    consequence: { vat: 'checkout' | 'border' | 'none'; duty: 'tariff' | 'zero' | 'flat_per_item' | 'flat_per_order' };
    feeCode: string | null;
    taxTreatmentMismatch: boolean;
    mismatchReason?: 'shipping_in_tax_threshold' | 'fx_nominal_in_tax_threshold' | 'seller_not_ioss_registered';
    notes: string[];
  } | null;
  duty: { total: number; source: 'tariff' | 'regime' | 'fee_rule'; feeCode?: string; estimate: boolean };
  /** Import VAT/GST estimate. Under IOSS the VAT is already in `totalTax`, so `amount` is 0 with `collection: 'checkout'`. */
  importTax: {
    label: string | null;
    collection: 'checkout' | 'border' | 'uncollected' | 'none';
    base: number;
    rate: number | null;
    amount: number;
    baseIncludes: string[];
    sellerRegistrationRequired: boolean;
    notes: string[];
  } | null;
  /** Customs-authority fees (US Merchandise Processing Fee, ...). A seller cost, never part of the buyer's amount due. */
  fees: Array<{
    code: string;
    label: string;
    amount: number;
    currency: string;
    basis: 'flat' | 'percent' | 'percent_minimum' | 'percent_maximum';
    entryType: 'formal' | 'informal' | null;
    entryTypeAssumed: boolean;
    incidence: string;
  }>;
  /** Who is the importer of record: request, then incoterms (DDP seller, else buyer), then the account default, else unresolved. */
  responsibleParty: 'seller' | 'buyer' | 'unresolved';
  responsiblePartySource: 'request' | 'incoterms' | 'entityDefault' | 'regime' | 'unresolved';
  /** Short form of `collection.collected`. */
  collectedAtCheckout: boolean;
  collection: { requested: boolean; collected: boolean; reason: DutyCollectionReason };
  /** goods + freight + insurance + duty + import tax + fees. A pricing figure, never a charge. */
  landedCost: number;
  /** The buyer-payable estimate a checkout may add for this consignment; 0 unless `collectedAtCheckout`. */
  importChargesAtCheckout: number;
  sellerBorne: { duty: number; importTax: number; fees: number; total: number };
  precision: DutyPrecision | null;
  /** False means only "no modelled source of variance"; it is never a guarantee. */
  estimate: boolean;
  estimateReasons: DutyEstimateReason[];
  notEvaluated: DutyNotEvaluated[];
  fxSource: 'static' | null;
  sellerRegistrationGap: boolean;
}

/** The consignment could not be priced. Tax is unaffected. */
export interface DegradedDutyConsignment {
  id: string;
  lineIds: string[];
  status: 'degraded';
  reason: DutyDegradedReason;
  dispatchTerritory: string | null;
  destinationTerritory: string | null;
  customsStatus: 'free_circulation' | 'bonded';
  collectedAtCheckout: false;
  estimate: true;
}

export interface NotApplicableDutyConsignment {
  id: string;
  lineIds: string[];
  status: 'not_applicable';
  reason: DutyNotApplicableReason;
  dispatchTerritory: string | null;
  destinationTerritory: string | null;
}

/** One consignment, discriminated by `status`. */
export type DutyConsignment = QuotedDutyConsignment | DegradedDutyConsignment | NotApplicableDutyConsignment;

/** Duty totals across the quoted consignments. Estimates; none of it is part of `totalTax` or `totalAmountWithTax`. */
export interface DutiesSummary {
  totalDuty: number;
  totalImportTax: number;
  totalImportFees: number;
  /** goods + freight + insurance + duty + import tax + fees. A merchant pricing figure, never a charge. */
  totalLandedCost: number;
  /** Duty, import tax and fees the seller bears (seller-responsible consignments); never part of any amount due. */
  sellerBorneImportCosts: number;
  /** Present only when some consignment is `collectedAtCheckout`. Show it as its own line, "Estimated import charges"; never as tax. */
  importChargesAtCheckout: number;
  /** Present only alongside `importChargesAtCheckout`: `totalAmountWithTax` + `importChargesAtCheckout`. Charge this when present. */
  totalAmountDue: number;
}

/**
 * Estimated import duty, import VAT/GST and customs fees for a cross-border
 * consignment. Never included in `totalTax`/`totalAmountWithTax`; see
 * `summary.importChargesAtCheckout` for the one amount a checkout may add.
 * The response of `quoteDuties()`; on `calculateTax()` the same blocks are
 * `duties`, `consignments`, `lineItems[].duty` and the duty fields of
 * `summary`. Every figure is an estimate and is not guaranteed: reconcile any
 * difference with the carrier or broker invoice.
 */
export interface DutiesResult {
  /** Every amount is in this currency (the request's currency). */
  currency: string;
  duties: DutiesBlock;
  consignments?: DutyConsignment[];
  /** Only the lines that carry a duty block. */
  lineItems: Array<{ id: string; duty: LineDuty }>;
  summary?: Partial<DutiesSummary>;
}

/**
 * Body of `quoteDuties()`: the `calculateTax()` body without `commit`,
 * credit-note fields, `transactionDirection: 'purchase'` and `idempotencyKey`.
 * `duties.include` is implied.
 */
export type QuoteDutiesInput = Omit<TaxCalculateRequest, 'commit' | 'idempotencyKey' | 'transactionDirection' | 'documentStage' | 'duties'> & {
  duties?: Omit<DutiesRequest, 'include'> & { include?: true };
};

// ── Duties estimate and import settlement ─────────────────────────────────────

/** One product's identity and price for `estimateDuties()`. Identify it with at least one of `commodityCode`, `classificationCodes`, `productCode`/`sku`, `taxCategory`/`slug`; price it with `unitPrice` (times `quantity`) or `amount`. */
export interface DutiesEstimateProductInput {
  commodityCode?: string;
  /** Scheme of `commodityCode`; inferred from its length when omitted. */
  commodityCodeScheme?: DutyCodeScheme;
  classificationCodes?: Array<{ system: string; code: string }>;
  /** Catalogue product code: its stored commodity code and origin are used when the request carries none. */
  productCode?: string;
  /** Alias of `productCode`. */
  sku?: string;
  /** Tax category slug: a category-level proxy when no code resolves (lower precision). */
  taxCategory?: string;
  /** Alias of `taxCategory`. */
  slug?: string;
  productName?: string;
  /** ISO 3166-1 alpha-2. Never inferred from `shipFrom`; a missing origin lowers precision. */
  countryOfOrigin?: string;
  /** Price of one unit, excluding tax. Use this or `amount`. */
  unitPrice?: number;
  quantity?: number;
  /** Line total, excluding tax. Use this or `unitPrice`. */
  amount?: number;
  /** Per-UNIT weight. */
  weight?: { value: number; unit: 'kg' | 'g' | 'lb' | 'oz' };
}

export interface DutiesEstimateDestinationInput {
  country: string;
  /** State or province; required for a US destination. */
  region?: string;
  postalCode?: string;
}

/** Body of `estimateDuties()` (POST /v1/duties/estimate): one product priced across up to 20 destinations. Unknown fields are rejected with 422. */
export interface EstimateDutiesInput {
  /** ISO 4217. The price, freight and insurance are in it and every amount returned is in it. */
  currency: string;
  product: DutiesEstimateProductInput;
  shipFrom?: TaxCalcShipFrom;
  incoterms?: 'EXW' | 'FCA' | 'FAS' | 'FOB' | 'CFR' | 'CIF' | 'CPT' | 'CIP' | 'DAP' | 'DPU' | 'DDP';
  importerOfRecord?: 'SELLER' | 'BUYER';
  insurance?: { amount: number; currency?: string };
  /** Freight charged to the destination, in the request currency. */
  freight?: { amount: number };
  duties?: { defaultCountryOfOrigin?: string; ratePolicyForHs6?: 'modal' | 'highest' };
  /** 1 to 20 destinations, without repeats. */
  destinations: DutiesEstimateDestinationInput[];
  /** partner_calc keys only (required there). */
  supplier?: TaxCalcPartyInput;
  /** partner_calc keys only (required there). */
  sellerRegistrationContext?: Record<string, unknown>;
  /** partner_calc keys only (required there). */
  partnerMerchantId?: string;
}

/** What the product resolved to; taken from the first destination that produced a duty for it. */
export interface DutiesEstimateProduct {
  commodityCode: string | null;
  scheme: string | null;
  codeSource: DutyCodeSource;
  precision: DutyPrecision | null;
  countryOfOrigin: string | null;
  originSource: DutyOriginSource | null;
}

/**
 * One destination's estimate. `duties`, `consignments` and `summary` are exactly what `quoteDuties()` returns for the
 * one-line cart. `status` `degraded` never fails the call: `reason` `destination_rejected` carries an `error`.
 */
export interface DutiesEstimateDestination {
  destination: DutiesEstimateDestinationInput;
  status: 'quoted' | 'degraded' | 'not_applicable';
  /** Present unless `status` is `quoted`. */
  reason?: string;
  error?: string;
  duties: DutiesBlock;
  consignments?: DutyConsignment[];
  /** The product line's duty. */
  duty?: LineDuty;
  summary?: Partial<DutiesSummary>;
}

export interface DutiesEstimateResult {
  currency: string;
  product: DutiesEstimateProduct;
  /** In request order. */
  destinations: DutiesEstimateDestination[];
}

/**
 * Body of `eraseCustomerAddressData()`: name the calculation by `calculationId` or by the order `reference` it was committed under,
 * exactly one of the two.
 */
export interface AddressErasureInput {
  /** The calculation id (cl_calc_ prefix). */
  calculationId?: string;
  /** The order reference: the merchantRef, or the idempotency key such as `woo-order-123` or `shopify-<shop>-<id>`. Credit notes pointing at it are included. */
  reference?: string;
  /** `street` (default) removes the address lines and the customer display name; `full` also removes the city. */
  level?: 'street' | 'full';
}

/** Result of `eraseCustomerAddressData()`. Amounts, tax, jurisdiction, region, postal code and country are never changed. */
export interface AddressErasureResult {
  ok: true;
  level: 'street' | 'full';
  /** Sale calculations matched: the order plus any credit notes pointing at it. */
  matched: number;
  /** Matched calculations that held address data and were erased. */
  redacted: number;
  /** Matched calculations that held none (already erased, or never carried it). */
  alreadyClean: number;
  /** Matched purchases, which are not touched. */
  skippedPurchases: number;
  /** Calculation lines whose stored address-check snapshot was erased. */
  lineItemsRedacted: number;
  /** Shared address-lookup cache rows removed for the erased addresses. */
  cacheEntriesRemoved: number;
  /** The calculations that were changed. */
  calculationIds: string[];
  /** More than 500 calculations matched; the first 500 were erased. */
  truncated: boolean;
}

/** Body of `recordImportSettlement()`: what customs or the carrier actually charged after clearance. */
export interface ImportSettlementInput {
  /** The customs entry or declaration number; with the calculation and consignment it is the idempotency key. */
  entryNumber: string;
  /** YYYY-MM-DD. */
  entryDate?: string;
  /** A consignment id from the calculation's duties block; optional when exactly one consignment was quoted. */
  consignmentId?: string;
  actual: {
    duty: number;
    /** Actual import VAT or GST. */
    importTax: number;
    /** Actual customs and authority fees. */
    fees: number;
    /** Must equal the calculation's currency. No conversion is performed. */
    currency: string;
  };
  /** Per-line actual duty; each `lineId` must be a duty line of the consignment. */
  lines?: Array<{ lineId: string; duty: number }>;
  notes?: string;
}

export interface ImportSettlementAmounts { duty: number; importTax: number; fees: number; total: number }
export interface ImportSettlementVarianceComponent {
  /** actual minus estimated; positive means customs charged more. */
  amount: number;
  /** amount / estimate * 100; null when the estimate was 0. */
  percent: number | null;
}

/** A stored settlement. Facts only: it never changes the calculation, its tax or the entity's tax obligations. */
export interface ImportSettlement {
  id: string;
  calculationId: string;
  consignmentId: string;
  entryNumber: string;
  entryDate: string | null;
  currency: string;
  destinationTerritory: string | null;
  precisionAtQuote: string | null;
  estimated: ImportSettlementAmounts;
  actual: ImportSettlementAmounts;
  variance: { duty: ImportSettlementVarianceComponent; importTax: ImportSettlementVarianceComponent; fees: ImportSettlementVarianceComponent; total: ImportSettlementVarianceComponent };
  /** True when the actual total did not exceed the estimated total. */
  withinEstimate: boolean;
  lines?: Array<{ lineId: string; estimatedDuty: number; actualDuty: number; varianceDuty: number; variancePct: number | null }>;
  notes: string | null;
  createdAt: string;
}

export interface ImportSettlementResult {
  settlement: ImportSettlement;
  /** True when the same entry was already recorded with the same actuals and the stored settlement is returned. */
  replayed: boolean;
}

export interface ImportSettlementList {
  calculationId: string;
  currency: string | null;
  settlements: ImportSettlement[];
  summary: {
    count: number;
    /** Amounts are never added across currencies. */
    byCurrency: Array<{ currency: string; count: number; estimated: number; actual: number; variance: number; variancePercent: number | null; withinEstimateCount: number }>;
  };
}

export interface ImportSettlementVarianceParams {
  /** YYYY-MM-DD, on the entry date. */
  from?: string;
  to?: string;
  /** Destination customs territory id, e.g. `EU`, `GB`, `US`. */
  destination?: string;
  /** Precision tier at quote time, e.g. `TARIFF_LINE`. */
  precision?: string;
}

export interface ImportSettlementVariance {
  filters: { from: string | null; to: string | null; destination: string | null; precision: string | null };
  groups: Array<{
    destinationTerritory: string | null;
    precision: string | null;
    count: number;
    withinEstimateCount: number;
    meanVariancePercent: number | null;
    medianVariancePercent: number | null;
    byCurrency: Array<{ currency: string; count: number; estimated: number; actual: number; variance: number }>;
  }>;
}

// ── Filings (tax returns) ───────────────────────────────────────────────────────────────────────────────
// Routes: /v1/filings/*, /v1/filings/setups, /v1/tax/registrations/{id}/filing and /v1/filings/upload/*.
// The key needs the `filings` product; reads accept a read key, every POST/PUT/DELETE needs a write key. Account-scoped
// keys pass an entityId (sent as x-entity-id). Display labels (statusLabel, nextStepLabel, ...) are written to be shown as is.

/** A live return (id `ret_...`) only ever has IN_PREPARATION, READY_FOR_APPROVAL, APPROVED, FILED or NEEDS_ATTENTION. */
export type FilingStatus =
  | 'DRAFT' | 'PENDING_APPROVAL' | 'PAUSED' | 'APPROVED' | 'SUBMITTED' | 'FILED' | 'NOT_FILED'
  | 'IN_PREPARATION' | 'READY_FOR_APPROVAL' | 'NEEDS_ATTENTION';

export interface FilingAllowedActions {
  approve: boolean;
  undoApproval: boolean;
  pause: boolean;
  resume: boolean;
  skip: boolean;
  editPrepayment: boolean;
}

/** Why `pause.canPause` is false. */
export type FilingPauseCode =
  | 'NOT_AWAITING_APPROVAL' | 'PAUSE_NOT_ALLOWED' | 'ALREADY_PAUSED' | 'PAUSE_PAST_CUTOFF' | 'PAUSE_LIMIT_REACHED' | 'FORBIDDEN' | 'PLAN_REQUIRED';

/** `pause` on a live return: show the sentences as they are; offer pause and resume only when `canPause` and `canResume` say so. */
export interface FilingPauseInfo {
  canPause: boolean;
  canPauseCode: FilingPauseCode | null;
  canPauseReason: string | null;
  canResume: boolean;
  canResumeReason: string | null;
  isPaused: boolean;
  /** The last day of the open pause (yyyy-mm-dd). */
  pausedUntil: string | null;
  pausedUntilLabel: string | null;
  /** Pauses the organisation has left in the last 12 months; null when the return is not waiting for approval. */
  pausesRemaining: number | null;
  pausesPerYear: number | null;
  /** Present only while `canPause`: the dates the last day of a pause may be chosen from (yyyy-mm-dd). */
  allowedEnd?: { earliest: string; latest: string; earliestLabel: string; latestLabel: string; maxDays: number } | null;
  /** Present only while `canPause`: the wording to show before pausing. */
  confirmation?: { title: string; body: string; confirmLabel: string } | null;
}

export interface FilingSummary {
  /** `fil_...`, or `ret_<number>` for a return read live. */
  id: string;
  /** True for a return read live (id `ret_...`): it can be approved, paused and resumed; every other action answers 404. */
  live?: boolean;
  /** Live returns only: one plain sentence on what happens next while the return waits for approval (the review date, a pause, ...). Null when nothing is pending. Show as is. */
  reviewLabel?: string | null;
  /** Live returns only, absent when it could not be read: what the customer may do about pausing. Every sentence is display text. */
  pause?: FilingPauseInfo;
  /** A country code (`GB`, `DE`), a state (`US_CA`) or an EU scheme: `EU` (EU sales), `EN` (sellers outside the EU), `XM` (imports). Show `jurisdictionLabel`. */
  jurisdictionId: string;
  returnType: string;
  /** `2026-09`, `2026-Q3` or `yyyy-MM-dd_yyyy-MM-dd`. Null only for a live return whose period is not known yet. */
  periodKey: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  dueDate: string | null;
  /** Stored returns only. */
  filingClass?: string;
  /** Live returns only: the return is a nil return. */
  isNil?: boolean;
  /** Live returns only. */
  paymentDeadline?: string | null;
  paymentDeadlineLabel?: string | null;
  /** Live returns only, omitted when it could not be determined: the return covers a period before the filing start. */
  backdated?: boolean;
  /** Live returns only: the amount with its currency, "Nil return", or null while it is not calculated. Show as is. */
  amountLabel?: string | null;
  status: FilingStatus;
  /** Display text for `status`; render it as is. */
  statusLabel: string;
  jurisdictionLabel: string;
  periodLabel: string;
  dueDateLabel: string | null;
  /** What happens next, e.g. "Approves automatically on 5 Oct, 23:59 UTC". Null when nothing is pending. */
  nextStepLabel: string | null;
  paymentStatus: string;
  currency: string;
  /** Null for a live return whose amount is not calculated yet. */
  amountDue: number | null;
  /** Stored returns only. */
  taxCollected?: number;
  /** Stored returns only. Send it back with every action; a mismatch is 409 FILING_STALE. */
  snapshotVersion?: number;
  pauseEndsAt?: string | null;
  /** For a live return, `label` says what to do and by when ("Approve before 5 Oct 2026"). */
  actionNeeded: Array<{ code: string; label: string }>;
  /** A live return only has `approve`, `pause` and `resume`; the other actions are absent. */
  allowedActions: Partial<FilingAllowedActions>;
}

/** A document of a live return. Download it with `downloadFilingDocument`. */
export interface FilingDocument {
  id: string;
  name: string;
  /** Display text for the kind of document. */
  label: string;
  downloadPath: string;
}

/** The detail of a stored return has everything below `documents`; a live return has `approveConfirmation` (when approvable) and `documents` instead. */
export interface FilingDetail extends FilingSummary {
  /** Live returns only, present only when `allowedActions.approve` is true: the wording to show before approving. */
  approveConfirmation?: { title: string; body: string; confirmLabel: string };
  /** Live returns only. */
  documents?: FilingDocument[];
  contentMissing?: boolean;
  totals?: Record<string, number>;
  lines?: Array<{ rate: number | null; rateLabel: string; [key: string]: unknown }>;
  totalLine?: Record<string, unknown> | null;
  adjustments?: Array<Record<string, unknown>>;
  /** What the return includes and excludes, in words. */
  scopeNotes?: string[];
  approval?: { by: 'customer' | 'system' | null; at: string | null; channel: string | null };
  policy?: Record<string, unknown>;
  payment?: { status: string; method: string | null; initiatedOn: string | null; nothingToPay: boolean; note: string | null };
  bank?: { required: boolean; account: { last4: string } | null };
  filed?: { confirmationNumber: string | null; filedAmount: number | null; differenceReason: string | null; proofAvailable: boolean };
  autoApproveBlockers?: string[];
  timeline?: Array<{ type: string; label: string; at: string; actor: 'customer' | 'system' | 'operations' }>;
}

export interface ListFilingsParams {
  /**
   * open = every return not yet filed (backdated included), soonest due date first; filed = every filed return;
   * upcoming = open go-forward returns; backdated = catch-up returns.
   */
  view?: 'open' | 'upcoming' | 'filed' | 'backdated';
  /** true = only backdated returns, false = only returns that are not backdated. Combined with `view` by AND. */
  backdated?: boolean;
  status?: string;
  /** e.g. US_CA */
  jurisdictionId?: string;
  /** 1 to 100, default 25. */
  limit?: number;
  offset?: number;
  /** Required for account-scoped keys. */
  entityId?: string;
}

export interface ListFilingsResponse {
  ok: boolean;
  filings: FilingSummary[];
  total: number;
  limit: number;
  offset: number;
  /** True when the list was read live. */
  live?: boolean;
  /** Live list only: wording for an empty list, chosen by the view and backdated filter. Show it as is. */
  emptyState?: { title: string; body?: string };
}

export interface GetFilingResponse {
  ok: boolean;
  filing: FilingDetail;
}

/** Response of approve, undo, pause, resume, skip and prepayment (approve, pause and resume of a live return carry `message` and the refreshed return). `alreadyApplied` is true when the filing already held that state. */
export interface FilingActionResponse {
  ok: boolean;
  alreadyApplied?: boolean;
  /** Approving, pausing or resuming a live return: display text for the result. Show it as is. */
  message?: string;
  /** A live return answers with the full refreshed detail (including `documents`). */
  filing: FilingSummary & Partial<FilingDetail>;
}

export interface FilingChangeRequest {
  at: string;
  message: string;
}

export interface ListFilingChangeRequestsResponse {
  ok: boolean;
  changeRequests: FilingChangeRequest[];
}

export interface FilingBankAccountResponse {
  ok: boolean;
  /** Null when no account is on file. Only the last four digits are ever returned. */
  bankAccount: {
    id: string;
    holderName: string;
    routingLast4: string;
    accountLast4: string;
    accountType: string | null;
    country: string;
    currency: string;
    verifiedAt: string | null;
    createdAt: string;
  } | null;
}

export interface GenerateSandboxFilingInput {
  /** A registration whose filing frequency is set (from listRegistrations). */
  registrationId: string;
  /** Monthly "2026-09" or quarterly "2026-Q3". Omitted: the most recent closed period. */
  periodKey?: string;
  entityId?: string;
}

export type FilingSetupState = 'NOT_SET_UP' | 'REQUESTED' | 'ENABLED' | 'STOPPED_AFTER';

/** Whether the account may set up filing now (a subscription is required once billing is live; sandbox is exempt). */
export interface FilingAccess {
  canSetUp: boolean;
  /** The sentence to show; null when canSetUp. Equals the 402 message. */
  message: string | null;
  subscribeUrl: string | null;
  subscribeLabel: string | null;
}

export interface FilingSetupSummary {
  registrationId: string;
  jurisdictionId: string;
  jurisdictionLabel: string;
  registrationLabel: string;
  state: FilingSetupState;
  stateLabel: string;
  nextStep: 'SET_UP' | 'ADD_PAYMENT_ACCOUNT' | 'WAIT_FOR_ONBOARDING' | 'NONE' | 'RESTART';
  nextStepLabel: string | null;
  actionLabel: string | null;
  frequencyLabel: string | null;
  startPeriodLabel: string | null;
  eligible: boolean;
  ineligibleReason: string | null;
}

export interface ListFilingSetupsResponse {
  ok: boolean;
  filingAccess: FilingAccess;
  setups: FilingSetupSummary[];
}

export interface FilingPeriodOption {
  /** YYYY-MM or YYYY-Qn */
  key: string;
  label: string;
  startsOn: string;
  endsOn: string;
  /** True when the due dates were unavailable and the approximation was used. */
  estimated?: boolean;
}

export interface FilingStartOptions {
  earliestStartLabel: string;
  earliestStartNote?: string;
  firstAvailable: FilingPeriodOption;
  /** The next 8 periods after firstAvailable. */
  later: FilingPeriodOption[];
}

export interface FilingSetup {
  filingAccess: FilingAccess;
  registrationId: string;
  state: FilingSetupState;
  frequencyCode: string | null;
  proposedStartDate: string | null;
  startChoice: 'asap' | 'later' | 'backdated' | null;
  startPeriodKey: string | null;
  startPeriodLabel: string | null;
  frequencyOptions: Array<{ code: string; label: string; description: string }>;
  /** `fallback` while the tax authority source is unreachable: Monthly, Quarterly and Quarterly with prepayments, with estimated start periods. */
  frequencyOptionsSource: 'live' | 'fallback';
  startOptionsByFrequency: Record<string, FilingStartOptions>;
  frequencyQuestion: string;
  frequencyHelp: string;
  frequencyWarning: string;
  frequencyAttestationLabel: string;
  startQuestion: string;
  canStart: boolean;
  startBlockedReason: string | null;
}

export interface GetRegistrationFilingSetupResponse {
  ok: boolean;
  filingSetup: FilingSetup;
}

/** Request filing: frequencyCode from frequencyOptions[].code, attested, and a start. `later` also needs startPeriodKey. */
export interface RequestFilingSetupInput {
  frequencyCode: string;
  frequencyAttested: true;
  startChoice: 'asap' | 'later';
  startPeriodKey?: string;
}

/** Move the first filing period later (YYYY-MM-DD), before it has been prepared. */
export interface DeferFilingSetupInput {
  deferFirstPeriodTo: string;
}

/** Stop filing from the next period. */
export interface StopFilingSetupInput {
  stop: true;
}

/** Exactly one of the three bodies. */
export type UpdateRegistrationFilingSetupInput = RequestFilingSetupInput | DeferFilingSetupInput | StopFilingSetupInput;

export type FilingUploadMonthState = 'not_open' | 'open' | 'processing' | 'done' | 'errors' | 'closed' | 'locked' | 'unavailable';

export interface FilingUploadWindow {
  state: 'not_yet_open' | 'open' | 'closed' | 'locked';
  opensAt: string;
  /** The end (23:59 UTC) of the day the return is approved automatically: the 5th of the following month by default. */
  closesAt: string | null;
  lockReason: 'filing_approved' | 'filing_submitted' | 'return_submitted' | null;
}

export interface FilingUploadDeclaration {
  /** Send this back as declarationVersion. */
  version: string;
  text: string;
}

export interface FilingUploadFile {
  id: string;
  name: string;
  sizeBytes: number;
  /** `system` is the file of transactions Clearvo calculated for you; it cannot be deleted. */
  source: 'customer' | 'system';
  system: boolean;
  deletable: boolean;
  note?: string;
  uploadedAt: string;
  /** uploaded = not processed yet; processed; had_errors = a row has an error, so the whole file is not used (see the error report); failed. */
  status: 'uploaded' | 'processed' | 'had_errors' | 'failed';
  statusLabel: string;
  /** Counts are null until the file has been processed. */
  transactionCount: number | null;
  errorCount: number | null;
  warningCount: number | null;
  errorReportAvailable: boolean;
  errorReportLabel: string | null;
}

export interface FilingUploadMonthSummary {
  /** yyyy-MM */
  period: string;
  periodLabel: string;
  kind: string;
  state: FilingUploadMonthState;
  stateLabel: string;
  windowLabel: string | null;
  window: FilingUploadWindow;
}

export interface FilingUploadMonth extends FilingUploadMonthSummary {
  message: string | null;
  contactUrl?: string;
  confirmation: { confirmedAt: string; confirmedBy: string; declarationVersion: string } | null;
  declaration: FilingUploadDeclaration;
  counts: { transactions: number; errors: number; warnings: number };
  canUpload: boolean;
  /** False while any file has errors (and `message` says what to do; `contactUrl` for a file prepared for you). */
  canConfirm: boolean;
  allowedActions: { upload: boolean; delete: boolean; process: boolean };
  files: FilingUploadFile[];
}

export interface ListFilingUploadMonthsResponse {
  ok: boolean;
  /** False until the business profile is set up for filing. */
  linked: boolean;
  months: FilingUploadMonthSummary[];
  openPeriod?: string | null;
  message?: string;
}

export interface GetFilingUploadMonthResponse {
  ok: boolean;
  month: FilingUploadMonth;
}

export interface UploadFilingDataFileInput {
  /** File name including the extension: .csv, .xlsx or .xls. */
  fileName: string;
  /** The file content, up to 25 MB. */
  content: Blob | ArrayBuffer | Uint8Array | string;
  /** Defaults from the extension. */
  contentType?: string;
}

export interface UploadFilingDataFileResponse {
  ok: boolean;
  file: FilingUploadFile;
}

export interface DeleteFilingDataFileResponse {
  ok: boolean;
  deleted: boolean;
  id: string;
}

/** The body of POST /v1/filings/upload/months/{month}/process. */
export interface ProcessFilingUploadMonthInput {
  /** Must be true: the person confirming accepted the declaration text (month.declaration.text). */
  declarationAccepted: boolean;
  /** month.declaration.version as shown with the month. A stale version is 422 DECLARATION_VERSION_MISMATCH. */
  declarationVersion: string;
}

/** 202 while processing runs (poll getFilingUploadMonth until state is done or errors); 200 with alreadyApplied when nothing changed. */
export interface ProcessFilingUploadMonthResponse {
  ok: boolean;
  alreadyApplied?: boolean;
  month: FilingUploadMonth;
}

export interface FilingUploadErrorReportResponse {
  ok: boolean;
  name: string;
  /** A fresh download link, new on every call. Do not store it. */
  url: string;
  /** Text to show on the download link, as is. */
  label: string;
}

export interface FilingUploadTemplate {
  version: number;
  name: string;
  dateFormat: string;
  decimalSeparator: string;
  columns: Array<{ column: string; required: boolean; format: string; example: string; guide: string }>;
}

export type FilingUploadTemplateFormat = 'csv' | 'xlsx' | 'json';

// ── Integration tests (test runs and test cases, sandbox only) ──────────────────

export type TestRunStatus = 'queued' | 'running' | 'passed' | 'failed' | 'waiting' | 'cancelled';
export type TestCaseScope = 'standard' | 'added_for_you' | 'your_organisation';
export type TestCaseVerification = 'auto' | 'self_attested' | null;

export interface StartTestRunInput {
  name?: string;
  /** Run only tests carrying one of these tags (default ["automatic"]). */
  tags?: string[];
  /** Run only these tests (ids from listTestCases). */
  caseIds?: string[];
  /** How long the run may wait for your integration to act, 1 to 1440 minutes (default 10). */
  deadlineMinutes?: number;
  /** Retrying with the same key returns the same run (`idempotent: true`). */
  idempotencyKey?: string;
}

export interface StartTestRunResponse {
  runId: string;
  name: string;
  status: TestRunStatus;
  startedAt: string;
  deadlineAt: string;
  links: { self: string };
  /** Present (true) when the same idempotency key already started this run. */
  idempotent?: boolean;
  disclaimer?: string;
}

export interface TestRunSummary {
  passed: number;
  failed: number;
  waiting: number;
  notRun: number;
  notApplicable: number;
  autoVerified: number;
  selfAttested: number;
  required: number;
  requiredPassed: number;
  requiredExcluded: number;
  skipped: number;
}

export interface TestRunCaseResult {
  caseId: string;
  caseVersion: number;
  title: string;
  group: string;
  required: boolean;
  scope: TestCaseScope;
  outcome: string;
  verification: TestCaseVerification;
  reasonCode: string | null;
  reason: string | null;
  firedAt: string | null;
  resolvedAt: string | null;
  windowEndsAt: string | null;
  /** Ids and metadata only. */
  evidence: Record<string, unknown>;
}

export interface TestRun {
  runId: string;
  name: string;
  status: TestRunStatus;
  startedAt: string;
  completedAt: string | null;
  deadlineAt: string;
  summary: TestRunSummary;
  cases: TestRunCaseResult[];
  notApplicable: Array<{ caseId: string; title: string; reason: string }>;
  disclaimer: string;
}

export type TestRunComparison = 'match' | 'mismatch' | 'undecided';

export interface TestRunRecordCase {
  caseId: string;
  caseVersion: number;
  /** sha256 hex of the test's definition. */
  definitionHash: string;
  title: string;
  group: string;
  scope: TestCaseScope;
  required: boolean;
  expected: string;
  actual: string;
  comparison: TestRunComparison;
  outcome: 'passed' | 'failed' | 'waiting' | 'not_run';
  verification: TestCaseVerification;
  reasonCode: string | null;
  attempt: number;
  firedAt: string | null;
  resolvedAt: string | null;
  /** Ids and metadata only. */
  evidence: Record<string, unknown>;
}

/** The record of one test run to keep (GET /test-runs/{id}/export). */
export interface TestRunRecord {
  format: 'test-run-record';
  version: number;
  environment: 'sandbox';
  run: {
    runId: string;
    name: string;
    status: TestRunStatus;
    startedAt: string | null;
    completedAt: string | null;
    summary: TestRunSummary;
  };
  cases: TestRunRecordCase[];
  notApplicable: Array<{ caseId: string; title: string; reason: string }>;
  disclaimer: string;
  bodiesNote: string;
  /** sha256 hex of the record's content. */
  contentDigest: string;
  exportedAt: string;
}

export interface ListTestRunsResponse {
  runs: Array<Partial<TestRun> & { runId: string; name: string; status: TestRunStatus }>;
  disclaimer?: string;
}

export interface TestCase {
  caseId: string;
  caseVersion: number;
  title: string;
  group: string;
  scope: TestCaseScope;
  required: boolean;
  tags: string[];
  /** True when you skipped this test: it is not run and counts nowhere. */
  skipped: boolean;
  applicable: boolean;
  notApplicableReason: string | null;
  /** `auto` = the platform checks it; `attest_only` = you mark it done by hand in the dashboard. */
  verifiability: 'auto' | 'attest_only';
  steps: string[];
  expected: string;
}

export interface TestCaseSkipResult {
  caseId: string;
  skipped: boolean;
}

export interface ListTestCasesResponse {
  cases: TestCase[];
  disclaimer?: string;
}

export interface CreateTestCaseInput {
  title: string;
  steps: string[];
  expected: string;
  description?: string;
  /** Optional check the platform runs; kinds and params come from getTestCaseCatalogue(). */
  check?: { kind: string; params: Record<string, unknown> };
  appliesWhen?: { direction?: 'any' | 'sale' | 'purchase'; countries?: string[] };
}

export type UpdateTestCaseInput = Partial<CreateTestCaseInput>;

export interface TestCaseWriteResponse {
  id: string;
  verifiability: 'auto' | 'attest_only';
  verifiabilityLabel: string;
  disclaimer?: string;
}

export interface TestCaseCatalogue {
  checks: Array<{ kind: string; label: string; params: Array<Record<string, unknown>> }>;
  appliesWhen: {
    directions: Array<{ value: string; label: string }>;
    countries: Array<{ value: string; label: string }>;
  };
  limits: { titleMax: number; textMax: number; stepsMax: number; casesMax: number; casesUsed: number };
  disclaimer?: string;
}

/** Query for listing tax number checks (GET /v1/tax-numbers/lookups). */
export interface ListTaxNumberLookupsParams {
  countryCode?: string;
  valid?: boolean;
  /** YYYY-MM-DD, checks on or after this date. */
  from?: string;
  /** YYYY-MM-DD, checks on or before this date. */
  to?: string;
  /** 1-based page, default 1. */
  page?: number;
  /** Rows per page, 1 to 100, default 50. */
  limit?: number;
}

/** One stored tax number check, including the authority's reference number. */
export interface TaxNumberLookup {
  id: string;
  countryCode: string;
  taxNumber: string;
  rawTaxNumber: string;
  registryType: string;
  formatValid: boolean;
  formatError: string | null;
  authorityChecked: boolean;
  authorityValid: boolean | null;
  authorityName: string | null;
  authorityAddress: string | null;
  /** The authority's reference number for the check. */
  authorityRequestId: string | null;
  /** The date the authority gives for the check (ISO 8601). */
  authorityRequestDate: string | null;
  authorityStatus: string | null;
  checkedAt: string;
  authorityCheckedAt: string | null;
  entityId: string | null;
}

export interface ListTaxNumberLookupsResponse {
  lookups: TaxNumberLookup[];
  pagination: { total: number; page: number; limit: number; pages: number; hasNext: boolean; hasPrev: boolean };
  /** Last 30 days. */
  stats: { total30d: number; valid30d: number; validRate: number; countriesCovered: number };
}

export interface TaxNumberCheckHistoryItem {
  taxNumber: string;
  /** Derived from the number's prefix when omitted. */
  countryCode?: string;
  /** Restrict to one registry type (for example `vat`); all types when omitted. */
  registryType?: string;
}

export interface TaxNumberCheckHistoryRequest {
  /** Up to 500 numbers. */
  items: TaxNumberCheckHistoryItem[];
  /** YYYY-MM-DD or an ISO timestamp the answer is for; now when omitted. */
  asOf?: string;
  /** Also return every stored check, oldest first. */
  includeChecks?: boolean;
}

/** One stored authority check. */
export interface TaxNumberStoredCheck {
  checkedAt: string;
  valid: boolean;
  /** The authority's reference number (the proof), or null when it issued none. */
  checkReference: string | null;
  registryType: string;
  source: string;
  /** Registered name the authority returned, when stored. */
  name?: string | null;
  address?: string | null;
  status?: string | null;
  /** The date the authority gives for the check. */
  requestDate?: string | null;
}

export interface TaxNumberApplicableCheck extends TaxNumberStoredCheck {
  /** Days between the check and `asOf` (negative = before it). */
  daysFromAsOf: number;
}

export interface TaxNumberCheckHistoryResult {
  index: number;
  countryCode: string;
  taxNumber: string;
  /** The check that applies on `asOf`, or null when none lies within the window. */
  applicable: TaxNumberApplicableCheck | null;
  /** Every stored check, oldest first. Present only when requested. */
  checks?: TaxNumberStoredCheck[];
  error?: string;
}

export interface TaxNumberCheckHistoryResponse {
  asOf: string;
  applicableWindowDays: number;
  total: number;
  results: TaxNumberCheckHistoryResult[];
}
