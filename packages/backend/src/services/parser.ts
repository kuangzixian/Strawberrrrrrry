import fs from 'fs/promises';
import path from 'path';

export interface ParseResult {
  text: string;
  metadata?: { pages?: number };
}

export async function parseDocument(filePath: string, mimeType: string): Promise<ParseResult> {
  const ext = path.extname(filePath).toLowerCase();

  switch (ext) {
    case '.pdf':
      return parsePDF(filePath);
    case '.docx':
      return parseDocx(filePath);
    case '.md':
    case '.txt':
      return parseText(filePath);
    case '.csv':
      return parseCSV(filePath);
    case '.xlsx':
    case '.xls':
      return parseExcel(filePath);
    default:
      throw new Error(`Unsupported file format: ${ext}`);
  }
}

async function parsePDF(filePath: string): Promise<ParseResult> {
  const { PDFParse } = await import('pdf-parse');
  const buffer = await fs.readFile(filePath);
  const parser = new PDFParse({ data: buffer });
  const result = await parser.getText();
  return { text: result.text, metadata: { pages: result.total } };
}

async function parseDocx(filePath: string): Promise<ParseResult> {
  const mammoth = await import('mammoth');
  const buffer = await fs.readFile(filePath);
  const result = await mammoth.extractRawText({ buffer });
  return { text: result.value };
}

async function parseText(filePath: string): Promise<ParseResult> {
  const text = await fs.readFile(filePath, 'utf-8');
  return { text };
}

async function parseCSV(filePath: string): Promise<ParseResult> {
  const { parse } = await import('csv-parse/sync');
  const content = await fs.readFile(filePath, 'utf-8');
  const records: string[][] = parse(content);
  const text = records.map((row) => row.join(' | ')).join('\n');
  return { text };
}

async function parseExcel(filePath: string): Promise<ParseResult> {
  const ExcelJS = await import('exceljs');
  const workbook = new ExcelJS.default.Workbook();
  await workbook.xlsx.readFile(filePath);
  const lines: string[] = [];
  workbook.eachSheet((sheet) => {
    const rows: string[] = [];
    sheet.eachRow((row) => {
      const values = (row.values as any[]).slice(1); // row.values is 1-indexed
      rows.push(values.map((v) => (v != null ? String(v) : '')).join(' | '));
    });
    lines.push(`--- ${sheet.name} ---\n${rows.join('\n')}`);
  });
  return { text: lines.join('\n\n') };
}

export interface Chunk {
  content: string;
  chunkIndex: number;
  metadata: { page?: number; section?: string };
}

export function chunkText(text: string, options?: { chunkSize?: number; overlap?: number }): Chunk[] {
  const chunkSize = options?.chunkSize || 800;
  const overlap = options?.overlap || 100;
  const chunks: Chunk[] = [];

  // Split by double newlines (paragraphs) first
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim());

  let buffer = '';
  let chunkIndex = 0;

  for (const para of paragraphs) {
    if (buffer.length + para.length > chunkSize && buffer.length > 0) {
      chunks.push({ content: buffer.trim(), chunkIndex, metadata: {} });
      chunkIndex++;
      // Keep overlap from end of buffer
      buffer = buffer.slice(-overlap) + '\n\n' + para;
    } else {
      buffer = buffer ? buffer + '\n\n' + para : para;
    }
  }

  if (buffer.trim()) {
    chunks.push({ content: buffer.trim(), chunkIndex, metadata: {} });
  }

  return chunks;
}

export const SUPPORTED_MIMETYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/markdown',
  'text/plain',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
]);

export const EXT_TO_MIMETYPE: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.md': 'text/markdown',
  '.txt': 'text/plain',
  '.csv': 'text/csv',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xls': 'application/vnd.ms-excel',
};
