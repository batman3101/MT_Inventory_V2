import { supabase } from '@/lib/supabase';
import type {
  InventoryImportRow,
  PartPriceImportRow,
  SupplierImportRow,
  ValidationResult,
  BulkImportResult,
  FieldError
} from '@/types/bulkImport.types';

const VALID_CURRENCIES = ['VND', 'USD', 'KRW'];
const VALID_SUPPLIER_STATUS = ['ACTIVE', 'INACTIVE'];

// Column limits of the tables (database/db_setup.sql), checked before saving so a row is refused with a
// message in the preview instead of failing the whole import at the database.
const INT4_MAX = 2147483647;            // inventory.current_quantity INTEGER
const PRICE_MAX = 9999999999.99;        // part_prices.unit_price NUMERIC(12,2)
const MAX_LEN = {
  location: 50,                          // inventory.location VARCHAR(50)
  supplier_code: 20,
  supplier_name: 100,
  contact_person: 100,
  phone: 20,
  email: 100,
} as const;

// ============================================================================
// Helper Functions
// ============================================================================

/** A cell value as trimmed text, whatever type the sheet gave (numbers included). */
function text(value: unknown): string {
  if (value === undefined || value === null) return '';
  return String(value).trim();
}

function tooLong(field: keyof typeof MAX_LEN, value: string): FieldError | null {
  return value.length > MAX_LEN[field]
    ? { field, message: 'bulkImport.errors.tooLong', params: { max: MAX_LEN[field] } }
    : null;
}

/**
 * Check if part_code exists and return part_id
 */
async function getPartIdByCode(partCode: string): Promise<string | null> {
  const normalizedCode = partCode.trim().toUpperCase();
  const { data, error } = await supabase
    .from('parts')
    .select('part_id')
    .ilike('part_code', normalizedCode)
    .single();

  if (error || !data) return null;
  return data.part_id;
}

/**
 * Check if supplier_code exists for the factory and return supplier_id
 */
async function getSupplierIdByCode(supplierCode: string, factoryId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('suppliers')
    .select('supplier_id')
    .ilike('supplier_code', supplierCode.trim())
    .eq('factory_id', factoryId)
    .single();

  if (error || !data) return null;
  return data.supplier_id;
}

/**
 * Check if supplier_code is unique in DB for the factory
 */
async function isSupplierCodeUnique(supplierCode: string, factoryId: string): Promise<boolean> {
  const { data } = await supabase
    .from('suppliers')
    .select('supplier_id')
    .ilike('supplier_code', supplierCode.trim())
    .eq('factory_id', factoryId)
    .single();

  return !data;
}

/**
 * Check if inventory record exists for part + factory
 */
async function getExistingInventory(partId: string, factoryId: string): Promise<{ inventory_id: string } | null> {
  const { data } = await supabase
    .from('inventory')
    .select('inventory_id')
    .eq('part_id', partId)
    .eq('factory_id', factoryId)
    .single();

  return data;
}

/**
 * Is there already a price for this part in this factory on this date, with the same supplier
 * (or, when no supplier is given, also with none)? The table's UNIQUE(part_id, supplier_id, effective_from)
 * does not catch two rows without a supplier, because NULLs never compare equal.
 */
async function priceExists(partId: string, factoryId: string, effectiveFrom: string, supplierId: string | null): Promise<boolean> {
  let query = supabase
    .from('part_prices')
    .select('price_id', { count: 'exact', head: true })
    .eq('part_id', partId)
    .eq('factory_id', factoryId)
    .eq('effective_from', effectiveFrom);
  query = supplierId ? query.eq('supplier_id', supplierId) : query.is('supplier_id', null);
  const { count, error } = await query;
  if (error) throw error;
  return (count ?? 0) > 0;
}

/**
 * Validate email format
 */
function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

/**
 * Validate a calendar date written YYYY-MM-DD. The parts must form a real day: JavaScript's Date would turn
 * 2026-02-31 into March 3rd, which the database then refuses (or worse, would store another day).
 */
function isValidDate(dateStr: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return false;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (y < 1900 || m < 1 || m > 12 || d < 1) return false;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** A price with at most two decimals, as NUMERIC(12,2) stores it (more decimals would be rounded silently). */
function isValidPrice(value: unknown): boolean {
  return typeof value === 'number'
    && Number.isFinite(value)
    && value > 0
    && value <= PRICE_MAX
    && /^\d+(\.\d{1,2})?$/.test(String(value));
}

// ============================================================================
// Validation Functions
// (factoryId is the factory chosen when the file was picked; every lookup uses it, so a factory switch
// while validating cannot mix two factories)
// ============================================================================

export async function validateInventoryRows(
  rows: InventoryImportRow[],
  factoryId: string
): Promise<ValidationResult[]> {
  const results: ValidationResult[] = [];
  const seenPartCodes = new Set<string>();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const errors: FieldError[] = [];
    const partCode = text(row.part_code);
    const location = text(row.location);

    // Check part_code
    if (partCode === '') {
      errors.push({ field: 'part_code', message: 'bulkImport.errors.partNotFound' });
    } else {
      const normalizedCode = partCode.toUpperCase();

      // Check duplicate in file
      if (seenPartCodes.has(normalizedCode)) {
        errors.push({ field: 'part_code', message: 'bulkImport.errors.duplicateInFile' });
      } else {
        seenPartCodes.add(normalizedCode);

        // Check exists in DB
        const partId = await getPartIdByCode(partCode);
        if (!partId) {
          errors.push({ field: 'part_code', message: 'bulkImport.errors.partNotFound' });
        } else {
          row.part_id = partId;

          // Shown in the preview as "update" or "new"
          const existing = await getExistingInventory(partId, factoryId);
          row.isUpdate = !!existing;
          row.existing_inventory_id = existing?.inventory_id;
        }
      }
    }

    // Check quantity: a whole number from 0 to the INTEGER limit (the parser turns bad text into NaN)
    if (typeof row.quantity !== 'number' || !Number.isInteger(row.quantity) || row.quantity < 0 || row.quantity > INT4_MAX) {
      errors.push({ field: 'quantity', message: 'bulkImport.errors.invalidQuantity' });
    }

    // Check location
    if (location === '') {
      errors.push({ field: 'location', message: 'bulkImport.errors.locationRequired' });
    } else {
      const long = tooLong('location', location);
      if (long) errors.push(long);
    }

    results.push({
      rowIndex: i,
      valid: errors.length === 0,
      errors,
      data: row
    });
  }

  return results;
}

export async function validatePartPriceRows(
  rows: PartPriceImportRow[],
  factoryId: string
): Promise<ValidationResult[]> {
  const results: ValidationResult[] = [];
  const seenKeys = new Set<string>();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const errors: FieldError[] = [];
    const partCode = text(row.part_code);
    const currency = text(row.currency).toUpperCase();
    const effectiveFrom = text(row.effective_from);
    const supplierCode = text(row.supplier_code);

    // Check part_code
    if (partCode === '') {
      errors.push({ field: 'part_code', message: 'bulkImport.errors.partNotFound' });
    } else {
      const partId = await getPartIdByCode(partCode);
      if (!partId) {
        errors.push({ field: 'part_code', message: 'bulkImport.errors.partNotFound' });
      } else {
        row.part_id = partId;
      }
    }

    // Check unit_price
    if (!isValidPrice(row.unit_price)) {
      errors.push({ field: 'unit_price', message: 'bulkImport.errors.invalidPrice' });
    }

    // Check currency
    if (!VALID_CURRENCIES.includes(currency)) {
      errors.push({ field: 'currency', message: 'bulkImport.errors.invalidCurrency' });
    }

    // Check effective_from
    const dateOk = isValidDate(effectiveFrom);
    if (!dateOk) {
      errors.push({ field: 'effective_from', message: 'bulkImport.errors.invalidDate' });
    }

    // Check supplier_code (optional)
    let supplierOk = true;
    row.supplier_id = undefined;
    if (supplierCode !== '') {
      const supplierId = await getSupplierIdByCode(supplierCode, factoryId);
      if (!supplierId) {
        supplierOk = false;
        errors.push({ field: 'supplier_code', message: 'bulkImport.errors.supplierNotFound' });
      } else {
        row.supplier_id = supplierId;
      }
    }

    // One price per part, supplier (or none) and date — in the file and in the database
    if (row.part_id && dateOk && supplierOk) {
      const key = `${row.part_id}|${row.supplier_id ?? ''}|${effectiveFrom}`;
      if (seenKeys.has(key)) {
        errors.push({ field: 'effective_from', message: 'bulkImport.errors.duplicateInFile' });
      } else {
        seenKeys.add(key);
        if (await priceExists(row.part_id, factoryId, effectiveFrom, row.supplier_id ?? null)) {
          errors.push({ field: 'effective_from', message: 'bulkImport.errors.duplicatePrice' });
        }
      }
    }

    results.push({
      rowIndex: i,
      valid: errors.length === 0,
      errors,
      data: row
    });
  }

  return results;
}

export async function validateSupplierRows(
  rows: SupplierImportRow[],
  factoryId: string
): Promise<ValidationResult[]> {
  const results: ValidationResult[] = [];
  const seenCodes = new Set<string>();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const errors: FieldError[] = [];
    const code = text(row.supplier_code);
    const name = text(row.supplier_name);
    const contact = text(row.contact_person);
    const phone = text(row.phone);
    const email = text(row.email);
    const country = text(row.country);
    const status = text(row.status);

    // Check supplier_code
    if (code === '') {
      errors.push({ field: 'supplier_code', message: 'bulkImport.errors.duplicateSupplierCode' });
    } else {
      const normalizedCode = code.toUpperCase();
      const long = tooLong('supplier_code', code);
      if (long) errors.push(long);

      // Check duplicate in file
      if (seenCodes.has(normalizedCode)) {
        errors.push({ field: 'supplier_code', message: 'bulkImport.errors.duplicateInFile' });
      } else {
        seenCodes.add(normalizedCode);

        // Check unique in DB
        const isUnique = await isSupplierCodeUnique(code, factoryId);
        if (!isUnique) {
          errors.push({ field: 'supplier_code', message: 'bulkImport.errors.duplicateSupplierCode' });
        }
      }
    }

    // Check required fields
    if (name === '') {
      errors.push({ field: 'supplier_name', message: 'bulkImport.errors.nameRequired' });
    } else {
      const long = tooLong('supplier_name', name);
      if (long) errors.push(long);
    }

    if (contact === '') {
      errors.push({ field: 'contact_person', message: 'bulkImport.errors.contactRequired' });
    } else {
      const long = tooLong('contact_person', contact);
      if (long) errors.push(long);
    }

    if (phone === '') {
      errors.push({ field: 'phone', message: 'bulkImport.errors.phoneRequired' });
    } else {
      const long = tooLong('phone', phone);
      if (long) errors.push(long);
    }

    // Check optional fields
    if (email !== '') {
      if (!isValidEmail(email)) {
        errors.push({ field: 'email', message: 'bulkImport.errors.invalidEmail' });
      } else {
        const long = tooLong('email', email);
        if (long) errors.push(long);
      }
    }

    if (country.length > 50) {
      errors.push({ field: 'country', message: 'bulkImport.errors.countryTooLong' });
    }

    if (status !== '' && !VALID_SUPPLIER_STATUS.includes(status.toUpperCase())) {
      errors.push({ field: 'status', message: 'bulkImport.errors.invalidStatus' });
    }

    results.push({
      rowIndex: i,
      valid: errors.length === 0,
      errors,
      data: row
    });
  }

  return results;
}

// ============================================================================
// Bulk Import Functions
//
// Each import is ONE database statement (one INSERT, or one INSERT ... ON CONFLICT for inventory).
// PostgREST runs a request in a single transaction, so either every row is saved or none is: no partial
// import and nothing to roll back (rows used to be written one by one / in batches of 50, and a later
// failure left the earlier rows in place). factoryId is the factory the rows were validated for.
// ============================================================================

// A failure is certain only when the database answered with its own error (an SQLSTATE or PostgREST code
// in a normal error response): the statement was rolled back and nothing was saved, so the same preview may
// be imported again. Without such an answer — the connection dropped, a timeout or gateway error, the
// response lost — the rows may already be saved, and importing the same preview again could save them twice
// (audit MT-AUDIT3-02: a price without a supplier was stored twice). That case is reported as "uncertain".
function failure(error: { message?: string; code?: string } | null | undefined, status?: number): BulkImportResult {
  const answeredByDb = !!error?.code && !!status && status >= 400 && ![502, 503, 504].includes(status);
  return {
    success: false,
    insertedCount: 0,
    updatedCount: 0,
    errorKey: answeredByDb ? 'bulkImport.errors.importFailed' : 'bulkImport.errors.resultUncertain',
    errorDetail: error?.message
  };
}

// The statement succeeded but did not hand back one row per row sent: the data is saved (the request
// was atomic), only the counts cannot be confirmed.
function unknownResult(): BulkImportResult {
  return { success: false, insertedCount: 0, updatedCount: 0, errorKey: 'bulkImport.errors.resultUnknown' };
}

export async function bulkImportInventory(
  rows: InventoryImportRow[],
  userId: string,
  factoryId: string
): Promise<BulkImportResult> {
  if (rows.length === 0) return { success: true, insertedCount: 0, updatedCount: 0 };
  const today = new Date().toISOString().split('T')[0];
  const now = new Date().toISOString();

  // Rows are matched by (part_id, factory_id) — the table's unique key — never by an inventory id kept
  // from validation, so a row can only ever change this factory's stock.
  const payload = rows.map(row => ({
    part_id: row.part_id!,
    factory_id: factoryId,
    current_quantity: row.quantity,
    location: text(row.location),
    last_count_date: today,
    updated_at: now,
    updated_by: userId
  }));

  try {
    const { data, error, status } = await supabase
      .from('inventory')
      .upsert(payload, { onConflict: 'part_id,factory_id' })
      .select('inventory_id');

    if (error) return failure(error, status);
    if (!data || data.length !== payload.length) return unknownResult();

    const updatedCount = rows.filter(r => r.isUpdate).length;
    return { success: true, insertedCount: payload.length - updatedCount, updatedCount };
  } catch (error) {
    return failure(error as { message?: string }); // thrown before any answer: uncertain
  }
}

export async function bulkImportPartPrices(
  rows: PartPriceImportRow[],
  userId: string,
  factoryId: string
): Promise<BulkImportResult> {
  if (rows.length === 0) return { success: true, insertedCount: 0, updatedCount: 0 };
  const now = new Date().toISOString();
  const payload = rows.map(row => ({
    part_id: row.part_id!,
    factory_id: factoryId,
    unit_price: row.unit_price,
    currency: text(row.currency).toUpperCase(),
    supplier_id: row.supplier_id || null,
    effective_from: text(row.effective_from),
    is_current: true,
    created_at: now,
    created_by: userId
  }));

  try {
    const { data, error, status } = await supabase
      .from('part_prices')
      .insert(payload)
      .select('price_id');

    if (error) return failure(error, status);
    if (!data || data.length !== payload.length) return unknownResult();
    return { success: true, insertedCount: data.length, updatedCount: 0 };
  } catch (error) {
    return failure(error as { message?: string }); // thrown before any answer: uncertain
  }
}

export async function bulkImportSuppliers(
  rows: SupplierImportRow[],
  userId: string,
  factoryId: string
): Promise<BulkImportResult> {
  if (rows.length === 0) return { success: true, insertedCount: 0, updatedCount: 0 };
  const now = new Date().toISOString();
  const payload = rows.map(row => ({
    supplier_code: text(row.supplier_code).toUpperCase(),
    supplier_name: text(row.supplier_name),
    contact_person: text(row.contact_person),
    phone: text(row.phone),
    email: text(row.email),
    country: text(row.country),
    address: text(row.address),
    website: text(row.website),
    status: text(row.status).toUpperCase() || 'ACTIVE',
    factory_id: factoryId,
    created_at: now,
    created_by: userId
  }));

  try {
    const { data, error, status } = await supabase
      .from('suppliers')
      .insert(payload)
      .select('supplier_id');

    if (error) return failure(error, status);
    if (!data || data.length !== payload.length) return unknownResult();
    return { success: true, insertedCount: data.length, updatedCount: 0 };
  } catch (error) {
    return failure(error as { message?: string }); // thrown before any answer: uncertain
  }
}
