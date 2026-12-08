import Papa from 'papaparse';

/** UTF-8, or Windows-1252 when that gives replacement characters (old Excel exports); a BOM is dropped. */
export function decodeCsv(buffer: ArrayBuffer): string {
  const utf8 = new TextDecoder('utf-8').decode(buffer);
  return utf8.includes('�') ? new TextDecoder('windows-1252').decode(buffer) : utf8;
}

/** Rows of cells; the delimiter is `;`, `,` or tab, whichever the text uses, and empty lines are dropped. */
export function parseCsvText(text: string): string[][] {
  return Papa.parse<string[]>(text, {
    delimitersToGuess: [';', ',', '\t'],
    skipEmptyLines: 'greedy',
  }).data;
}

export const readCsvFile = async (file: File) => parseCsvText(decodeCsv(await file.arrayBuffer()));
