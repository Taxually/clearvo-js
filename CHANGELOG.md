# Changelog

Packages in this repo are versioned independently. Dates are release-prep dates; the product owner publishes to npm automatically (see "Releasing" in the README).

**2026-10-16 release: `@clearvo/sdk` 0.5.0, `@clearvo/mcp` 0.6.0, `@clearvo/cli` 0.5.0** (previous npm versions: 0.4.0, 0.5.0, 0.4.0). One combined minor release of every "Unreleased" block below (including live Filings pause and resume); all of their backend changes are deployed to production. Type-level change to read before upgrading: several `FilingDetail` and `FilingSummary` fields are now optional or nullable because a live return (id `ret_...`) does not carry them (see the first block). Runtime behaviour for stored returns is unchanged.

**2026-11-10 release: `@clearvo/sdk` 0.7.0, `@clearvo/mcp` 0.8.0, `@clearvo/cli` 0.7.0** (previous npm versions: 0.6.0, 0.7.0, 0.6.0). One combined minor release of the "Unreleased" blocks below (fix an invoice with one call, opt-in platform rules, retry with master data, country coverage list); all of their backend changes are live in production. **Type-level breaking change:** `seller` is removed from `TaxCalculateRequest` (SDK) and the `calculate_tax` input schema (MCP); send `supplier` instead.

## Unreleased — France e-reporting rounding adjustment wording (docs-only patch)

The setting `reconcileBaseToVatReturn` is unchanged (same name, same behaviour). Its descriptions now call it what it is, a rounding adjustment that makes each daily line's taxable base match its VAT amount at the applicable rate, instead of a reconciliation to the VAT return.

- SDK: doc comments on `reconcileBaseToVatReturn`, `roundingAdjustment`, `sentTaxableBase`, `ReportingAggregateRounding` and `updateReportingObligations`. No type or runtime change.
- MCP: `get_reporting_obligations`, `update_reporting_obligations` and `list_reporting_batches` tool text.
- CLI: not needed, no change.
- npm release needs: patch bump `@clearvo/sdk` 0.18.1 and `@clearvo/mcp` 0.19.1 (on npm today: 0.18.0, 0.19.0); publish runs from CI after merge. Not published.

## Unreleased — France e-reporting rounding adjustment (publish after the backend PR is live)

A new per-entity setting, `reconcileBaseToVatReturn` (France e-reporting only, off by default), reports each daily B2C aggregate line with the taxable base the VAT return derives (VAT divided by the rate, rounded) so the e-reporting base reconciles to the return. Tax amounts and transactions never change.

- SDK: `ReportingObligation.reconcileBaseToVatReturn` (`boolean | null`, null for other regimes; also `vatRegime` and `vatRegimeOptions` for fr_ereporting) and the same field on the `updateReportingObligations` object form (an already-enabled regime must also send its current `enabled`, `effectiveFrom` and `vatRegime`; any other regime is refused `RECONCILE_BASE_FR_ONLY`). `ReportingBatchDetail.aggregate` is now typed: `aggregate.rounding` (per-currency total adjustment and days adjusted, null when the setting is off) and, on each `drilldown.b2cAggregates` line, optional `sentTaxableBase` and `roundingAdjustment` (`taxableBase` is then the reported base).
- MCP: `get_reporting_obligations`, `update_reporting_obligations` and `list_reporting_batches` descriptions and the `obligations` input schema document the setting and the new batch fields.
- CLI: not needed, the CLI has no reporting-obligations or batch-detail command.
- npm release needs: minor bump `@clearvo/sdk` 0.18.0, `@clearvo/mcp` 0.19.0, `@clearvo/cli` 0.18.0 (on npm today: 0.17.0, 0.18.0, 0.17.0); publish runs from CI after the backend release. Not published.

## Unreleased — monthly per-state tax summary (publish after the backend PR is live)

`GET /v1/tax/calculations/summary?month=YYYY-MM` returns the entity's sale calculations for one calendar month totalled per country, region (US state) and currency: count, sales before tax, tax and total including tax, plus a total per currency (currencies are never added together). It lets you check a tax return against Clearvo without exporting and summing the transactions.

- SDK: `getTaxCalculationSummary(month)` and the `TaxCalculationJurisdictionSummaryResponse`, `TaxCalculationSummaryRow` and `TaxCalculationSummaryTotal` types.
- MCP: new read-only tool `summarize_tax_calculations_by_jurisdiction` (input `month`).
- CLI: `clearvo calculations summary --month 2026-11` prints a table; `--json` prints the raw response.
- npm release needs: minor bump `@clearvo/sdk` 0.17.0, `@clearvo/mcp` 0.18.0, `@clearvo/cli` 0.17.0 (on npm today: 0.16.0, 0.17.0, 0.16.0); publish runs from CI after the backend release. Not published.

## Unreleased — incoming invoices have one retrieval route; the poll surfaces are removed (publish after the backend PR is live)

Clearvo collects inbound invoices itself in every country. There is one way to retrieve them: `GET /v1/invoices?direction=inbound&receivedAfter=<ISO timestamp>` (page with `after_id` / `nextCursor`), or the `invoice.received` webhook. Store the greatest `receivedAt` you processed and pass it next time; `receivedAt` on each invoice is exactly what `receivedAfter` filters on.

- SDK: removed `pollFrInbound` and the `FrInboundPollResult` / `FrInboundPollResponse` types. `ListInvoicesParams` gains `direction`; `receivedAfter` is documented as the inbound cursor.
- MCP: removed `poll_fr_inbound` and `poll_br_inbound`. `list_invoices` gains `direction`; `receivedAfter` and pagination wording updated. `get_br_sync_status` now says Clearvo collects automatically.
- CLI: removed `clearvo fr inbound poll` and `clearvo br inbound poll`. `clearvo invoices list` gains `--direction`; `--received-after` wording updated.
- Kept: credential tools, `push_mx_cfdi`, `get_mx_sync_status`, `get_br_sync_status`, inbound email address, receive and bulk-receive.
- Breaking (pre-1.0 minor): the removed methods, tools and commands have no replacement other than the list call above. The server routes stay live for now.
- npm release needs: minor bump `@clearvo/sdk` 0.16.0, `@clearvo/mcp` 0.17.0, `@clearvo/cli` 0.16.0 (they also carry the Unreleased patch blocks below); publish runs from CI after the backend release. Not published.

## Unreleased — a blank tax_code on a bulk CSV row is classified, not defaulted (publish after the backend PR is live)

A blank `tax_code` cell in a bulk CSV upload no longer becomes the default code `S`. It stays blank and the platform classifies the line from the stated rate/tax amount and the invoice facts, exactly as `POST /v1/send` does for a line with no code. A code you do give must still be one of your own tax codes.

- SDK: no change (no type carried the removed `clientTaxCodeSource` or `codeSource` fields).
- MCP: the `submit_invoices_bulk` `csvContent` description says a blank `tax_code` is fine, matching the hosted connector.
- CLI: no change.
- npm release needs: patch bump `@clearvo/mcp` 0.16.2 (0.16.1 is on npm); SDK and CLI need no release; publish runs from CI after the backend release.

## Unreleased — one correction route for every country (publish after the backend PR is live)

A correction follows one route in every country. An invoice waiting for information (NEEDS_INFO, French e-reporting included) is corrected by sending the corrected invoice with the same `invoiceNumber` or `correctsInvoiceId`: it is fixed in place, keeps its id and creates no new row. A rejected or unroutable invoice is replaced by a new invoice. An accepted, delivered or in-progress invoice cannot be corrected: send a credit note.

- SDK: the `correctsInvoiceId` documentation states the route and no longer presents resend-with-same-number or the needs-info PATCH as France-only. No type change.
- MCP: the `submit_invoice` `correctsInvoiceId`, `shipFrom` and UNROUTABLE wording say the same, matching the hosted connector.
- CLI: no change.
- npm release needs: patch bump `@clearvo/sdk` 0.15.1, `@clearvo/mcp` 0.16.1, `@clearvo/cli` 0.15.1; publish runs from CI after the backend release.

## Unreleased — platform faults are never a rejection (publish after the backend PR is live)

A temporary platform problem (database unavailable, a missing permission during a release, a timeout) no longer rejects a document. Before the document is stored the answer is 503 `SERVICE_TEMPORARILY_UNAVAILABLE` (`retryable: true`, `Retry-After` 3 to 8 seconds): retry the same request. After it is stored the answer is 200 with reason `HELD_PLATFORM_FAULT` (errorCode `DEPENDENCY_UNAVAILABLE`), which Clearvo retries itself.

- SDK: the `send` documentation names `SERVICE_TEMPORARILY_UNAVAILABLE` and the `HELD_PLATFORM_FAULT` hold. No type change.
- MCP: the `submit_invoice` description says the same, matching the hosted connector.
- CLI: no change.
- npm release needs: wording only, so it rides with the next combined release; no version bump of its own.

## Unreleased — void transactions (publish after the backend void PR is live)

An invoice that has not been transmitted can be voided: it becomes VOIDED (terminal, never sent, its invoice number free again, the record kept with who voided it, when and why). `POST /v1/invoices/{id}/void`, `POST /v1/invoices/void` (1 to 500 ids; every invoice handled on its own), `POST /v1/send/bulk/{batchId}/void` (a CSV upload) and `POST /v1/reporting-batches/{id}/void` (e-reporting). An invoice that was already transmitted is refused with `CANNOT_VOID_<STATUS>` (409 on a single void; a `skipped` item in the bulk and batch forms); a confirmed or submitted reporting batch refuses with `BATCH_LOCKED` / `BATCH_ALREADY_SUBMITTED`. Voiding twice answers 200 with `result: "already_voided"`. Sending a voided invoice again is accepted and carries a `PREVIOUSLY_VOIDED` warning. The old DISCARDED reads as VOIDED; on the invoice status model a voided invoice is `status: SKIPPED`, `reason: MERCHANT_VOIDED`.

- SDK: `voidInvoice(id, { reason? }, entityId?)`, `voidInvoices({ ids, reason? }, entityId?)`, `voidBulkUpload(batchId, { reason? }, entityId?)`, `voidReportingBatch(id, { reason? }, entityId?)`; new types `VoidInvoiceInput`, `VoidInvoicesInput`, `VoidInvoiceResponse`, `VoidInvoicesResponse`, `VoidBatchResponse`, `VoidItem`, `VoidItemVoided`, `VoidItemSkipped`, `VoidedStatus`.
- MCP: new tools `void_invoice` and `void_invoices` (the latter takes exactly one of `ids`, `batchId`, `reportingBatchId`; same schema as the hosted connector).
- CLI: `clearvo void-invoice <id>`, `clearvo void-invoices <ids...>`, `clearvo void-bulk-upload <batchId>`, `clearvo void-reporting-batch <id>`, each with `[--reason <text>] [--entity <id>] [--pretty]`.
- The generated contract file and the MCP `list_invoices` reason enum now carry `MERCHANT_VOIDED` in place of `MERCHANT_DISCARDED`, matching the published OpenAPI (the old DISCARDED name is still accepted by the API as a filter).
- npm release needs: the backend PR must be live first; then publish `@clearvo/sdk` 0.15.0, `@clearvo/cli` 0.15.0, `@clearvo/mcp` 0.16.0 per "Releasing" in the README (the PR carries `Depends-on-backend`).

## Unreleased — UAE e-invoicing provider appointment (publish after the backend UAE e-invoicing PR is live)

UAE e-invoices are sent through Taxually's accredited provider, which the customer appoints in their own EmaraTax account. Three new calls read the appointment and tell Clearvo the customer has done it. Status is `not_appointed | pending | appointed | revoked | failed`; `providerName` is always "Taxually"; `instructions` lists the steps for the current status.

- SDK 0.14.0: new `getAeProviderAppointment(entityId?)` and `requestAeProviderAppointment(entityId?)`; new types `AeProviderAppointment`, `AeProviderAppointmentStatus`.
- MCP 0.15.0: new tools `get_ae_provider_appointment` (read-only) and `request_ae_provider_appointment`.
- CLI 0.14.0: new `clearvo ae appointment [--entity]` and `clearvo ae appointment request [--entity]`.
- npm release needs: the backend PR must be live first; then publish `@clearvo/sdk` 0.14.0, `@clearvo/cli` 0.14.0, `@clearvo/mcp` 0.15.0 per "Releasing" in the README (the PR carries `Depends-on-backend`).

## Unreleased — PDF of every received document (publish after the backend PR is live)

`GET /v1/documents/{id}?format=pdf` now answers for EVERY received (inbound) document in any country: the authority PDF, else the archived original PDF, else the NFS-e DANFSe, else a Clearvo-generated readable copy of the received electronic invoice (the XML is the legal record; headers `X-Taxually-Pdf-Source: rendered`, `x-clearvo-rendition: generated`). 422 `PDF_NOT_RENDERABLE` only when the record has no stored data object. `pdfUrl` and the download list on invoice reads now include it for received documents.

- SDK 0.13.0: new `downloadDocumentPdf(id, entityId?)` returning `{ data, mimeType, source, rendition }`; new type `DownloadedDocumentPdf`; `rendition` doc updated.
- MCP 0.14.0: `list_invoices` and `get_invoice` descriptions document the received-document PDF and its serving order (no new tool: the bytes are binary).
- CLI 0.13.0: new `clearvo invoices download-pdf <id> [--out] [--entity]`.
- npm release needs: the backend PR must be live first; then publish `@clearvo/sdk` 0.13.0, `@clearvo/cli` 0.13.0, `@clearvo/mcp` 0.14.0 per "Releasing" in the README.

## Unreleased — tax number batches of up to 1,000 (publish after the backend tax number batch PR is live)

`validate-batch` now takes up to 1,000 tax numbers. Up to 20 are answered at once, exactly as before; 21 to 1,000 start a background job that you read until it completes. New optional `formatOnly` checks the number format only and never contacts an authority. Daily limit 10,000 numbers (429 past it); more than 1,000 in one request is a 400. The separate `validate-batch/async` route is deprecated (the same job, always started as a background job); the SDK, CLI and MCP never used it.

- SDK 0.12.0: `validateTaxNumbersBatch(items, { formatOnly? })` now returns `TaxNumberBatchResult | TaxNumberBatchJobAccepted` (type-level change: narrow with `'jobId' in result`). New `getTaxNumberBatchJob(jobId)` and `validateTaxNumbersBatchAndWait(items, { formatOnly?, pollIntervalMs?, timeoutMs?, onProgress? })`, which polls a background job to completion and throws if the job fails or the timeout passes. New types `TaxNumberBatchJobAccepted`, `TaxNumberBatchJob`, `TaxNumberBatchJobStatus`, `ValidateTaxNumbersBatchOptions`, `ValidateTaxNumbersBatchWaitOptions`.
- MCP 0.13.0: `validate_tax_numbers_batch` accepts `formatOnly` and says up to 20 are immediate and more returns a job; new read-only tool `get_tax_number_batch_job`.
- CLI 0.12.0: `clearvo validate-tin-batch` takes up to 1,000 rows, waits for a background job and prints progress on stderr, with `--format-only`, `--no-wait` and `--interval`; output for 20 or fewer is unchanged. New `clearvo validate-tin-batch-job <jobId>`.
- npm release needs: the backend PR must be live first; then publish `@clearvo/sdk` 0.12.0, `@clearvo/cli` 0.12.0, `@clearvo/mcp` 0.13.0 per "Releasing" in the README (the PR carries `Depends-on-backend` and merges itself when the backend release lands).

## Unreleased — tax number evidence: reference numbers, lookups and check history (publish after the backend tax number evidence PR is live)

Tax number checks now keep the authority's reference number (the proof of the check), its date, and the registered name and address, and you can read them back. SDK 0.11.0, MCP 0.12.0, CLI 0.11.0 (minor).

- SDK: `TaxNumberValidateResponse` now matches the real response: `authority` carries `requestId` (reference number), `requestDate` (ISO date or null), `checkedAt`, `extra`, and the response carries `countryCode`, `normalized`, `format`, `formatValid`, `cached`. `country`, `name`, `address` and `status` are now optional (the API returns the registered name and address under `authority`). New `listTaxNumberLookups(params)` and `queryTaxNumberCheckHistory({ items, asOf?, includeChecks? })` with full types.
- MCP: new tools `list_tax_number_lookups` and `query_tax_number_check_history` (same name as the hosted connector); `validate_tax_number` description names the reference number.
- CLI: new `clearvo tax-number-lookups` and `clearvo tax-number-history`.
- npm release needs: the backend PR must be live first (the new fields and `requestDate`/name/address on history only exist after it); then publish `@clearvo/sdk` 0.11.0, `@clearvo/cli` 0.11.0, `@clearvo/mcp` 0.12.0 per "Releasing" in the README.

## Unreleased — invoice number on bulk re-run results (publish after the backend bulk re-run PR is live)

Each result in the bulk re-run answer (`POST /v1/invoices/rerun`) now carries `invoiceNumber`, the invoice's own number, or null when the id was not found or the invoice has no number. The `nextCursor` is an opaque string: pass it back unchanged. The CLI `rerun-many` prints results as returned, so it gains the field with no code change.

- SDK: `RerunInvoicesResultItem.invoiceNumber: string | null`.
- MCP: `rerun_invoices` description and `cursor` wording updated.

## Unreleased — one connection, several business profiles (publish after the backend multi-entity MCP PR is live)

The hosted connector can now act on several business profiles from one connection, and the npm MCP server matches it. Every tool that works on one business profile takes an optional `entityId` (from `list_entities`), required when the key can act on more than one; `list_entities` lists only the profiles the key may act on. The REST API is unchanged (`x-entity-id` as before), so the SDK and CLI have no change.

- MCP (0.10.0): `amend_sii_report`, `cancel_sii_report`, `get_sii_reconciliation` and any other tool without one gain `entityId`, sent as `x-entity-id` and not in the request body; the `entityId` wording on every tool no longer says "account-scoped keys". A per-call `entityId` overrides `CLEARVO_ENTITY_ID` (now documented as only a default, also for `TAXUALLY_ENTITY_ID`); `list_entities` description updated. New check: `npm run test:entity-scope`.

## Unreleased — company name check on tax number validation (publish after the backend tax-number authorities PR is live)

Send an optional expected `companyName` with a tax number and the result says whether it matches the name the authority holds. It is a warning only: it never changes `valid`, is never cached, and never finds a number from a name. Also new on the backend: Romania (ANAF), Czechia (Ministry of Finance VAT-payer register), Slovakia (Financial Administration SR VAT-payer register) and Greece (AADE, when configured) detail under `authority.extra` (`anaf`, `mfcr`, `fs`, `aade`), alongside VIES. For Slovakia, `valid` means currently registered for VAT per the register; `cancellationGrounds` and `deregistered` under `extra.fs` are warning signals that never change `valid`. Name and address come back as the register holds them and feed `nameMatch`. Slovak register data is published under CC BY 4.0: if you display it, show the `extra.fs.attribution` text ("Zdroj údajov: Finančná správa SR - https://opendata.financnasprava.sk/").

- SDK (0.8.0): `validateTaxNumber(countryCode, taxNumber, { companyName? })`; `TaxNumberBatchItem.companyName`; new types `NameMatch` (`status` exact, close, mismatch, authority_name_unavailable; `score` 0 to 1 or null; `supplied`, `authority`) and `ValidateTaxNumberOptions`; `TaxNumberValidateResponse` and batch results gain `nameMatch` and `authority.extra` (left open: its shape varies by country). A bad `companyName` (not a string or over 300 characters) is a 400 `INVALID_COMPANY_NAME`.
- MCP (0.9.0): `validate_tax_number` and `validate_tax_numbers_batch` accept `companyName`.
- CLI (0.8.0): `clearvo validate-tin --company-name <name>`; `clearvo validate-tin-batch` reads JSON items with `companyName` or a `.csv` with `countryCode`, `taxNumber` and an optional `companyName` column.

## Unreleased — `seller` removed from tax calculation requests (matches the published API)

The deprecated `seller` alias of `supplier` is gone from the published `POST /v1/tax/calculate` request, so it is gone from the SDK `TaxCalculateRequest` type and the MCP `calculate_tax` input schema. Send `supplier` (on a sale it is optional and filled from your entity's master data).

## Unreleased — opt-in platform rules: turn a default-off rule on (publish after the backend opt-in rules PR is live)

A platform default rule can now be off by default. A business turns one on for its own scope (and everything beneath it) with `POST /v1/rules-engine/rules/{id}/enable` and off again with `DELETE` on the same path. The first one is `CUSTOMER_TAX_NUMBER_NOT_VALID_AT_AUTHORITY`: when it is on, a sent invoice whose customer tax number the tax authority reports as not valid gets a warning (the invoice is still sent; an authority that cannot be reached never warns). Rules can read the new read-only property `customerTaxNumberAuthorityStatus` (`valid`, `invalid`, `unconfirmed` or null) on invoices. The existing default-on format rule `INVALID_CUSTOMER_TAX_ID_GENERAL` can be switched off with suppress, as before.

- SDK: `enableRule(id, { reason?, entityId? })` and `disableRule(id, entityId?)`; new types `EnableRuleParams`, `EnableRuleResponse`, `DisableRuleResponse`. `listRules({ includeDefaults: true })` default items gain optional `defaultEnabled`, `enabledForScope`, `enabledByAncestor` and `canEnable` (present for an opt-in rule). Enabling a rule that is on by default, a legal-mandate rule or a platform-locked rule is a 422 `RULE_NOT_ENABLEABLE`, thrown as a `ClearvoError`.
- MCP: new tools `enable_rule` and `disable_rule` (same schema as the hosted connector); `list_rules` documents the new default fields.
- CLI: `clearvo rules enable <id> [--reason <text>] [--entity <id>]` and `clearvo rules disable <id> [--entity <id>]`.

## Unreleased — fix an invoice with one call (publish after the backend fix-invoice PR is live)

`POST /v1/invoices/{id}/fix` with `{ "fields": { "<dotted path>": value } }` puts an invoice right. A held invoice that is missing information is completed by supplying exactly the fields listed in its `resolution.missingFields`: it updates in place and is sent again (`mode: "updated_in_place"`). A rejected invoice is corrected where its source allows changes: a corrected invoice is created, linked to the original (`mode: "new_invoice"`, `previousInvoiceId`). A submitted e-report is amended (`mode: "amended"`). Invoices that arrived through the API or an ERP cannot be edited in Clearvo (409 `SOURCE_LOCKED`): fix them in the source system and it resubmits. Issued e-invoices are never edited (409 `NOT_FIXABLE`). 422 `INVALID_FIELDS` lists `errors[]` (`INVALID_PATH`, `INVALID_VALUE`, `NOT_SUPPLIABLE`, `LOCKED_CHANNEL`); 503 `FIX_UNAVAILABLE` is retryable. `clear: [path, ...]` deletes a value from the corrected document (no null meaning; a path cannot also be in `fields`; a locked source refuses clearing an existing value; `changes[].mode` is then `clear`). `dryRun: true` checks first and changes nothing (`{ id, wouldSubmit }`); `confirmationToken` is the MCP check-first gate. API- and ERP-sourced invoices cannot be corrected or have values changed in Clearvo, but missing values can always be supplied and amending a reported ES SII registration is allowed from every source. `GET /v1/invoices/{id}` now carries a `resolution` block (`fix`, `canSupply`, `missingFields`, `canChangeValues`, `source`, `lockedReason`, `fixMode`, `editableDocument`, `editableFields`, `availableActions`).

- SDK: `fixInvoice({ id, fields, clear?, dryRun?, confirmationToken?, entityId? })`; new types `FixInvoiceInput`, `FixInvoiceResponse`, `FixInvoiceMode`, `InvoiceResolution`, `InvoiceMissingField`; `InvoiceRecordTimestamps.resolution`.
- MCP: new tool `fix_invoice` (same schema as the hosted connector).
- CLI: new command `clearvo invoices fix <id> --field customer.address.country=DE [--field ...] [--clear <path> ...] [--dry-run] | --fields <json>`.

## Unreleased — country coverage list (publish after backend PR 19145 is live)

`GET /v1/coverage` is a public endpoint (no API key) that lists the countries and mandates covered, each with `country`, `name`, `mandate`, a customer-facing `status` (`live`, `beta`, `coming_soon`, `not_supported`, `no_mandate`) and `goLiveDate` (YYYY-MM-DD, or null when not confirmed). A country that is not listed has no confirmed status yet. A 503 with code `COVERAGE_UNAVAILABLE` is temporary and retryable.

- SDK: `listCountryCoverage()`; new types `CountryCoverageEntry`, `CountryCoverageResponse`.
- MCP: new read-only tool `list_country_coverage` (no input; same as the hosted connector).
- CLI: `clearvo coverage [--pretty]`.

## Unreleased — invoice attachments: list and download (publish after the backend invoice-attachments PR is live)

Supporting files sent with an invoice (`attachments[]` on `POST /v1/send`) are stored outside the invoice and never embedded in the e-invoice XML or PDF; they reach the customer as downloads on the hosted invoice page. `GET /v1/invoices/{id}/attachments` lists them (reference, fileName, mimeType, sizeBytes, sha256, description, externalUrl, `downloadable`, `downloadUrl`, `origin`) and `GET /v1/invoices/{id}/attachments/{index}` returns a stored file byte for byte. Limits when sending: pdf, csv, xlsx, xls, ods, xml, png, jpg and txt (extension and `mimeType` must agree), 10 MB per file, 25 MB in total, 20 per invoice; a breach is a 422 naming the attachment.

- SDK: `listInvoiceAttachments(id)` and `downloadInvoiceAttachment(id, index)` (returns `{ data: Buffer, fileName, mimeType }`; a backend error such as `ATTACHMENT_NOT_FOUND` or `AMBIGUOUS_REFERENCE` is thrown as a `ClearvoError`). New types `InvoiceAttachment`, `ListInvoiceAttachmentsResponse`, `DownloadedInvoiceAttachment`, `CustomerAttachment` (limits and 422 codes in its doc comment); `SubmitInvoiceInput.attachments`.
- MCP: new read-only tool `list_invoice_attachments` (same schema as the hosted connector). There is no download tool: the file is binary.
- CLI: `clearvo invoices attachments <id>` and `clearvo invoices download-attachment <id> <index> [--out <path>]`.

## Unreleased — erase a customer's address data on request (publish after backend PR 18786 is live)

`POST /v1/tax/address-erasure` removes the address lines and the customer display name (at `level: "full"` also the city) that a customer's committed calculations kept, on request. Name the calculation by `calculationId` or by the order `reference` (the merchantRef, or an idempotency key such as `woo-order-123`); credit notes pointing at it are included. Amounts, tax, jurisdiction, region, postal code and country are never changed, and repeating the call changes nothing. Street lines are otherwise kept for as long as the calculation needs them.

- SDK: `eraseCustomerAddressData({ calculationId | reference, level? }, entityId?)`; new types `AddressErasureInput`, `AddressErasureResult`.
- MCP: new tool `erase_customer_address_data`.
- CLI: new command `clearvo calculations erase-address --id <calculationId> | --reference <ref> [--level street|full]`.

## Unreleased — calculate requests carry every field the API accepts (publish after backend PR 18785 is live; rides the SDK 0.6.0, MCP 0.7.0, CLI 0.6.0 minor)

The `calculate_tax` MCP tool and the SDK's `TaxCalculateRequest` described only part of `POST /v1/tax/calculate`: party addresses stopped at country, region and postal code, and a number of request fields could not be sent from a typed client or an AI agent.

- SDK: new `TaxCalcAddressInput` (street `line1`, `line2`, `city`, `region`, `postalCode`, `country`) for `supplier` and `customer` billing and shipping addresses. `TaxCalculateRequest` gains `date`, `transactionDate`, `orderDate`, `shippedAt`, `fulfilledAt`, `taxReportingCurrency`, `merchantRef`, `paymentMethod`, `orderDiscount`, `isMarketplaceFacilitatedSale`, `transactionType`, `relatedCalculationId`, `externalOriginalReference` and `shippingMode`; each line gains `productCode`, `productDescription`, `taxCode`, `discount`, `discountAmount`, `statedTaxAmount`, `recoverablePercentOverride` and `screenSizeInches`. All optional, nothing removed.
- MCP: the stdio server's `calculate_tax` and `quote_duties` input schema is now the same as the hosted connector's, so every field above, the customer shipping address, the document stage, per-line ship-from and the rest are visible to an agent. A street and city give a US address street-level rates; names, emails and phone numbers are not accepted by the API and are not added.
- CLI: `clearvo calculate <file>` sends the file as the request body, so it accepts the new fields without a change.
- Two new CI checks (`npm run test:calculate-sdk-parity`, `npm run test:calculate-parity --workspace packages/mcp`) fail when the SDK type or the MCP tool lacks a field of the published request in `openapi.json`, declares one it does not have, or keeps a stale deliberate omission. The omissions are the removed `clientTaxCode` and `stripeTaxCode` fields (the `seller` alias is gone from the API and from the SDK).

## Unreleased — French receiving and buyer actions (publish after backend PR 18784 is live)

`platformConnection` on `GET/POST /v1/fr/credentials` now also carries `receiving` (`not_applicable`, `unknown`, `active`, `pending`, `not_active`): whether the connected company can receive supplier invoices. `PATCH /v1/invoices/{id}/business-status` sends a decision on a French invoice received through the connection to the supplier's platform before the status changes (a reason is required to partially approve; suspending takes one of five reason codes), accepts `PAYMENT_RECEIVED` on a French invoice you issued through the connection, and answers `422` (`FR_PLATFORM_ACTIVATION_PENDING`, `FR_PLATFORM_NOT_CONNECTED`, `FR_PLATFORM_RECONNECT_REQUIRED`) when the connection is not usable. A reference that matches more than one document answers `409 AMBIGUOUS_REFERENCE` on `GET /v1/invoices/{id}` and on business-status: use the Clearvo id.

- SDK: new type `FrPlatformReceiving`; `FrPlatformConnection.receiving`; `UpdateBusinessStatusInput.rejectionDetail` documents the French rules.
- MCP: the `update_business_status` description covers the same.
- CLI: `clearvo business-status` help text covers the same.

## Unreleased — connect a French customer's company (publish after backend PR 18781 is live)

`POST /v1/fr/platform-connect-link` returns the link a French customer opens to connect its company (a short secure sign-in, an identity check and an approval), so a partner without a dashboard can enable French e-invoicing for a customer. `GET/POST /v1/fr/credentials` now also carry `platformConnection` (`state`: `not_connected`, `pending_verification`, `active`, `needs_reconnect`, `failed`) and `siret` reports only a 14-digit SIRET.

- SDK: `createFrPlatformConnectLink({ returnUrl, loginHint?, requestedCapability?, entityId? })`; new types `FrPlatformConnection`, `FrPlatformConnectState`, `FrPlatformCapability`, `CreateFrPlatformConnectLinkInput`, `FrPlatformConnectLinkResponse`; `FrCredentialsResponse.platformConnection`.
- MCP: new tool `create_fr_platform_connect_link`.
- CLI: `clearvo fr connect-link --return-url <url> [--login-hint <email>] [--capability send|receive|both] [--entity <id>]`.

## Unreleased — received-invoice simulator covers 24 countries (publish after backend PR 18366 is live; SDK 0.6.0, MCP 0.7.0, CLI 0.6.0)

`POST /v1/receive/simulate` (sandbox keys only) now creates sample received invoices for 24 countries instead of Germany and France only: AE, AT, AU, BE, CH, DE, DK, EE, FI, FR, HR, IE, IS, JP, LT, LU, LV, NL, NO, NZ, SE, SG, SI, SK. Each document is a realistic e-invoice in the country's own format (Factur-X for France, ZUGFeRD for Germany, Peppol BIS Billing 3.0 or PINT for the others) and the default currency is the country's own (EUR for euro countries; DKK, SEK, NOK, CHF, ISK, AUD, NZD, SGD, JPY, AED for the others; France accepts EUR only). `country` stays optional: it is the registration the documents are received under (a country the entity is established or VAT-registered in that has sample documents); 409 `COUNTRY_NOT_REGISTERED`, 409 `COUNTRY_NOT_ENABLED` or 400 `COUNTRY_REQUIRED` otherwise.

- SDK: `SimulateReceivedInvoicesInput.country` is now `SimulationCountryCode` (the 24 codes); new exports `SIMULATION_COUNTRY_CODES` and `SimulationCountryCode`. Code that passed `'DE' | 'FR'` keeps compiling.
- MCP: `simulate_received_invoices` country enum and description list all 24 countries, the formats, the country's own default currency and the new 409 errors.
- CLI: `clearvo receive simulate --country` accepts any of the 24 codes; `--currency` help describes the per-country default.
- A new check (`npm run test:simulation-countries`, run in CI) fails when the country list in the SDK, MCP server and CLI differs from the 24 above.

Scenarios (same release): `POST /v1/receive/simulate` takes `scenario`, the shape of the document, so you can test your integration against more than the plain invoice. `standard` (default), `credit_note_for_existing` (refers to a real invoice you already simulated, or one created first), `warnings_only`, `needs_review_format` and `needs_review_business_rules` (stored for review, `invoice.received` still fires), `duplicate` (re-sent with a changed file, fires `invoice.duplicate`) and `duplicate_exact` (identical re-send, ignored), `with_references`, `with_payment_terms`, `with_attachment`, `with_discounts`, `many_lines`, `unicode_text` and `foreign_supplier`. A scenario a country's documents cannot carry is 400 `SCENARIO_NOT_AVAILABLE`; one that builds its own lines cannot be combined with `lines` or `totalAmount` (400 `INVALID_SCENARIO`).

- SDK: `SimulateReceivedInvoicesInput.scenario` (`SimulationScenarioId`); new exports `SIMULATION_SCENARIOS` (id and description of each) and `SIMULATION_SCENARIO_IDS`.
- MCP: `simulate_received_invoices` takes `scenario` and its description lists every scenario.
- CLI: `clearvo receive simulate --scenario <id>`.
- The same CI check now also fails when the scenario lists in the SDK, MCP server and CLI differ, or differ from the scenario enum in the published OpenAPI document.

## Unreleased — find and de-duplicate entities by tax number (backend change deploys with the next release)

`GET /v1/entities` takes an optional `taxNumber` filter (any spelling, at least 4 characters, otherwise 422 `INVALID_TAX_NUMBER_FILTER`) and every entity now also carries `taxNumber` beside `vatNumber`. `POST /v1/entities` answers 409 `DUPLICATE_ENTITY` with the existing `entityId` when an open entity in the same organisation already has the same country and tax number.

- SDK: `listEntities({ taxNumber })` (new `ListEntitiesParams`), `Entity.taxNumber`, and `DuplicateEntityErrorBody` for the 409 (`ClearvoError.code === 'DUPLICATE_ENTITY'`, `body.entityId`).
- CLI: `clearvo entities list --tax-number <taxNumber>`.
- MCP: `list_entities` gains the optional `taxNumber` input; `create_entity` describes the 409.

## Unreleased — invoice status model consolidation (backend change deploys with the next release; breaking for readers of `clearanceStatus`)

Every invoice now has one of ten `status` values plus `stage`, `reason`, `issues[]` and `customerResponse` (Taxually-Einvoicing `docs/features/status-model/mapping.md`). The old 24-value clearance status becomes the public `reason`; nothing stored changes. The backend keeps a deprecated `clearanceStatus` alias for one release; these packages no longer expose or read it.

- SDK: new types `InvoiceStatus` (`RECEIVED`, `PENDING`, `WAITING_FOR_YOU`, `WAITING_FOR_PLATFORM`, `ACCUMULATED`, `COMPLETED`, `REJECTED`, `CANCELLED`, `SKIPPED`, `NOT_APPLICABLE`), `InvoiceStage`, `InvoiceReason`, `Issue`, `CustomerResponse`, `CustomerResponseStatus` and `InvoiceStatusFields`, with the `INVOICE_STATUSES`, `INVOICE_STAGES` and `INVOICE_REASONS` constants. `SendResult`, `InvoiceStatusResponse` and the `invoice.status_changed` payload carry them. Removed: `ClearanceStatus`, `CLEARANCE_STATUSES`, `CanonicalBusinessStatus` and every `clearanceStatus` field. `outcome` and `statusClass` stay as deprecated optional fields. `isRejected` and `throwOnRejected` now throw for `REJECTED`, and for `WAITING_FOR_YOU` with reason `NEEDS_INFO` or `UNROUTABLE`. `ListInvoicesParams` gains `reason` and `businessStatus` (the buyer's decision) and `status` takes the ten statuses; webhook `statuses` and the `to` of a webhook test take them too. `UpdateBusinessStatusResponse.canonicalBusinessStatus` is replaced by `customerResponse`. On `SendResult` the old held-tax-code diagnostic `reason` object is now `unmappedTaxCode`, because `reason` is the status reason. The `invoice.status_changed` payload gains `previousStatus`, `status`, `statusLabel`, `stage`, `reason` (string) and `issues`; its old `reason {code,message,actor}` object is now `cause`; `from` and `to` stay as stored reason codes.
- MCP: `submit_invoice`, `poll_status`, `get_invoice`, `list_invoices`, webhook and test tool descriptions use the new model; `list_invoices` gains the `reason` and `businessStatus` filters and a `status` enum of the ten statuses; `isError` on `submit_invoice` follows the new rule.
- CLI: `clearvo send` exits 1 for `REJECTED` or `WAITING_FOR_YOU` (`NEEDS_INFO`, `UNROUTABLE`); new `clearvo invoices list` with `--status`, `--reason` and `--customer-response`.
- `scripts/generate-from-openapi.mjs` now reads `InvoiceStatus`, `InvoiceStage` and `InvoiceReason` from the public OpenAPI file; regenerate once the marketing repo publishes them.

## Unreleased — credit notes wait for their original invoice (backend change deploys with the next release; backend PR 18648)

- A credit note whose stored original is not yet submittable (reasons NEEDS_INFO, UNROUTABLE, UNDELIVERED, PENDING, RECEIVED, HELD_UNMAPPED_TAX_CODE, HELD_PLATFORM_FAULT, AWAITING_RELEASE) is stored and held: `status` WAITING_FOR_PLATFORM, `reason` `HELD_AWAITING_ORIGINAL`, errorCode `CREDIT_NOTE_AWAITING_ORIGINAL`. Message: "Held until invoice <number> is accepted. Nothing to do on this credit note: it is sent automatically once the original is fixed." It is sent once the original is accepted, delivered or accumulated, and refused if the original ends rejected. Debit notes do not wait.
- The send answer and the invoice status response carry `originalInvoiceId` for a credit note held for or linked to its original.
- SDK: `InvoiceReason` and `INVOICE_REASONS` gain `HELD_AWAITING_ORIGINAL` (generated from the OpenAPI document); `SendResult.originalInvoiceId` and `InvoiceStatusResponse.originalInvoiceId`. MCP: `submit_invoice` and `poll_status` descriptions list the new hold under WAITING_FOR_PLATFORM. CLI: no change.

## Unreleased — bank accounts have an explicit default (backend change deploys with the next release)

- Every bank account has `isDefault`; exactly one is the default. The first account added is the default automatically. An invoice with no IBAN uses the account for its currency if there is one, otherwise the default; an IBAN sent on the invoice always wins. An account's `currency` stays optional but no longer means "default".
- Create takes `isDefault: true` to make the new account the default (the old one is demoted). Update takes `isDefault: true` only; `false` is refused with 422 `DEFAULT_BANK_ACCOUNT_REQUIRED` (make another account the default instead). Deleting the default makes the oldest remaining account the default.
- SDK: `BankAccount.isDefault`, `CreateBankAccountInput.isDefault`, `UpdateBankAccountInput.isDefault`. MCP: `create_bank_account` and `update_bank_account` take `isDefault`; descriptions updated. CLI: `bank-accounts create` and `update` take `--default`.

## Unreleased — one exchange rate field for every country (backend change deploys with the next release)

- An invoice whose currency differs from the currency its tax is reported in is no longer stopped with `TAX_REPORTING_CONVERSION_MISSING`. Without `exchangeRate` or `taxReporting` it is sent with the warning `MISSING_EXCHANGE_RATE` (raised only when a line carries tax). Hungary still needs the rate for a non-HUF invoice: `MISSING_EXCHANGE_RATE_REQUIRED`, stored NEEDS_INFO.
- `countrySpecific.hu.exchangeRate` is a deprecated alias of the top-level `exchangeRate` (the top-level value wins). `MISSING_HU_EXCHANGE_RATE` and `INVALID_HU_EXCHANGE_RATE` are retired; a non-positive rate fails `INVALID_EXCHANGE_RATE`. A null `exchangeRate` counts as not sent.
- SDK: doc comments on `SubmitInvoiceInput.taxReportingCurrency`, `exchangeRate` and `countrySpecific` updated. MCP: `submit_invoice` description updated. CLI: no change (bulk CSV already uses the generic `exchangeRate` column).

## Unreleased — held-for-unmapped-tax-code invoices have no country (backend change deploys with the next release)

- A document held for an unmapped tax code (`HELD_UNMAPPED_TAX_CODE`) has no tax treatment, so no mandate and no country: `country` (and `transactionId` on list and detail) is `null` until the code is mapped, on `/v1/send`, on an idempotent replay, and on `listInvoices`/`getInvoice`; the `country` filter never matches it.
- SDK: `SendResult.country` and the typed `InvoiceRecordTimestamps` fields `country`/`transactionId` are `string | null`; `UnmappedTaxCodeReason` gains optional `codeName` (e.g. `Poland VAT`) and `codeRate` (percent, e.g. `23`), filled when the source system can name the code (Xero tax rates).
- MCP: `list_invoices` and `submit_invoice` descriptions say the same. CLI: no change (it prints the JSON as returned).

## Unreleased — rule outcome `clearanceStatus` (backend change deploys with the next release)

- CLI: `rules create` and `rules update` take `--clearance-status REJECTED|NEEDS_INFO|EXCLUDED` (what a matched ERROR rule makes of the document; EXCLUDED skips it). The MCP tool schemas for `create_rule`/`update_rule` list it too.

## Unreleased — integration tests (backend routes ship with the Integration Passport Stage 3 release)

- SDK: `startTestRun`, `getTestRun`, `listTestRuns`, `listTestCases`, `createTestCase`, `updateTestCase`, `archiveTestCase`, `getTestCaseCatalogue` (`/v1/test-runs`, `/v1/test-cases`, sandbox key only).
- MCP: `start_test_run`, `get_test_run`, `list_test_runs`, `list_test_cases`, `create_test_case`, `archive_test_case`, `get_test_case_catalogue`.
- CLI: `clearvo tests run [--wait] [--json] [--tag] [--case]` (with `--wait` it polls until the run is no longer queued or running, prints the summary and exits 1 if the run failed), `clearvo tests status <runId>`, `clearvo tests cases list|create|archive`.
- Also in this release: `simulateReceivedInvoices` / `simulate_received_invoices` / `clearvo receive simulate` (see the entry below).

## Unreleased — check-family toggles removed (backend change deploys with the next release)

- MCP: `list_check_families` and `toggle_check_family` are removed. The backend routes behind them (`/v1/rules/families`) and the per-entity rule overrides they wrote are removed; to switch off a platform rule for one entity use `suppress_rule`.

## Unreleased — pause and resume of live Filings (backend is deployed); ready to publish

A live return (id `ret_...`) that is waiting for approval can be paused for up to 10 days (once per return, 5 per organisation in any 12 months) and resumed early. While it is paused we do not finalise it; the customer can still approve at any time. Part of the same combined release as the block below.

- SDK: `FilingSummary` gains `reviewLabel` and `pause` (new types `FilingPauseInfo`, `FilingPauseCode`: `canPause`, `canPauseReason`, `canResume`, `isPaused`, `pausedUntil`, `pausesRemaining`, `allowedEnd`, `confirmation`). `pauseFiling(id, snapshotVersion?, entityId?, endDate?)` takes `endDate` (yyyy-mm-dd) and, like `resumeFiling(id, snapshotVersion?, entityId?)`, no version for a live return. Stored returns are unchanged.
- MCP: `pause_filing` gains `endDate`; `pause_filing` and `resume_filing` descriptions match the backend for live returns; `list_filings` and `get_filing` describe `reviewLabel`, `pause` and the new pause and resume actions.
- CLI: `clearvo filings pause <id> [--end-date yyyy-mm-dd]` and `clearvo filings resume <id>`; `--snapshot-version` is only needed for a stored return.

## Unreleased — POST /v1/send HTTP 200 flip (ingest-first stage 9); backend is deployed (release 168427); ready to publish

`POST /v1/send` answers HTTP 200 for every document it stores; the outcome is in the body (Taxually-Einvoicing `docs/features/ingest-first/stage9.md`). This ships with the backend stage 9 release, not before: against today's production a rejection is still a 422 and `ACCUMULATED` a 202, both of which the SDK also handles. Stacks on the stage 7 block below. Nothing here is released; the product owner publishes.

- SDK: new `SendResult` type (`InvoiceSubmitResponse` is now a deprecated alias) with `ok`, `clearanceStatus`, `error`, `errors`, `outcome`, `statusClass`, `nextStep`, `warnings`, `id`; `RECEIVED` with a `PROCESSING_DELAYED` warning is documented; `RetryInvoiceRejectedResponse` for the 200 `{ ok: false, clearanceStatus: 'REJECTED' }` body of `POST /v1/invoices/{id}/retry`. New `throwOnRejected` option on `ClearvoClient` and per `submitInvoice` call, **default true for exactly one SDK major**: a stored `REJECTED` or `NEEDS_INFO` outcome throws `ClearvoError` (status 422, `code`, `errors`, `body`), preserving the old throw-on-rejection behaviour; false returns the body. New `isRejected(result)` helper. 4xx and 5xx still throw. A 200 or a 202 `ACCUMULATED` both return the body. The default flips to false in the next major.
- MCP: `submit_invoice` returns the full 200 body but sets `isError: true` when `outcome` is `REJECTED` or `NEEDS_INFO`, so an agent does not treat a stored-but-unsent document as sent. The description keeps the Spain (Canary Islands / IGIC / F2, `VERIFACTU_TAX_TERRITORY_REQUIRED`), self-billing and Germany-over-Peppol (`PEPPOL_CUSTOMER_UNREACHABLE`, alternatives) guidance, rewritten for the 200 contract.
- CLI: `clearvo send` exits 1 for a stored `REJECTED` or `NEEDS_INFO` outcome (it used to via the HTTP 422), prints the JSON body on stdout and the error, `errors[]` and `nextStep` on stderr; `--no-throw-on-rejected` exits 0. HTTP errors still exit 1.
- MCP: `submit_invoice` description and field descriptions synced with the hosted `lib/mcp/tools.ts` (a stored failure is a 200 with `outcome`, `errors[]` and `nextStep`; 4xx only for malformed, auth or plan, 429 and 409; 503 `INGEST_UNAVAILABLE`; `ACCUMULATED` is a 200). The tool already returned the body for any 2xx and still raises an error for a 4xx or 5xx. New check `npm run test:send-contract`.
- Contract update (backend fix A): `SendResult.outcome` gains `PROCESSING` (stored, status RECEIVED, not processed yet: keep `id`, poll `getInvoiceStatus` or wait for `invoice.status_changed`). There is no separate action-needed outcome: UNROUTABLE answers `NEEDS_INFO` (only the sender can move it; fix the recipient and follow `nextStep`), so `throwOnRejected` now throws for it like any `NEEDS_INFO`. UNDELIVERED is now `HELD` (was `CLEARED`); RECEIVED and UNROUTABLE are no longer `CLEARED`. `ok` is derived from status alone: false for REJECTED, NEEDS_INFO, SETUP_NEEDED and HELD_PLATFORM_FAULT, true otherwise; a replay of the same document carries the same `ok`, `error`, `errors[]`, `fixUrl` and `nextStep`. `StatusChangedWebhookPayload` gains `eventId` (stable across delivery retries: dedupe on it) and `seq` (increases per invoice: order by it, ignore a lower one than you applied). `throwOnRejected` and `isRejected` are unchanged (REJECTED and NEEDS_INFO only; `ok: false` SETUP_NEEDED / HELD_PLATFORM_FAULT are holds and do not throw). Wording: Fix & Resubmit is now "resend the corrected document to POST /v1/send with the same invoice number".
- CLI: `clearvo send` prints how to poll on `PROCESSING` (exit 0) and exits 1 on an UNROUTABLE `NEEDS_INFO` (fix the recipient; `--no-throw-on-rejected` exits 0).
- MCP: `submit_invoice` and `poll_status` descriptions synced with hosted `lib/mcp/tools.ts` (PROCESSING is not an answer, UNROUTABLE is NEEDS_INFO, `ok` semantics). `isError` stays limited to `REJECTED` / `NEEDS_INFO`, as on the hosted MCP.
- Backend follow-up (not in this repo): hosted `lib/mcp/tools.ts` `submit_invoice` does not yet mention `PROCESSING_DELAYED` or the `ACCUMULATED` 200.

## Unreleased — e-invoice lifecycle (ingest-first); backend is deployed; ready to publish

Descriptions and types for the e-invoice lifecycle as designed (Taxually-Einvoicing PR 17863, stage 7): a well-formed document is stored and answered 200, the result is in the body, one status model, a general `invoice.status_changed` webhook with subscriber-selected statuses. Pairs with clearvo-marketing PRs 81 and 82.

NOT FOR RELEASE until the ingest-first backend (stage 7) ships. Nothing below works against production today.

- SDK: `ClearanceStatus` gains `RECEIVED`. New `StatusClass`, `NextStep`, `WebhookEventName` and `StatusChangedWebhookPayload` (the `invoice.status_changed` body: from, to, statusClass, terminal, reason, nextStep, at, test). `InvoiceSubmitResponse` gains `statusClass`, `nextStep`, `id`, `outcome`, `terminal` and `warnings` (adds `IDEMPOTENCY_KEY_REUSED_ACROSS_DOCUMENTS` and `NO_IDENTITY_NO_DEDUP`); `InvoiceStatusResponse` gains `statusClass` and `nextStep`. `Webhook` and `CreateWebhookInput` gain `statuses`; `TestWebhookInput` gains `to`. Doc comments updated: a reused idempotency key for a different document is a warning, no longer 409 `IDEMPOTENCY_KEY_REUSED`; `MISSING_IDENTITY_FIELD` is gone; `HELD_AWAITING_AUTHORIZATION` (`MANDATE_SUPPORT_NOT_OPERATIONAL`) for a country that is not enabled for the account yet (including live Portugal submissions), released automatically once it is enabled; `NOT_SUPPORTED` means dated before the mandate's support start. No runtime change.
- MCP: `submit_invoice` states that a 200 means stored, not accepted, and what to do per outcome and status class; `poll_status` lists every status by class (including `RECEIVED`) and points to the webhook as the push alternative; `get_invoice` mentions `statusClass` and `nextStep`; `create_webhook` gains the `statuses` array and documents `invoice.status_changed` (not covered by `*`); `list_webhooks` output mentions `statuses`; `test_webhook` gains `to` and the `invoice.status_changed` event.
- CLI: `webhooks create --statuses <list>`; `webhooks test --to <status>` and `--event invoice.status_changed`; help text notes `*` excludes `invoice.status_changed`.
- Backend follow-up (not in this repo): the hosted MCP descriptions in Taxually-Einvoicing `lib/mcp/tools.ts` need the same wording in stage 7.

## Unreleased — unsupported country is a 200 zero-tax result (HOLD: depends on the backend release; do not publish before it deploys)

`POST /v1/tax/calculate` no longer returns 422 `country_not_supported` for a well-formed country we do not support (for example JE, GG, IM, QA). It returns 200 with `totalTax` 0, `taxTreatment: 'UNSUPPORTED_JURISDICTION'`, an `unsupportedJurisdiction` field and a `country_not_supported` warning. A country code that is not valid ISO 3166-1 alpha-2 is a 422 `invalid_country` naming the field. The calculation ledger gains outcome `unsupported_country`.

- SDK: new `TaxCalculateTreatment` (includes `UNSUPPORTED_JURISDICTION`, still open to other strings) used for `TaxCalculateResponse.taxTreatment`; `TaxCalculateResponse.unsupportedJurisdiction?: { country; party: 'customer' | 'seller' }`; new `TaxCalculateWarning` (`message?`, `country?`, `party?`, `hint?`) used for `warnings`. Additive. Callers that caught a 422 `country_not_supported` now get a 200 and should test `unsupportedJurisdiction`.
- MCP: `calculate_tax` description names the 200 / `UNSUPPORTED_JURISDICTION` behaviour and the 422 `invalid_country` case.
- CLI: no change (`clearvo calculate` prints the response).

Also on `POST /v1/tax/calculate` (HOLD: depends on its own backend release): a supported non-US country or region with no tax rate on file now returns `taxTreatment: 'RATE_UNAVAILABLE'` (`taxCode` `O`, 0 tax) instead of `STANDARD` / `S` at 0. It stays HTTP 200 with `degraded: true`, `degradedReason: 'RATE_NOT_FOUND'` and a `rate_not_found` warning; each affected line has outcome `UNKNOWN_TREATMENT` / `rate_not_found`. SDK: `TaxCalculateTreatment` gains `RATE_UNAVAILABLE`. MCP: `calculate_tax` description names it.

## Unreleased — live Filings (backend is deployed); ready to publish

Returns read live (id `ret_...`) can be listed, read, approved and have their documents downloaded. A live return has only one action, approve, which cannot be undone or withdrawn.

- SDK: `FilingStatus` gains `IN_PREPARATION`, `READY_FOR_APPROVAL`, `NEEDS_ATTENTION`. `ListFilingsParams` gains `view: 'open' | 'backdated'` and `backdated`. `ListFilingsResponse` gains `live` and `emptyState`. `FilingSummary` gains `live`, `isNil`, `paymentDeadline`, `paymentDeadlineLabel`, `backdated`, `amountLabel`; `amountDue` and the period fields can be null and the stored-only fields (`snapshotVersion`, `taxCollected`, `filingClass`, `pauseEndsAt`) are now optional, as is everything on `FilingDetail` beyond the summary. New `FilingDocument`, `FilingDetail.documents` and `approveConfirmation`, `FilingActionResponse.message`. `approveFiling(id, snapshotVersion?)` takes no version for a live return. New `downloadFilingDocument(id, docId)`. Breaking for TypeScript callers that read the now-optional fields without a check.
- MCP: `list_filings` gains `backdated` and `view=open`; `list_filings`, `get_filing` and `approve_filing` descriptions match the backend for live returns.
- CLI: `clearvo filings list --view open|backdated --backdated`, `clearvo filings approve` (`--snapshot-version` only for a stored return), new `clearvo filings document <id> <docId> --out <file>`.

## Unreleased — backend exemption certificate number check (Taxually-einvoicing 17707) is deployed; ready to publish

Exemption certificates now carry a warn-only number format check. `certificateRef` is the number printed on the certificate; a number that does not match the state's documented format is still saved and flagged.

- SDK: types `ExemptionCertificateNumberFormatStatus`, `ExemptionCertificateNumberFormat` (`numberFormatStatus`, `numberFormatWarning`), `ExemptionCertificateWarning` and `CreateExemptionCertificateResponse` (`warnings[]`). The SDK has no exemption certificate methods yet, so these are types only.
- MCP: `create_exemption_certificate` `certificateRef` description updated to match the backend.
- CLI: no exemption certificate commands exist, so nothing to change.

## Unreleased — backend default-shipping-facts (Taxually-einvoicing 17718) is deployed; ready to publish

Additive: default US shipping facts. A customer can save a standing answer for `shippingCarrier`, `chargeAvoidable` and `actualCostOfShipment` as a rule; it fills a line that omits the fact, and the shipping rules still decide.

- SDK: `TaxCalculateRequest.lineItems[]` gains `shippingCarrier`, `chargeAvoidable`, `actualCostOfShipment`; `TemplateParamDto` gains `optionLabels`.
- MCP: `calculate_tax` (and `quote_duties`) line items gain the three fields; `list_rule_templates` names the `default_shipping_carrier`, `default_shipping_charge_avoidable` and `default_shipping_actual_cost` templates.
- CLI: no change (`clearvo calculate` reads a JSON file).

## Unreleased — publish only AFTER the backend sandbox inbound simulator PR (Taxually-einvoicing 17701) and the registration-based country fix are deployed

New endpoint `POST /v1/receive/simulate` (sandbox keys only): create sample received invoices and credit notes from a fictional supplier, through the same pipeline as a real received document (stored, archived, `invoice.received` webhook, no email). The documents are received under one of the entity's tax registrations (`country`: DE or FR, any country the entity is established or VAT-registered in). Needs the docs PR in clearvo-marketing (`public/openapi.json`, docs page, `llms.txt`) to ship with it.

- SDK: `client.simulateReceivedInvoices({ country?, type?, count?, supplier?, totalAmount?, currency?, lines?, issueDate?, businessStatus?, entityId? })`, with `SimulateReceivedInvoicesInput` and `SimulateReceivedInvoicesResponse` types. `ReceivedInvoiceFields.intakeChannel` lists the France and `SANDBOX_SIMULATION` values.
- MCP: `simulate_received_invoices` tool.
- CLI: `clearvo receive simulate [--country] [--type] [--count] [--total] [--currency] [--issue-date] [--status] [--entity]`.
- Not bumped: the product owner sets versions when publishing.

## Unreleased — backend webhook test-event PR (Taxually-einvoicing 17676) is deployed; ready to publish

New endpoint `POST /v1/webhooks/test`: send a signed test event to one of your webhooks and see what your endpoint answered.

- SDK: `client.testWebhook({ webhookId, event?, invoiceId? })`, with `TestWebhookInput` and `TestWebhookResponse` types.
- MCP: `test_webhook` tool.
- CLI: `clearvo webhooks test <id> [--event <event>] [--invoice <invoiceId>]`.

## Unreleased — publish only AFTER the backend Filings data upload PR (Taxually-einvoicing 17450) is deployed

Additive: the public Filings API (tax returns for any country or scheme the filing service supports; US states are one example) is now in the SDK, MCP and CLI: filing setup, the return lifecycle and the data upload. Not published; the product owner publishes to npm. Needs the docs PR in clearvo-marketing (`public/openapi.json`, `/docs/filings`) to ship with it.

- SDK: `listFilingSetups`, `getRegistrationFilingSetup`, `updateRegistrationFilingSetup` (request, defer or stop), `getFilingBankAccount`, `listFilings`, `getFiling`, `approveFiling`, `undoFilingApproval`, `pauseFiling`, `resumeFiling`, `skipFiling`, `setFilingPrepayment`, `listFilingChangeRequests`, `requestFilingChange`, `getFilingSummaryCsv`, `getFilingTransactionsCsv`, `getFilingProof`, `generateSandboxFiling`; data upload: `listFilingUploadMonths`, `getFilingUploadMonth`, `uploadFilingDataFile` (one call per file, several files per month), `deleteFilingDataFile`, `processFilingUploadMonth` (needs `declarationAccepted: true` and the `declarationVersion` shown with the month, nothing else), `getFilingUploadErrorReport`, `getFilingUploadTemplate('json' | 'csv' | 'xlsx')`. Every method takes an optional `entityId` (account-scoped keys). New types `Filing*`, `FilingUpload*`, `ProcessFilingUploadMonthInput`, `UpdateRegistrationFilingSetupInput`. `ClearvoError.message` / `.code` are now filled from the Filings routes' `{ error: CODE, message }` shape, and `ClearvoError.body` carries the whole error body (`existingId` and `reason` on FILE_ALREADY_ADDED, `filesWithErrors` on FILE_ERRORS and SYSTEM_FILE_ERRORS, `contactUrl` on SYSTEM_FILE_ERRORS, `currentVersion` / `declaration` on DECLARATION_VERSION_MISMATCH; new types `ClearvoErrorBody`, `FilingUploadErrorCode`). `FilingSetup.frequencyOptionsSource` is `'live' | 'fallback'`. MCP: upload refusals read `HTTP <status>: <CODE>`, `Message:`, `Details:` like the hosted connector; `process_filing_upload_month` requires `declarationAccepted` and `declarationVersion`. CLI: Filings errors print `Details:` and the next step.
- MCP: 23 tools, 1:1 with the hosted connector: `get_registration_filing_setup`, `update_registration_filing_setup`, `list_filing_setups`, `get_filing_bank_account`, `list_filings`, `get_filing`, `approve_filing`, `undo_filing_approval`, `pause_filing`, `resume_filing`, `skip_filing`, `set_filing_prepayment`, `list_filing_change_requests`, `request_filing_change`, `generate_sandbox_filing`, `list_filing_upload_months`, `get_filing_upload_month`, `upload_filing_data_file` (base64 content), `replace_filing_data_file`, `delete_filing_data_file`, `process_filing_upload_month`, `get_filing_upload_error_report`, `get_filing_upload_template`. `create_webhook` lists the `filing.*` events. API errors show the sentence and `Code:` of a Filings error. New `npm run test:filings-tools` (against a local API stub).
- CLI: `clearvo filings list|get|approve|undo|pause|resume|skip|prepayment|csv|proof|bank-account|sandbox-generate|setups`, `clearvo filings setup get|request|defer|stop`, `clearvo filings change-requests list|create`, `clearvo filings upload months|month|add|delete|process|error-report|template`. Actions take `--snapshot-version`; `upload process` needs `--accept-declaration` and `--declaration-version`. API errors print the sentence and `Code:` of a Filings error.
- Removed from the Filings upload work (the backend no longer has them), so none of them ships: `POST /v1/filings/upload/months/{month}/close` and the MCP tool `close_filing_upload_month` (a month is finished by approving the return; an earlier-period month stays open until a submitted or approved return locks it; the `closed` month state still exists for old rows and is read-only). `process` takes only `declarationAccepted` and `declarationVersion`: `acknowledgeRejectedRows` (SDK input, MCP argument, CLI `--acknowledge-rejected`) and the `ACKNOWLEDGEMENT_REQUIRED` code with `rejectedRows` / `rejectedFiles` are gone. If any row in a file has an error the whole file is not used, and `process` is refused with `409 FILE_ERRORS` (`filesWithErrors`) until the file is fixed or removed, or `409 SYSTEM_FILE_ERRORS` (`filesWithErrors`, `contactUrl`) when a file prepared for the customer has errors; warnings never block. The month view's `canConfirm` and `allowedActions.process` are false while any file has errors. Declaration version is `2026-10-13.1`. The error report is available for a processed file with errors or warnings (`404 no_error_report` otherwise) and its link is https only. New types `FilingUploadErrorCode` values `FILE_ERRORS` and `SYSTEM_FILE_ERRORS` replace `ACKNOWLEDGEMENT_REQUIRED` and `MONTH_NOT_CLOSABLE`.

## Unreleased — publish only AFTER the backend webhook destination guard PR (Taxually-einvoicing 17605) is deployed

Behaviour change in the API, mirrored here: a webhook `url` must be a public HTTPS address (no credentials, no internal or private addresses, including a name that resolves to one) and redirects are not followed.

- MCP: `create_webhook`'s `url` description states the rule.
- CLI: `webhooks create --url` help states the rule.

## Unreleased — publish only AFTER the backend send-pipeline PR (Taxually-einvoicing 17436) is deployed

Behaviour change in the API, mirrored here: `POST /v1/send` accepts a malformed or incomplete invoice, runs the rules (normalise, enrich), then validates. A failure returns `422 { ok: false, error: { code, message, ... }, errors: [{ path, errorCode, message, ... }] }` and stores the document as NEEDS_INFO or REJECTED. `error` is now an object, not a string, and the old `details[]` is gone. If the validation rules cannot load the call returns `503 VALIDATION_RULES_UNAVAILABLE` with nothing stored. Rule windows (`effectiveFrom` / `effectiveTo`) are judged against the time the platform ingested the document, not the document's date.

- SDK: `ClearvoError.message` is now the real message (it read "[object Object]" for the new 422 body), `ClearvoError.code` is filled from `error.code`, and the new `ClearvoError.errors` carries the per-field failures. New types `SendRejectionEntry`, `SendRejectionBody`, `InvoiceRecordTimestamps` (`ingestedAt`). `RuleCondition` gains `caseSensitive`; `Rule.legalBasisTag` can be `PLATFORM_INVARIANT` on a platform default; `SimulateRuleInput.evaluatedAt`; `RulesEngineSchema.formatVocabulary`. Documented: the new operators `on_or_after`, `before`, `matches_format`, `not_matches_format` and the functions `REGEX_REPLACE`, `NEGATE`, `MULTIPLY`, `DIVIDE`, named `PARSE_DATE` formats (all discoverable through `getRulesEngineSchema()`), and `422 SYSTEM_RULE_SHAPE_FROZEN` on editing the shape of a platform LEGAL_MANDATE or PLATFORM_INVARIANT rule.
- MCP: API errors list the `errors[]` (path, code, message); `submit_invoice` documents the accept-then-validate behaviour, the 422 shape and the 503; `list_invoices` / `get_invoice` mention `ingestedAt`; `create_rule` / `update_rule` / `simulate_rule` gain `caseSensitive` on conditions, ingestion-time wording on the rule window, and `simulate_rule` gains `evaluatedAt`.
- CLI: API errors print the `errors[]` and the object-shaped `error` message.

## Unreleased — publish only AFTER the backend AP first-class line fields PR (Taxually-einvoicing 17405) is deployed

Breaking (pre-launch hard cut, matches the backend): `glAccount`, `costCenter`, `intendedUse` and `accountAssignment` are regular flat fields on `lineItems[]` of `POST /v1/tax/calculate` (purchase side) and are echoed post-rule on the response lines; they are no longer custom properties. `commodityCode` / `commodityCodeScheme` are unchanged on the wire. Custom properties are only for data that is not in the platform schema.

- Sending any built-in field name (these four, `commodityCode`, `commodityCodeScheme`, any other built-in catalog name) under `customProperties` returns `400 BUILT_IN_PROPERTY_AS_CUSTOM`; the message names the flat field to send. `POST /v1/rules-engine/properties` with a `propertyKey` equal to a built-in name returns `422`. Property definitions no longer carry `isSystem`.
- `accountAssignment` accepts `stock | expense | asset | project` or a raw ERP code (SAP KNTTP letter, Coupa account type) on input; the response always echoes one of the four. A code with no mapping is dropped with the `AP_ACCOUNT_ASSIGNMENT_UNKNOWN` warning.
- SDK: `TaxCalculateRequest.lineItems[]` and `TaxCalculateResponse.lineItems[]` gain the four fields; new types `AccountAssignment` and `CustomPropertyErrorCode`; `ClearvoError.code` carries the API's `code` (e.g. `BUILT_IN_PROPERTY_AS_CUSTOM`); `RulePropertyDefinition.isSystem` is removed (the `isSystem` on rules and templates is a different concept and stays).
- MCP: `calculate_tax` line schema gains the four fields and documents header and line `customProperties` as for non-schema data only; `list_rule_property_definitions` / `create_rule_property_definition` descriptions no longer call the AP fields system-seeded custom properties and state the 422. Tool errors now include the API `Code:`.
- CLI: `clearvo calculate` help documents the four line fields; `rules properties` help is reworded; API errors print a `Code:` line.
- Rules that used `customProperties.glAccount|costCenter|intendedUse|accountAssignment` use the flat names `glAccount`, `costCenter`, `intendedUse`, `accountAssignment` (the backend rewrites stored rules).

## Unreleased — publish only AFTER the backend buyer-held exemption certificates PR is deployed

Additive: exemption certificates gain `holderRole`: `SELLER_COLLECTED` (a certificate one of this entity's customers gave it; the existing behaviour) or `BUYER_HELD` (a certificate this entity holds as a buyer and gives its suppliers; applied only to its own purchase-direction calculations). Buyer-held certificates belong to Purchases (AP), an Enterprise-only sub-solution: without it `BUYER_HELD` returns 403 `ap_not_included` or `ap_not_enabled`; with it `holderRole` is required on `POST` and `GET /v1/tax/exemptions` (400 `holder_role_required`). `customerRef` is required for `SELLER_COLLECTED` and must be omitted for `BUYER_HELD`. A buyer-held certificate is created active. `certificateType` gains `INGREDIENT_COMPONENT`; Ireland's `EXPORT_AUTHORIZATION` (form 56B) is allowed for both roles.

- MCP: `create_exemption_certificate` gains `holderRole`, `customerRef` is now optional (SELLER_COLLECTED only), `certificateType` adds `INGREDIENT_COMPONENT`, and the description is rewritten. New read-only tool `list_exemption_certificates` (`holderRole`, `status`, `country`, `region`, `page`, `limit`, `entityId`).
- SDK types: `ExemptionHolderRole`, `ExemptionCertificateApplied`, `CertificateHint`, `HeldCertificateRecovery`, `ApDecisionWebhookPayload`; purchase calculation lines gain `exemption`, `certificateHint` and `recovery`; `taxVerification.reasonCode` gains `EXEMPT_CERT_ON_FILE_TAX_CHARGED` (outcome OVERCHARGED: the charged tax is non-deductible; recover it from the supplier first, there is no state refund path).
- Webhook: `ap.decision` payload gains `certificateId` and `recovery`.
- Certificates apply conservatively: only when category-scoped or the line's intended use (`intendedUse`, or `accountAssignment: "stock"` for resale) matches the certificate type; validity is judged on the document date. Otherwise the line carries a `certificateHint` and its tax is unchanged.
- SDK and CLI have no exemption-certificate methods or commands today, so none were added.

## Unreleased — publish only AFTER the backend Explore AP decision fields PR is deployed

Additive: Explore can filter the purchase decision, the calculation list distinguishes a missing purchase order, and the field list can be requested in a small form.

- MCP `query_data` and `get_query_fields` offer the `tax_calculation_line_items` dataset (the API already accepted it; `clearvo query run --dataset` too). The tool descriptions name the fields `apOutcome`, `apReasonCode`, `useTaxReviewRequired`, `poLinkStatus` and, per line, `statedTaxAmount`, with an example filter (`apOutcome in OVERCHARGED,HELD` on `tax_calculations` with `transactionDirection = purchase`).
- `GET /v1/query/fields` accepts `dataset`, `compact` and `field`. SDK `getQueryFields({ dataset, compact, field })`; CLI `clearvo query fields <dataset> --compact --field <name>`; MCP `get_query_fields` is compact by default (enums of more than 25 values are returned as `enumCount`, `enumSample`, `valuesHint`). Until the backend is live the new parameters are ignored and the full payload is returned.
- SDK: `QueryDataset` includes `tax_calculation_line_items`. `QueryFilterOperator` is now the set the API accepts (`eq`, `ne`, `gt`, `lt`, `between`, `in`, `contains`, `isNull`); the earlier `neq`, `gte`, `lte` were never accepted by the backend. `QueryFieldDefinition.enumValues` is `{ code, label }[]` (that is what the API returns), with `enumCount`, `enumSample`, `valuesHint`, `sortable`. `QueryFieldsResponse.datasets` is partial.
- CLI `query run --filter` and the MCP `query_data` operator enum use the same operators; `between` takes comma-separated values.
- `poLink.status` on tax calculation list rows is `NONE | LINKED | NOT_FOUND` (SDK `TaxCalculationSummary`, MCP `list_tax_calculations` description). Rows committed before the backend recorded it read `LINKED` when they carry a PO reference.
- MCP `calculate_tax` documents `lineItems[].supplyType` (`GOODS` | `SERVICES`, purchase lines) and the address fields of `shipTo` (request and line); SDK adds `supplyType` to the calculate line item.

## Unreleased — publish only AFTER the backend use tax vendor claim PR is deployed

Additive: US use tax `lineItems[].useTax` gains `vendorClaim` (`{ amount, basis: "OVERCHARGE_VS_EXPECTED" | "TAX_NOT_DUE" }` or `null`) and `taxExpectedFromVendorRate`; `taxVerification.overchargeVsExpected` and `poComparison.poTaxExpectedFromVendor` / `invoiceTaxExpectedFromVendor` on use tax lines. New assumptions `UNEXPLAINED_CHARGE_ASSUMED_LOCAL`, `OTHER_STATE_CHARGE_NOT_CREDITED`, `OTHER_STATE_CHARGE_CREDITED`.

- SDK: `TaxCalcUseTax.vendorClaim`, `taxExpectedFromVendorRate`; `taxVerification.overchargeVsExpected` and the two poComparison fields.
- MCP `calculate_tax`: the use tax description names the vendor claim and the new treatment.
- Behaviour: a charge matching no known rate is assumed local for the delivery state and credited up to the use tax; above the expected tax it is `OVERCHARGED` with a claim. A charge at another state's rate is credited only where the delivery state's rule allows it, else claimed whole (`TAX_NOT_DUE`). CLI: no change.

## Unreleased — publish only AFTER the backend US use tax PR is deployed

Additive: US consumer's use tax on purchases. `POST /v1/tax/calculate` with `transactionDirection: "purchase"` accepts `shipTo` (request level) and `lineItems[].shipTo`; a purchase delivered to a US state enabled for use tax returns `lineItems[].useTax` (use location with basis, tax due, tax charged by the vendor, credit allowed, self-assessed amount, per-authority breakdown, assumptions, vendor-charge story) and the response header `selfAssessedTaxAmount` / `selfAssessedKind: "USE_TAX"`. New `taxVerification.reasonCode` values `USE_TAX_SELF_ASSESSED`, `USE_TAX_SHORTFALL_SELF_ASSESSED`, `USE_TAX_VENDOR_CHARGE_REVIEW`.

- SDK: new `TaxCalcShipTo`, `TaxCalcUseTax`, `TaxCalcVendorChargeStory`; `shipTo` on the calculate request and its line items; `useTax` on the response line; the three reason codes.
- MCP `calculate_tax`: `shipTo` (request and line) and a use tax description; `list_tax_calculations` notes `USE_TAX`.
- Behaviour: a charge matching another state's rate, or unexplained, earns no credit (the full use tax is self-assessed and `reviewRequired` is true). A purchase invoice with no `statedTaxAmount` is treated as the vendor having charged 0 (assumption `VENDOR_TAX_NOT_PROVIDED_ASSUMED_ZERO`); a purchase order is not. The `trusted` supplier flag does not apply to use tax lines.
- CLI: `clearvo calculate <file>` passes the JSON body through, so `shipTo` works with no flag change.

## Unreleased — publish only AFTER the backend Purchases (AP) gating PR is deployed

Additive: Purchases (AP) is now an Enterprise-only sub-solution of Tax Calculations (backend `tax_calculations_purchases`). Purchase-direction and `purchase_order` calculations, the Coupa Call Out, and the AP-only supplier and settings fields return HTTP 403 `ap_not_included` (plan) or `ap_not_enabled` (switch it on under Settings > Solutions) without it. Sales are unaffected. SDK `listTaxCalculations({ direction })`, CLI `calculations list --direction`, MCP `list_tax_calculations` `direction`; doc comments on `transactionDirection` and `documentStage` (SDK) and the `calculate_tax` `transactionDirection` description (MCP) name the Enterprise requirement and the two codes. Until the backend is live the `direction` filter is ignored.

## Unreleased — Canonical Invoice v1 pass 2 S3 (payment) and S4 (totals): backend PRs 17021 and 17034 are deployed to production, so this block can be published; it is NOT published yet

**BREAKING**, no aliases: the send `payment` object is now `payment.means[]` (SDK `PaymentInput`, MCP `submit_invoice`). The old names return 422 `UNKNOWN_FIELD_RENAMED` naming the replacement.

- `payment.method|iban|bic|reference|mandateReference|creditorId|debitedIban` are now `payment.means[].<same name>` (an array, one entry per way of paying). Validation error paths read `payment.means[i].mandateReference` and `payment.means[i].debitedIban`.
- `payment.terms` (string) is now `payment.terms.text`; `payment.skonto.{days,percentOff,baseAmount}` is now `payment.terms.earlyPayment.{days,percent,baseAmount}`; `payment.dueDate` is removed (use the top-level `dueDate`). `payment.prepaid` is removed from the SDK and MCP types (the backend never read it; use `prepaidAmount`).
- SDK: new `PaymentMeansInput` and `PaymentTermsInput`; `PaymentInput` is `{ means?, terms?, installments? }`. MCP `submit_invoice` exposes `payment.means[]` only (as the backend tool does).
- Admin invoice-content-requirements paths are `payment.means[].method|mandateReference|creditorId|debitedIban`.

Totals behaviour change (input names unchanged: `statedPayableAmount`, `shipping`, `allowances`, `charges`, `prepaidAmount`): `statedPayableAmount` (now typed in the SDK) is authoritative and stored as stated; any difference from the lines-based recompute is the rounding amount (BT-114) with no cap. A gap over one minor unit is the WARNING `ROUNDING_RESIDUAL_OVER_TOLERANCE`, no longer a 422. New generator hold code `PAYABLE_AMOUNT_BR_CO_16` (invoice held when the stated amount would fail EN 16931 BR-CO-16 in the target format). The v1 invoice view always carries `totals.payableAmount`; allowance/charge entries gain `taxCode`, `taxCategory`, `taxRate`, `taxAmount`, `exemption`, `kind` (`freight`) and `carrier`; freight is a `totals.charges[]` entry; credit and debit notes use positive magnitudes. The SDK has no typed invoice-view or hold-code unions, so these are documentation only here.

## Unreleased — publish only AFTER the backend calculation request ledger PR is deployed

Additive: calculation request ledger (`GET /v1/tax/calculation-ledger`): every calculation request including commit=false quotes and rejections, with quote-to-final links. SDK `listCalculationRequests`, MCP `list_calculation_requests`, CLI `calculations requests`. Until the backend is live the endpoint 404s.

## Unreleased — publish only AFTER backend PR 17004 (Canonical Invoice v1 pass 2) is deployed

**BREAKING**, no aliases: client tax code field `exemptionReasonText` is now `invoiceReferenceText` (SDK `ClientTaxCode`/request types, MCP `create_client_tax_code`/`update_client_tax_code`, CLI `tax-codes create|update --invoice-reference-text`, replacing `--exemption-reason-text`). Tax-calculation request `reportingCurrency` is now `taxReportingCurrency`.

Also renamed in this release (send/invoice vocabulary, SDK `SubmitInvoiceInput`/`PartyInput`/invoice view types, MCP `submit_invoice`, CLI `invoices submit` help):

- Party objects: `endpointId` + `endpointSchemeId` are now `electronicAddress { value, schemeId }`; `taxIdCountry` is now `establishmentCountry`.
- Romania: the party `taxRegistered` flag is replaced by `countrySpecific.ro.supplierTaxRegistered` and `countrySpecific.ro.customerTaxRegistered`.
- Top level: `deductibleVatAmount` is now `deductibleTaxAmount`; `taxReportingAmounts { netAmount, taxAmount, grossAmount }` is now `taxReporting { taxExclusiveAmount, taxTotal, total }`.
- Error codes: `EXCHANGE_RATE_AND_TAX_REPORTING_AMOUNTS_BOTH_SUPPLIED` is now `EXCHANGE_RATE_AND_TAX_REPORTING_BOTH_SUPPLIED`; `MISSING_TAX_REPORTING_NET_AMOUNT` is now `MISSING_TAX_REPORTING_TAX_EXCLUSIVE_AMOUNT`; `MISSING_TAX_REPORTING_TAX_AMOUNT` is now `MISSING_TAX_REPORTING_TAX_TOTAL`; `INVALID_TAX_REPORTING_GROSS_AMOUNT` is now `INVALID_TAX_REPORTING_TOTAL`.
- Invoice view (`GET /v1/invoices/{id}`): `amountDue` is now `payableAmount`.
- Not typed in this repo: `POST /v1/invoices/{id}/deliver` body (`electronicAddress { value, schemeId }`) and `GET /v1/participants/lookup` (`electronicAddress`, `electronicAddressSchemeId`; `derivedFrom` value `electronicAddress`).

## Unreleased — publish only AFTER the backend customer-references PRs are deployed

Backend: Taxually-Einvoicing customer references (typed per-customer reference values, folding in the Peppol participant ID; `GET /v1/customer-reference-types`). Until it is live the API rejects `references` and still expects `peppolParticipantId`. Not released.

### @clearvo/mcp (additive, with one breaking input change)

- New tool `list_customer_reference_types` (optional `country`): the registry of reference kinds a customer can carry, e.g. `PEPPOL_PARTICIPANT_ID` (confirmation required) and `LEITWEG_ID` (Germany only, one per customer). Read-only.
- `create_customer`, `update_customer`, `upsert_customer_by_ref`: new `references` (`[{ type, value }]`, or `null`). BREAKING: `peppolParticipantId` is removed; send `{ type: 'PEPPOL_PARTICIPANT_ID', value: 'scheme:value' }` in `references` instead. Create and replace semantics: supplied replaces the whole list, `null` or `[]` clears it, omitted leaves it untouched (including on `upsert_customer_by_ref`). Bad items return 422 `INVALID_REFERENCES` with a per-item `index`. Tax and VAT numbers are not references.
- `list_customers` description: each customer returns `references` (replaces the top-level `peppol` object).
- `submit_invoice`: description and `countrySpecific.de.leitwegId` cover the stored-reference fallbacks (a stored confirmed Peppol ID and a stored `LEITWEG_ID` fill in only when the request has no explicit value; a Leitweg-ID is used as the electronic address only if its check digits are valid) and the `MISSING_CUSTOMER_ELECTRONIC_ADDRESS` / `MISSING_SUPPLIER_ELECTRONIC_ADDRESS` ERROR codes raised before any XML.

### @clearvo/sdk (docs only)

- `SubmitInvoiceInput.countrySpecific` doc comment covers the stored-reference fallbacks and the electronic-address error codes. The SDK has no typed customer methods, so no type changes.

### @clearvo/cli

- No change: the CLI has no customers command.

**2026-10-02 release: `@clearvo/sdk` 0.4.0, `@clearvo/mcp` 0.5.0, `@clearvo/cli` 0.4.0** (previous npm versions: 0.2.0, 0.3.0, 0.2.0). One combined release of every block below, each of which was gated on a backend change; all of those backend changes are deployed to production. The release includes breaking changes (classification codes replace `stripeTaxCode`, the `lines[]` tax-code and `vatRate`/`vatAmount` renames): read those blocks before upgrading.

## Customs duties: estimated import duty, import VAT/GST and customs fees

Backend branch: Taxually-Einvoicing `claude/duties-engine`. Until it is live, `POST /v1/duties/quote` returns 404, `duties`, `insurance` and the new line fields are ignored or rejected, and `dutiesEnabled` is not a known setting. Everything returned is an estimate and none of it is tax: it is never added to `totalTax`/`totalAmountWithTax`; `summary.importChargesAtCheckout` is the one amount a checkout may add, and `summary.totalAmountDue` (present only alongside it) is `totalAmountWithTax` plus that amount.

### @clearvo/sdk (additive, non-breaking)

- New `quoteDuties(input: QuoteDutiesInput): Promise<DutiesResult>` (POST `/duties/quote`): the `calculateTax()` body without `commit`, `idempotencyKey`, `documentStage` or `transactionDirection`. Stateless; a duty failure is a normal result with `duties.status: 'degraded'`, never a thrown error.
- New types `DutiesResult`, `DutiesRequest`, `DutiesBlock`, `DutiesSummary`, `DutyConsignment` (`QuotedDutyConsignment | DegradedDutyConsignment | NotApplicableDutyConsignment`, discriminated on `status`), `LineDuty`, `DutyMeasure`, `DutyRateExpression` (closed union: `ad_valorem_pct`, `top_up_to_pct`, `flat`, `specific`, `compound`, `alternative`, `min_max`), `DutyNotEvaluated`, and the closed enums `DutyEstimateReason`, `DutyPrecision`, `DutyCodeScheme`, `DutyCodeSource`, `DutyOriginSource`, `DutyDegradedReason`, `DutyNotApplicableReason`, `DutyCollectionReason`.
- `TaxCalculateRequest`: added `importerOfRecord`, `insurance`, `duties`, and a richer `shipFrom` (`TaxCalcShipFrom`: `postalCode`, `customsStatus`, ...); `lineItems[]` gain `commodityCodeScheme`, `countryOfOrigin`, `weight` and a per-line `shipFrom`.
- `TaxCalculateResponse`: added `duties`, `consignments`, `lineItems[].duty` and the duty fields of `summary` (`totalDuty`, `totalImportTax`, `totalImportFees`, `totalLandedCost`, `sellerBorneImportCosts`, `importChargesAtCheckout`, `totalAmountDue`). The IOSS `customsDuty` is the same EUR 3 that appears in the consignment `duty` (source `fee_rule`): never add the two together.

### @clearvo/mcp (additive)

- New `quote_duties` tool (read-only annotations), derived from `calculate_tax`'s input schema.
- `calculate_tax` takes `duties`, `insurance`, `shipFrom` (with `customsStatus`), `incoterms`, `importerOfRecord` and per-line `commodityCodeScheme`, `countryOfOrigin`, `weight`; its description now explains duties and no longer limits duty estimates to IOSS.
- `update_tax_settings` takes `dutiesEnabled`, `dutyRatePolicyForHs6` and `defaultCountryOfOrigin`.

### @clearvo/cli (additive)

- New `clearvo duties quote <file>` (`--entity`, `--pretty`): the same JSON file as `clearvo calculate`, without `commit`.

## Duties estimate and import settlement (Unreleased — publish only AFTER the backend PR is deployed)

Backend branch: Taxually-Einvoicing `claude/duties-estimate-settlement` (migration V20261005030000, new table `tax_calculation_import_settlements`). Until it is live, `POST /v1/duties/estimate`, `POST` and `GET /v1/tax/calculate/{id}/import-settlement` and `GET /v1/duties/settlement-variance` return 404. This branch also carries the customs-duties block above (`quoteDuties`, `quote_duties`, `duties quote`), which was not yet pushed. Everything an estimate returns is an estimate and none of it is tax; a settlement stores facts only and never changes a calculation or the entity's tax obligations.

### @clearvo/sdk (additive, non-breaking)

- New `estimateDuties(input: EstimateDutiesInput): Promise<DutiesEstimateResult>` (POST `/duties/estimate`): one product priced across up to 20 destinations. No commit, no calculation id, a read-only key is enough. Each destination has a `status` (`quoted`, `degraded`, `not_applicable`) and the same `duties`, `consignments`, `duty` and `summary` blocks as `quoteDuties()`; one bad destination never fails the call. The `product` block carries the resolved commodity code, scheme, `codeSource` and precision.
- New `recordImportSettlement(calculationId, input, entityId?)` (POST `/tax/calculate/{id}/import-settlement`): the customs entry's actual duty, import tax and fees for a committed calculation with a quoted duties block. Append-only, idempotent on calculation + consignment + `entryNumber` (`replayed: true` on a replay, 409 `settlement_conflict` for different actuals), `actual.currency` must equal the calculation's currency (422 `currency_mismatch`). Returns estimated vs actual, variance amount and percent per component and `withinEstimate`.
- New `getImportSettlements(calculationId, entityId?)` and `getImportSettlementVariance({ from, to, destination, precision }, entityId?)` (GET `/duties/settlement-variance`: count, mean and median variance percent by destination territory and precision tier).
- New types `EstimateDutiesInput`, `DutiesEstimateProductInput`, `DutiesEstimateDestinationInput`, `DutiesEstimateResult`, `DutiesEstimateDestination`, `DutiesEstimateProduct`, `ImportSettlementInput`, `ImportSettlement`, `ImportSettlementResult`, `ImportSettlementList`, `ImportSettlementVariance`, `ImportSettlementVarianceParams`.

### @clearvo/mcp (additive)

- New tools `estimate_duties` (read-only annotations), `record_import_settlement` (write, idempotent, not destructive) and `get_import_settlement` (read-only).

### @clearvo/cli (additive)

- New `clearvo duties estimate <file>`, `clearvo duties settle <calculationId> <file>`, `clearvo duties settlements <calculationId>` and `clearvo duties variance [--from --to --destination --precision]`.

## France e-reporting alignment: optional idempotency key on POST /v1/send

Until the backend is live, `x-idempotency-key` is still required and a request without it returns 400.

### @clearvo/sdk (additive, non-breaking)

- `SubmitInvoiceInput`: added `shipFrom` / `shipTo` (France own-goods stock transfers; one entry per movement, French leg only) and documented France purchase-direction support on `transactionDirection`. The `submit_invoice` MCP tool schema carries the same fields and wording.
- `submitInvoice(input, idempotencyKey?)`: the key was already an optional parameter; it is now optional on the wire too. It is now only the client's retry hint: every document gets a system-generated `sys-<hash>` identity key from its own fields (sale: `documentType` + `country` + `invoiceNumber`; purchase: also `supplier.taxId` and `issueDate`), returned in the `X-Idempotency-Key` response header, and that key alone deduplicates. Re-sending the same identity with different content returns `409 IDEMPOTENT_BODY_MISMATCH` (an earlier `NEEDS_INFO` or `REJECTED` attempt re-runs in place instead); reusing your key for a different document returns `409 IDEMPOTENCY_KEY_REUSED`; a missing identity field returns `422 MISSING_IDENTITY_FIELD`.

### @clearvo/mcp (behaviour change)

- `submit_invoice` no longer sends a client-derived `x-idempotency-key`; the API derives it from the invoice identity. A changed re-send of the same invoice is now refused 409 `IDEMPOTENT_BODY_MISMATCH` rather than replaying the first result.

### @clearvo/cli (behaviour change)

- `clearvo send <file>` no longer hashes the file into an `x-idempotency-key`; same server-side derivation and 409 behaviour as the MCP tool. Editing the file and re-submitting the same invoice number is now refused loudly instead of replaying.
## BREAKING: classification-code-map

Backend branch: Taxually-Einvoicing `claude/classification-code-map`. The backend removes `stripeTaxCode` outright (no alias) and replaces it with a vendor-agnostic `classificationCodes` array. Until it is live, `classificationCodes` is ignored or rejected and `CODE_MAP` is never returned. After it is live, `stripeTaxCode` is rejected; send `[{ system: 'stripe', code: 'txcd_...' }]` instead.

### @clearvo/sdk (BREAKING)

- `classificationSource` value `'STRIPE_CODE'` is now `'CODE_MAP'`. Line results gain optional `classificationSystem` and `classificationMatchedCode` (the matched code can be an ancestor of the one sent).
- New `ClassificationCode` (`{ system, code }`; system lowercase `[a-z0-9_]{1,30}`; known systems `stripe`, `shopify`, `hs`). `classificationCodes?` (max 5) added to `TaxCalculateRequest.lineItems[]`, `CreateProductInput`, `UpdateProductInput` and `Product`.

### @clearvo/mcp (BREAKING)

- `calculate_tax` line items, `create_product` and `update_product` take `classificationCodes` (max 5). `calculate_tax` description covers `CODE_MAP`.

### @clearvo/cli (BREAKING)

- `clearvo products create` and `clearvo products update` take a repeatable `--classification-code system:code` flag (max 5). Any `stripeTaxCode` in a `clearvo calculate` JSON file must become `classificationCodes`.

## Peppol credit and debit notes (Unreleased — publish only AFTER the backend PR 16945 is deployed)

Backend: Taxually-Einvoicing PR 16945. Outbound credit and debit notes can now be sent over Peppol in Belgium, Netherlands, Austria, Croatia, Slovakia, Ireland, Norway, Sweden, Denmark, Finland, Lithuania, Latvia, Estonia, Luxembourg, Slovenia, Iceland, Switzerland, Germany (Peppol format), Australia and New Zealand. Singapore, Japan and the UAE do not yet (422 `CREDIT_NOTE_PEPPOL_UNSUPPORTED`). A credit note reverses a previously accepted invoice in full; partial credit notes over Peppol are not supported yet (only France and Spain support partial). A debit note is sent as an invoice marked as a debit note. Germany: ZUGFeRD, XRechnung and Peppol all support credit and debit notes. Self-billed documents over Peppol for German entities remain unsupported.

### @clearvo/sdk (documentation only)

- Corrected the `CREDIT_NOTE_PEPPOL_UNSUPPORTED` JSDoc: it applies to Singapore, Japan and the UAE, no longer to Germany.

### @clearvo/mcp (documentation only)

- `submit_invoice` description and `documentType` description corrected the same way, with the full-reversal and debit-note behaviour.

## Peppol for Germany

Backend branch: Taxually-Einvoicing `claude/peppol-germany`. Until it is live, `PEPPOL` as a German invoice format is rejected and the received-document fields are absent. Germany can now send an invoice to the buyer over the Peppol network (Peppol BIS Billing 3.0), and every received Peppol or e-invoice reports what was checked and has a readable PDF copy. Not supported: Peppol self-billing for Germany. (Credit and debit notes: see "Peppol credit and debit notes" below.)

### @clearvo/sdk (additive, non-breaking)

- New `DeInvoiceFormat` (`ZUGFERD` | `XRECHNUNG` | `PEPPOL`); `UpdateEntityInput.defaultDeInvoiceFormat` and `Entity.defaultDeInvoiceFormat`; `countrySpecific.de.invoiceFormat` documented with the Peppol requirements and error codes.
- `InvoiceSubmitResponse` gains `documentFormat` (`UBL_PEPPOL_BIS`) and `delivery { channel: 'NETWORK', receiver, evidence }`. New `PeppolCustomerUnreachableResponse` type for the 422 `PEPPOL_CUSTOMER_UNREACHABLE` body (`reason`, `alternatives[]`, `evidence`).
- New `InboundValidation`, `ValidationOutcome` (now includes `BUSINESS_RULE_ERROR`, `NOT_VALIDATED`) and `ReceivedInvoiceFields` (`intakeChannel`, `receivedAt`, `validation`, `attachments`, `rendition`, `supersededBy`) for received rows from `listInvoices`.

### @clearvo/mcp (additive)

- `submit_invoice`: description covers Germany over Peppol (requirements, response, `PEPPOL_CUSTOMER_UNREACHABLE` and the new error codes, dry-run); `customer.endpointSchemeId` / `customer.endpointId` added.
- `update_entity`: `defaultDeInvoiceFormat`. `create_customer`, `update_customer`, `upsert_customer_by_ref`: `countrySpecific.de.invoiceFormat`.
- `list_invoices`, `get_invoice`: descriptions cover the received-document fields and the readable PDF copy.

### @clearvo/cli (additive)

- `clearvo send` help text covers the Germany `PEPPOL` format and `--dry-run` behaviour for it.

## Spain VeriFactu Canary Islands

Backend branch: Taxually-Einvoicing `claude/es-verifactu-igic-f2`. Until it is live, the new `countrySpecific.es` keys are ignored or rejected by the API. Clearvo registers Canary Islands (IGIC) invoices with the AEAT VeriFactu system under the same Spanish tax number; it does not file IGIC returns or the Canary SII.

### Rate-band vocabulary (BREAKING, all packages) — publish only after the rate-band-vocabulary backend PR has deployed

The public API now uses the central rates database's band names. Client tax code `rateBand` is `standard | middle | reduced | super_reduced | special | zero` (was `standard | reduced | second_reduced | super_reduced | zero`). Old `reduced` means what is now `middle`; old `second_reduced` is now `reduced`. `taxTreatmentOverride` is `STANDARD | MIDDLE | REDUCED | SUPER_REDUCED | SPECIAL | EXEMPT | ZERO` (`SECOND_REDUCED` removed). Affects `ClientTaxCodeRateBand` and `taxTreatmentOverride` (SDK), the `create_client_tax_code` / `update_client_tax_code` / `list_tax_codes` / `calculate_tax` schemas (MCP) and `--rate-band` (CLI).

### @clearvo/sdk (additive, non-breaking)

- `SubmitInvoiceInput.customer` is now `CustomerPartyInput` (`PartyInput` with `name` optional): a Spain VeriFactu simplified invoice (F2/R5, no customer identification) may omit it. Every other country still requires it server-side.
- New types `EsCountrySpecific`, `EsCustomerIdType`, `EsTaxTerritory`; `countrySpecific.es.customerIdType`, `es.noRecipientIdentification`, `es.numRegistroAcuerdoFacturacion` documented. `UpdateRegistrationInput.extraFields` documents `es_tax_territory` (`mainland` | `canary_islands` | `both`).

### @clearvo/mcp (additive)

- `submit_invoice`: `countrySpecific.es.customerIdType`, `noRecipientIdentification`, `numRegistroAcuerdoFacturacion`, `tipoFactura`; `customer.taxIdCountry`; `customer.name` no longer required by the input schema. Description covers the F2 rules (EUR 400 inference, EUR 3,000 cap) and the 2027-01-01 / 2027-07-01 dates.
- `update_registration`, `get_registration_field_definitions`: `es_tax_territory` documented.

### @clearvo/cli (additive)

- `clearvo send` and `clearvo registrations update --extra` help text covers the Spain VeriFactu simplified-invoice and Canary Islands fields (`es_tax_territory`, `customerIdType`, `noRecipientIdentification`).

## Entity bank accounts

Backend PR: Taxually-Einvoicing `claude/entity-bank-accounts`, `GET`/`POST /v1/bank-accounts` + `GET`/`PATCH`/`DELETE /v1/bank-accounts/{id}`. Until it is live in production, these SDK/MCP/CLI calls 404. Lets an entity store its own IBAN/BIC once per currency (plus one entity-wide DEFAULT, currency omitted) instead of resending it on every invoice — closes the gap noted on `payment.iban`'s own doc comment ("API-only per-invoice for now; no entity-level default"). Resolution order when an invoice's own `payment.iban` is omitted: the entity's account for the invoice's currency, then the entity's DEFAULT account, then nothing (today's pre-existing behaviour). A `payment.iban` given directly on the invoice always wins outright — this master data is a fallback, never an override.

### @clearvo/sdk 0.4.0 (additive, non-breaking)

- New `BankAccount`, `CreateBankAccountInput`, `UpdateBankAccountInput`, `ListBankAccountsResponse` types.
- New `listBankAccounts(entityId?)`, `createBankAccount(input)`, `getBankAccount(bankAccountId, entityId?)`, `updateBankAccount(bankAccountId, updates, entityId?)`, `deleteBankAccount(bankAccountId, entityId?)`.

### @clearvo/mcp 0.5.0 (additive, non-breaking)

- New `list_bank_accounts` / `create_bank_account` / `update_bank_account` / `delete_bank_account` tools, matching the SDK methods above one-for-one.

### @clearvo/cli 0.4.0 (additive, non-breaking)

- New `clearvo bank-accounts list|create|update|get|delete`, mirroring the `clearvo suppliers` command shape.

## IT/ES profile fields
## Unreleased — publish only AFTER the Tax Calculation CSV bulk import backend PR has merged and deployed

Backend PR: Taxually-Einvoicing `claude/tax-calc-csv-import`, `POST /v1/tax/calculate/import` + its `{batchId}`/`{batchId}/errors` siblings. Until it is live in production, these SDK/MCP/CLI calls 404. A dedicated, calc-only CSV bulk import path — deliberately separate from the existing e-invoicing bulk-send methods (`submitInvoicesBulk`/`submit_invoices_bulk`/`send-bulk`, which submit real invoices/reports) — for recording historical/backdated transactions or loading a batch of current data into the tax calculation audit trail. Always async: upload queues the batch, every clean transaction is committed immediately, and errored transactions are reported and never committed.

### @clearvo/sdk 0.4.0 (additive, non-breaking)

- New `importTaxCalculations(input: ImportTaxCalculationsInput): Promise<ImportTaxCalculationsResponse>` — uploads a CSV (raw text, not base64) and returns `{ batchId, status: 'UPLOADED' }` immediately.
- New `getTaxCalculationImportStatus(batchId: string, params?: GetTaxCalculationImportStatusParams): Promise<GetTaxCalculationImportStatusResponse>` — polls the batch plus a paginated page of its transaction groups (`TaxCalcImportBatch`/`TaxCalcImportTransaction`), each carrying a backend-supplied `statusLabel`/`outcomeLabel` alongside its enum (`TaxCalcImportOutcome`: `COMMITTED` | `ERROR`). Every import is final: there is no preview or confirm step — clean transactions are committed immediately, errored ones are reported and never committed.
- New `listTaxCalculationImportErrors(batchId: string, entityId?: string): Promise<ListTaxCalculationImportErrorsResponse>` — every transaction group that was not committed, for fixing and re-uploading just the affected rows.

### @clearvo/mcp 0.5.0 (additive, non-breaking)

- New `import_tax_calculations` / `get_tax_calculation_import_status` / `list_tax_calculation_import_errors` tools, matching the SDK methods above one-for-one.

### @clearvo/cli 0.4.0 (additive, non-breaking)

- New `clearvo import-tax-calculations <file> [--entity <entityId>]`.
- New `clearvo tax-calculation-import-status <batchId> [--page <n>] [--limit <n>] [--status COMMITTED|ERROR] [--entity <entityId>]`.
- New `clearvo tax-calculation-import-errors <batchId> [--entity <entityId>]`.

## Unreleased — publish only AFTER the IT/ES profile-field backend PR has merged and deployed

Backend PR: Taxually-Einvoicing `claude/it-es-profile-fields`, `GET`/`PUT /v1/it/profile`. Until it is live in production, these SDK/MCP/CLI calls 404. No secret is stored — Clearvo is the accredited SDI intermediary, so Italy has no per-entity credential at all. This registers/reads back the entity's required Regime Fiscale profile field, which previously had no way to be set ahead of time (only inline on `/v1/send` via `countrySpecific.it.regimeFiscale`, by a caller who already knew to). Also fixes a separate, unrelated data-quality issue: Spain's `es_nif` profile field was removed from the manifest entirely (no SDK/MCP/CLI change — it was never wired up on this side) since it duplicated the entity's own ES VAT registration number with no reconciliation between the two.

### @clearvo/sdk 0.3.0 (additive, non-breaking)

- New `setItProfile(input: SetItProfileInput): Promise<ItProfileResponse>` and `getItProfile(entityId?: string): Promise<ItProfileResponse>`. `SetItProfileInput` accepts only `regimeFiscale` plus the usual optional `entityId` for account-scoped keys.
- `ItProfileResponse` always returns `200`: `hasItRegistration` (false means `setItProfile` will 422 MISSING_IT_REGISTRATION — register an Italy tax number first), `configured`, `regimeFiscale` (null until set), and the full `options` list (code + label) so a caller can build a picker without hardcoding the RF01–RF19 enum.

### @clearvo/mcp 0.4.0 (additive, non-breaking)

- New `set_it_profile` / `get_it_profile` tools, matching the SDK methods above one-for-one.

### @clearvo/cli 0.3.0 (additive, non-breaking)

- New `clearvo it profile set --regime-fiscale <code> [--entity <entityId>]` and `clearvo it profile get [--entity <entityId>]`.

## FR credentials

Backend PR: Taxually-Einvoicing #16203 (`claude/fr-credentials-api`), `POST`/`GET /v1/fr/credentials`. Until it is live in production, these SDK/MCP/CLI calls 404. No secret is stored by this endpoint — it registers/reads back the entity's own French VAT number and reports honest per-capability onboarding status (`active` / `pending_activation` / `sandbox`) instead of a blind "saved", mirroring the pattern Poland's `set_pl_credentials`/`get_pl_credentials` already established.

### @clearvo/sdk 0.2.0 (additive, non-breaking)

- New `setFrCredentials(input: SetFrCredentialsInput): Promise<FrCredentialsResponse>` and `getFrCredentials(entityId?: string): Promise<FrCredentialsResponse>`. `SetFrCredentialsInput` accepts only `taxNumber` (French VAT number; SIREN is derived read-only in the response, never a request field) plus the usual optional `entityId` for account-scoped keys.
- `FrCredentialsResponse` always returns `200`: `sandbox` (matches the API key's environment, not a request field), `credentialStatus` (`active | pending_activation | sandbox | not_registered`), per-capability `capabilities.{einvoicing,ereporting}` (status/label/message/actionOwner), `verification.method: 'platform_configuration'` (a config check, never a live authority/partner call), `nextSteps` with `requiredInputs` for any placeholder field, `siren`/`siret` read-only, `previousTaxNumber` on overwrite, and `createdAt`/`updatedAt`.
- New `updateBusinessStatus(input: UpdateBusinessStatusInput): Promise<UpdateBusinessStatusResponse>` and `pollFrInbound(entityId?: string): Promise<FrInboundPollResponse>` — SDK parity for the already-shipped `PATCH /v1/invoices/{id}/business-status` and `POST /v1/fr/inbound/poll` endpoints (no wire-shape change, just SDK coverage catching up).

### @clearvo/mcp 0.3.0 (additive, non-breaking)

- New `set_fr_credentials` / `get_fr_credentials` tools, matching the SDK methods above one-for-one. Tool descriptions are explicit that `verification.method` is a configuration check, not a live check against the tax authority or the platform's France delivery partner.
- New `poll_fr_inbound` / `update_business_status` tools for the endpoints named above.

### @clearvo/cli 0.2.0 (additive, non-breaking)

- New `clearvo fr credentials set --tax-number <taxNumber> [--entity <entityId>]` and `clearvo fr credentials get [--entity <entityId>]`.
- New `clearvo fr inbound poll [--entity <entityId>]` for manually triggering the France inbound poll (the automatic poll already runs every 5 minutes).

## Rename: line items `vatRate`/`vatAmount` to `taxRate`/`taxAmount`

Backend PR: Taxually-Einvoicing branch `claude/vat-rate-to-tax-rate-rename`. Until it is live in production, the API still expects the old names, so these versions must not be published before it.

### @clearvo/sdk 0.2.0

**BREAKING** — e-invoicing line items (`LineItemInput`) use `taxRate` and `taxAmount`. The platform is global (VAT, GST and sales tax), so no API field name is tax-type-specific — the same convention `/tax/calculate` already followed.

- `taxRate` (was `vatRate`) — tax rate as a percentage, 0–100. **Always required** (now a required property on `LineItemInput`), even when `clientTaxCode` is supplied — missing/out-of-range is a 400 naming the field. A 0% line with no `clientTaxCode`/`taxTreatment` is rejected with `400 ZERO_RATE_NEEDS_TAX_TREATMENT` (it is not held NEEDS_INFO).
- `taxAmount` (was `vatAmount`) — optional; computed as `taxRate × line total` when omitted.
- Every response that echoes lines (including `GET /invoices/{id}`) returns `taxRate`/`taxAmount` too.
- Failure mode if you don't upgrade: the API rejects a request that still carries `lines[].vatRate` or `lines[].vatAmount` with **`422`** and `details[].code = "UNKNOWN_FIELD_VAT_RENAMED"`, each detail naming the `tax`-named replacement. There is no silent alias.
- **BREAKING** — the rest of the line item now matches the backend's canonical names too, so `/send` has one consistent line-item contract:
  - `discountPercent` (was `discount`) — percentage 0–100; new `discountAmount` — absolute amount; the two are mutually exclusive.
  - `unitOfMeasure` (was `unit`) — UN/ECE Rec. 20 unit code.
  - `sellerItemId` (was `itemCode`) — your own item identifier / SKU.
  - New optional `lineNumber` — 1-based position, defaults to the index in `lines[]`.
  - The retired `discount`/`unit`/`itemCode`/`exemption` line keys are rejected by the API with **`422`** and `details[].code = "UNKNOWN_FIELD_LINE_RENAMED"` — the same shape as `UNKNOWN_FIELD_VAT_RENAMED`.
- Invoice responses (`submit_invoice` result, `GET /invoices`, `GET /invoices/{id}`) carry `totalTax` (was `totalVat`). The SDK does not model the invoice totals block as a typed shape (`ListInvoicesResponse.invoices` is `unknown[]`), so this is a wire-level change with no type rename here.
- New compile-time guard `type-tests/vat-rate-to-tax-rate.test-d.ts` keeps all five retired names (`vatRate`, `vatAmount`, `discount`, `unit`, `itemCode`) off `LineItemInput`.
- Full `LineItemInput` field list — required: `description`, `quantity`, `unitPrice`, `taxRate`; optional: `taxAmount`, `clientTaxCode`, `taxTreatment`, `customerType`, `supplyType`, `lineNumber`, `discountPercent`, `discountAmount`, `unitOfMeasure`, `sellerItemId`.
- Unchanged: `clientTaxCode`/`taxTreatment`, and the Spain SII purchase-side `deductibleVatAmount` (CuotaDeducible).

### @clearvo/mcp 0.3.0

**BREAKING** — `submit_invoice` `lines[]` input schema: `vatRate` → `taxRate` (now in the line's `required` list); new optional `taxAmount` (was `vatAmount`); added `lineNumber`, `discountPercent` | `discountAmount`, `unitOfMeasure`, `sellerItemId` (the retired `discount`/`unit`/`itemCode`/`exemption` are rejected with `422 UNKNOWN_FIELD_LINE_RENAMED`). Tool descriptions for `submit_invoice` and `get_invoice` document the renames, the `422 UNKNOWN_FIELD_VAT_RENAMED` / `422 UNKNOWN_FIELD_LINE_RENAMED` rejections, and `totalTax` on responses. Desktop Extension manifest version aligned to 0.3.0.

### @clearvo/cli 0.2.0

**BREAKING** — `clearvo send <file>`: the invoice JSON's line items must use `taxRate`/`taxAmount`, `lineNumber`, `discountPercent` | `discountAmount`, `unitOfMeasure`, `sellerItemId`. A file still using `vatRate`/`vatAmount` is rejected by the API with `422 UNKNOWN_FIELD_VAT_RENAMED`; `discount`/`unit`/`itemCode`/`exemption` are rejected with `422 UNKNOWN_FIELD_LINE_RENAMED`. Responses carry `totalTax` (was `totalVat`).
