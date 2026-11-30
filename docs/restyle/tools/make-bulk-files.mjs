// Test files for probe-bulk.mjs, laid out like the app's own templates (src/utils/excelTemplates.ts).
// usage (from the repository root, so "xlsx" resolves): node docs/restyle/tools/make-bulk-files.mjs <outDir>
import * as XLSX from 'xlsx';
import fs from 'node:fs';
const d = process.argv[2];
fs.mkdirSync(d, { recursive: true });
const mk = (name, sheet, rows) => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), sheet);
  fs.writeFileSync(`${d}/${name}`, XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
};
const today = new Date().toISOString().slice(0, 10);
mk('inv-ko.xlsx', '데이터입력', [['부품코드', '수량', '위치'], ['MT001', 77, 'T-01'], ['MT002', 0, 'T-02']]);
mk('sup-vi.xlsx', 'Nhập dữ liệu', [['Mã NCC', 'Tên', 'Người liên hệ', 'SĐT', 'Email', 'Quốc gia', 'Trạng thái'], ['ALT-S99', 'Công ty Thử nghiệm Nhập Excel', 'Thử Nghiệm', '0900000099', 'test99@example.com', 'Vietnam', 'ACTIVE']]);
mk('price-ko.xlsx', '데이터입력', [['부품코드', '단가', '통화', '적용일', '공급업체코드'], ['MT003', 123456, 'VND', today, 'ALT-S01']]);
mk('empty.xlsx', '데이터입력', [['부품코드', '수량', '위치']]);
fs.writeFileSync(`${d}/big.xlsx`, Buffer.alloc(6 * 1024 * 1024, 1));
fs.writeFileSync(`${d}/wrong.txt`, 'not a sheet');
console.log(fs.readdirSync(d).join(' '));
