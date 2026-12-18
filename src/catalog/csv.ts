// A small CSV reader (no dependencies).
//
// Handles what spreadsheet apps actually export: quoted fields, commas and
// line breaks inside quotes, doubled quotes ("") meaning one quote, Windows
// line endings, and the invisible byte-order mark Excel puts at the start.

export interface CsvRecord {
  /** Spreadsheet row number where this record starts (the header is row 1). */
  row: number;
  fields: string[];
}

export function parseCsv(text: string): CsvRecord[] {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const records: CsvRecord[] = [];
  let fields: string[] = [];
  let field = '';
  let inQuotes = false;
  let line = 1;
  let recordStart = 1;

  const endRecord = () => {
    fields.push(field);
    // Skip lines that are completely empty (often a trailing newline).
    if (!(fields.length === 1 && fields[0] === '')) {
      records.push({ row: recordStart, fields });
    }
    fields = [];
    field = '';
  };

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        if (ch === '\n') line++;
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      endRecord();
      line++;
      recordStart = line;
    } else {
      field += ch;
    }
  }
  if (inQuotes) {
    throw new Error(`Row ${recordStart}: a quoted field is never closed (missing ")`);
  }
  if (field !== '' || fields.length > 0) endRecord();
  return records;
}
