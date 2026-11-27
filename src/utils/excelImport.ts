import * as XLSX from 'xlsx';
import type {
  ImportType,
  ParsedRow,
  ParseExcelResult,
  TemplateLanguage
} from '@/types/bulkImport.types';

// Header mappings: localized header -> internal field name
const HEADER_MAP: Record<ImportType, Record<TemplateLanguage, Record<string, string>>> = {
  inventory: {
    ko: {
      '부품코드': 'part_code',
      '수량': 'quantity',
      '위치': 'location'
    },
    vi: {
      'Mã phụ tùng': 'part_code',
      'Số lượng': 'quantity',
      'Vị trí': 'location'
    }
  },
  partPrices: {
    ko: {
      '부품코드': 'part_code',
      '단가': 'unit_price',
      '통화': 'currency',
      '적용일': 'effective_from',
      '공급업체코드': 'supplier_code'
    },
    vi: {
      'Mã phụ tùng': 'part_code',
      'Đơn giá': 'unit_price',
      'Loại tiền': 'currency',
      'Ngày áp dụng': 'effective_from',
      'Mã NCC': 'supplier_code'
    }
  },
  suppliers: {
    ko: {
      '공급업체코드': 'supplier_code',
      '이름': 'supplier_name',
      '담당자': 'contact_person',
      '전화번호': 'phone',
      '이메일': 'email',
      '국가': 'country',
      '상태': 'status'
    },
    vi: {
      'Mã NCC': 'supplier_code',
      'Tên': 'supplier_name',
      'Người liên hệ': 'contact_person',
      'SĐT': 'phone',
      'Email': 'email',
      'Quốc gia': 'country',
      'Trạng thái': 'status'
    }
  }
};

/**
 * Detect template language from headers
 */
function detectTemplateLanguage(headers: string[], importType: ImportType): TemplateLanguage {
  const koHeaders = Object.keys(HEADER_MAP[importType].ko);
  const viHeaders = Object.keys(HEADER_MAP[importType].vi);

  let koMatches = 0;
  let viMatches = 0;

  headers.forEach(header => {
    const trimmedHeader = cellText(header);
    if (koHeaders.includes(trimmedHeader)) koMatches++;
    if (viHeaders.includes(trimmedHeader)) viMatches++;
  });

  // Default to Korean if equal or ambiguous
  return viMatches > koMatches ? 'vi' : 'ko';
}

/** Any header or text cell as trimmed text (Excel may hand over numbers, e.g. a phone number typed as 901234567). */
function cellText(value: unknown): string {
  if (value === undefined || value === null) return '';
  return String(value).trim();
}

/**
 * A number cell as a number, strictly. Text must be plain digits — for a whole-number field nothing else,
 * for a price at most two decimals after a point ("25", "99.5") — with no thousands separators, units or
 * letters. Anything else becomes NaN so validation rejects the row instead of saving a different number
 * ("1,000" used to become 1, "abc" 0, "12xyz" 12; and "1.000", one thousand written the Vietnamese way,
 * must not become 1). Real number cells are kept as they are and range-checked by validation.
 */
function cellNumber(value: unknown, decimals: 0 | 2): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value === 'string') {
    const text = value.trim();
    const pattern = decimals === 0 ? /^\+?\d+$/ : /^\+?\d+(\.\d{1,2})?$/;
    return pattern.test(text) ? Number(text) : NaN;
  }
  return NaN;
}

/**
 * A date cell as YYYY-MM-DD. A real Excel date cell is a serial number with a date format; it is turned
 * into its calendar date without going through the local time zone. Text stays as typed (validated later);
 * a plain number that is not date-formatted is kept as text and fails the date check.
 * date1904: the workbook counts days from 1904 (the old Mac Excel setting), so the same serial is a date
 * 1,462 days later (audit MT-AUDIT3-01: without it a 1904 file's 2003-12-03 was read as 1999-12-02).
 */
function cellDate(value: unknown, cell: XLSX.CellObject | undefined, date1904: boolean): string {
  if (typeof value === 'number' && cell && cell.t === 'n' && typeof cell.z === 'string' && XLSX.SSF.is_date(cell.z)) {
    const parts = XLSX.SSF.parse_date_code(value, { date1904 });
    if (parts) {
      const pad = (n: number, w = 2) => String(n).padStart(w, '0');
      return `${pad(parts.y, 4)}-${pad(parts.m)}-${pad(parts.d)}`;
    }
  }
  return cellText(value);
}

const NUMBER_FIELDS: Record<string, 0 | 2> = { quantity: 0, unit_price: 2 };
const DATE_FIELDS = new Set(['effective_from']);

/**
 * Parse Excel file and return typed rows
 */
export async function parseExcelFile(
  file: File,
  importType: ImportType
): Promise<ParseExcelResult> {
  const arrayBuffer = await file.arrayBuffer();
  // cellNF keeps each cell's number format, so a date cell can be told apart from a plain number
  const workbook = XLSX.read(arrayBuffer, { type: 'array', cellNF: true });

  // Get first sheet (data entry sheet)
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  if (!sheet || !sheet['!ref']) {
    return { rows: [], detectedLanguage: 'ko' };
  }
  const range = XLSX.utils.decode_range(sheet['!ref']);
  const date1904 = !!workbook.Workbook?.WBProps?.date1904;

  // Parse to array of arrays (raw values; blank rows kept so row i is sheet row range.s.r + i)
  const rawData = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, blankrows: true });

  if (rawData.length === 0) {
    return { rows: [], detectedLanguage: 'ko' };
  }

  const headers = (rawData[0] ?? []).map(cellText);
  const detectedLanguage = detectTemplateLanguage(headers, importType);
  const headerMap = HEADER_MAP[importType][detectedLanguage];

  // Map rows to typed objects
  const rows: ParsedRow[] = [];

  for (let i = 1; i < rawData.length; i++) {
    const rowData = rawData[i];
    if (!rowData || rowData.every(cell => cell === undefined || cell === null || cell === '')) {
      continue; // Skip empty rows
    }

    const mapped: Record<string, unknown> = {};

    headers.forEach((header, idx) => {
      const fieldName = headerMap[header];
      if (!fieldName) return;
      const value = rowData[idx];
      if (value === undefined || value === null) return;

      if (fieldName in NUMBER_FIELDS) {
        mapped[fieldName] = cellNumber(value, NUMBER_FIELDS[fieldName]);
      } else if (DATE_FIELDS.has(fieldName)) {
        const cell = sheet[XLSX.utils.encode_cell({ r: range.s.r + i, c: range.s.c + idx })] as XLSX.CellObject | undefined;
        mapped[fieldName] = cellDate(value, cell, date1904);
      } else {
        mapped[fieldName] = cellText(value);
      }
    });

    // Only add rows that have at least one required field
    if (Object.keys(mapped).length > 0) {
      rows.push(mapped as ParsedRow);
    }
  }

  return { rows, detectedLanguage };
}

/**
 * Validate file size (max 5MB)
 */
export function validateFileSize(file: File): boolean {
  const MAX_SIZE = 5 * 1024 * 1024; // 5MB
  return file.size <= MAX_SIZE;
}

/**
 * Validate file type
 */
export function validateFileType(file: File): boolean {
  const validTypes = [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
    'application/vnd.ms-excel' // .xls
  ];
  const validExtensions = ['.xlsx', '.xls'];

  const hasValidType = validTypes.includes(file.type);
  const hasValidExtension = validExtensions.some(ext =>
    file.name.toLowerCase().endsWith(ext)
  );

  return hasValidType || hasValidExtension;
}
