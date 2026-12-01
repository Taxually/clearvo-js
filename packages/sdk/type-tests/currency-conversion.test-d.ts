// The read-only `conversion` block, the `currencyConversion` tax setting and the registration `exchangeRateSource`.
import type { SendResult, PublicConversion, RateOrigin, InvoiceConversionFields, TaxSettings, CurrencyConversionMode, GetTaxSettingsResponse, UpdateTaxSettingsInput, CountryRequirements, TaxRegistration, AddRegistrationInput, UpdateRegistrationInput, UpdateRegistrationResponse } from '../src/types.js';
import type { ClearvoClient } from '../src/client.js';

declare const send: SendResult;
const conversion: PublicConversion | undefined = send.conversion;
const origin: RateOrigin | undefined = send.conversion?.rateOrigin;
const originLiteral: 'supplied' | 'clearvo' | undefined = send.conversion?.rateOrigin;
const publisher: { code: string; name: string } | undefined = send.conversion?.rateSource;
const rateDate: string | undefined = send.conversion?.rateDate;
const requested: string | undefined = send.conversion?.requestedDate;
const converted: { taxExclusiveAmount?: number; taxTotal?: number; total?: number } | undefined = send.conversion?.convertedAmounts;
const currency: string | undefined = send.conversion?.taxReportingCurrency;
void [conversion, origin, originLiteral, publisher, rateDate, requested, converted, currency];

// @ts-expect-error rateOrigin is one of supplied | clearvo
const badOrigin: RateOrigin = 'system';
void badOrigin;
// @ts-expect-error the block never names an internal source id
send.conversion?.rateSource?.sourceId;

declare const row: InvoiceConversionFields;
const rowOrigin: RateOrigin | undefined = row.conversion?.rateOrigin;
void rowOrigin;

// Settings: currencyConversion is one of three modes; null restores the default on write.
declare const settings: TaxSettings;
const mode: CurrencyConversionMode = settings.currencyConversion;
const modeLiteral: 'automatic' | 'off' | 'supplied-rate-required' = settings.currencyConversion;
void [mode, modeLiteral];
const restore: UpdateTaxSettingsInput = { currencyConversion: null };
const off: UpdateTaxSettingsInput = { currencyConversion: 'off' };
// @ts-expect-error not a conversion mode
const wrong: UpdateTaxSettingsInput = { currencyConversion: 'manual' };
void [restore, off, wrong];

declare const client: ClearvoClient;
const got: Promise<GetTaxSettingsResponse> = client.getTaxSettings();
const set: Promise<GetTaxSettingsResponse> = client.updateTaxSettings({ currencyConversion: 'supplied-rate-required' });
void [got, set];

// Requirements and registrations.
declare const req: CountryRequirements;
const sources: Array<{ code: string; name: string }> | undefined = req.currencyConversion?.permittedSources;
const def: { code: string; name: string } | null | undefined = req.currencyConversion?.defaultSource;
void [sources, def];
declare const reg: TaxRegistration;
const elected: string | null = reg.exchangeRateSource;
const add: AddRegistrationInput = { type: 'VAT', country: 'RO', exchangeRateSource: 'RO_BNR' };
const upd: UpdateRegistrationInput = { exchangeRateSource: null };
declare const updated: UpdateRegistrationResponse;
const echoed: string | null | undefined = updated.exchangeRateSource;
void [elected, add, upd, echoed];
