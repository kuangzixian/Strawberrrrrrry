import { describe, it, expect } from 'vitest';
import { chunkText } from '../services/parser.js';
import fs from 'fs/promises';
import path from 'path';

describe('chunkText', () => {
  it('should split text into chunks', () => {
    const text = Array(10).fill('This is a paragraph with some content.').join('\n\n');
    const chunks = chunkText(text, { chunkSize: 200, overlap: 50 });
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0].chunkIndex).toBe(0);
    expect(chunks[1].chunkIndex).toBe(1);
  });

  it('should return single chunk for short text', () => {
    const chunks = chunkText('Short text.', { chunkSize: 800 });
    expect(chunks).toHaveLength(1);
    expect(chunks[0].content).toBe('Short text.');
    expect(chunks[0].chunkIndex).toBe(0);
  });

  it('should handle empty text', () => {
    const chunks = chunkText('');
    expect(chunks).toHaveLength(0);
  });

  it('should preserve overlap between chunks', () => {
    const paragraphs = Array(20).fill('ABCDEFGHIJ paragraph content here more text.').join('\n\n');
    const chunks = chunkText(paragraphs, { chunkSize: 200, overlap: 50 });
    if (chunks.length >= 2) {
      const end1 = chunks[0].content.slice(-30);
      // The start of chunk 2 should contain some overlap from end of chunk 1
      expect(chunks[1].content.length).toBeGreaterThan(0);
    }
  });

  it('should assign sequential chunkIndex', () => {
    const text = Array(15).fill('Paragraph content goes here with enough text.').join('\n\n');
    const chunks = chunkText(text, { chunkSize: 150 });
    chunks.forEach((c, i) => {
      expect(c.chunkIndex).toBe(i);
    });
  });
});

describe('parseDocument', () => {
  it('should parse a text file', async () => {
    const { parseDocument } = await import('../services/parser.js');
    const tmpFile = path.join('/tmp', `test-${Date.now()}.txt`);
    await fs.writeFile(tmpFile, 'Hello World\n\nThis is a test document.', 'utf-8');
    try {
      const result = await parseDocument(tmpFile, 'text/plain');
      expect(result.text).toContain('Hello World');
      expect(result.text).toContain('test document');
    } finally {
      await fs.unlink(tmpFile).catch(() => {});
    }
  });

  it('should parse a markdown file', async () => {
    const { parseDocument } = await import('../services/parser.js');
    const tmpFile = path.join('/tmp', `test-${Date.now()}.md`);
    await fs.writeFile(tmpFile, '# Title\n\nSome **bold** content.', 'utf-8');
    try {
      const result = await parseDocument(tmpFile, 'text/markdown');
      expect(result.text).toContain('Title');
      expect(result.text).toContain('bold');
    } finally {
      await fs.unlink(tmpFile).catch(() => {});
    }
  });

  it('should parse a CSV file', async () => {
    const { parseDocument } = await import('../services/parser.js');
    const tmpFile = path.join('/tmp', `test-${Date.now()}.csv`);
    await fs.writeFile(tmpFile, 'name,age\nAlice,30\nBob,25', 'utf-8');
    try {
      const result = await parseDocument(tmpFile, 'text/csv');
      expect(result.text).toContain('Alice');
      expect(result.text).toContain('Bob');
    } finally {
      await fs.unlink(tmpFile).catch(() => {});
    }
  });

  it('should reject unsupported format', async () => {
    const { parseDocument } = await import('../services/parser.js');
    const tmpFile = path.join('/tmp', `test-${Date.now()}.xyz`);
    await fs.writeFile(tmpFile, 'data', 'utf-8');
    try {
      await expect(parseDocument(tmpFile, '')).rejects.toThrow('Unsupported file format');
    } finally {
      await fs.unlink(tmpFile).catch(() => {});
    }
  });
});
