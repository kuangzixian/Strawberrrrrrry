import { Document, DocumentChunk } from '../models/Document.js';
import { getAIClient } from './ai.js';
import { parseDocument, chunkText } from './parser.js';
import { generateEmbeddings } from './embedding.js';

export async function processDocument(documentId: string): Promise<void> {
  const doc = await Document.findById(documentId);
  if (!doc) throw new Error('Document not found');

  try {
    // 1. Parse document
    const { text } = await parseDocument(doc.filePath, doc.mimeType);

    if (!text.trim()) {
      throw new Error('Document is empty or could not be parsed');
    }

    // 2. AI classification
    const { client, model } = await getAIClient();

    const classifyResponse = await client.chat.completions.create({
      model,
      messages: [
        {
          role: 'system',
          content: '你是一个文档分类器。判断文档是"知识参考资料"(knowledge)还是"行为规则/指令"(skill)。只回答 knowledge 或 skill，然后换行说明理由。',
        },
        {
          role: 'user',
          content: `文件名: ${doc.originalName}\n\n文档内容（前2000字）:\n${text.slice(0, 2000)}`,
        },
      ],
    });

    const classifyText = classifyResponse.choices[0]?.message?.content || '';
    const docType = classifyText.toLowerCase().includes('skill') ? 'skill' : 'knowledge';
    doc.docType = docType;

    // 3. Extract skill rules if applicable
    if (docType === 'skill') {
      const rulesResponse = await client.chat.completions.create({
        model,
        messages: [
          {
            role: 'system',
            content: '从以下文档中提取所有行为规则和指令。每条规则单独一行，用简洁的中文表述。只输出规则列表，不要其他内容。',
          },
          {
            role: 'user',
            content: text.slice(0, 4000),
          },
        ],
      });

      const rulesText = rulesResponse.choices[0]?.message?.content || '';
      doc.skillRules = rulesText
        .split('\n')
        .map((r) => r.replace(/^\d+[\.\)]\s*/, '').trim())
        .filter((r) => r.length > 0);
    }

    // 4. Generate summary
    const summaryResponse = await client.chat.completions.create({
      model,
      messages: [
        {
          role: 'system',
          content: '用中文简洁地总结以下文档的核心内容，不超过 200 字。',
        },
        {
          role: 'user',
          content: text.slice(0, 4000),
        },
      ],
    });

    doc.summary = summaryResponse.choices[0]?.message?.content || '';

    // 5. Chunk text
    const chunks = chunkText(text);

    // 6. Generate embeddings
    const embeddings = await generateEmbeddings(chunks.map((c) => c.content));

    // 7. Clear old chunks and save new ones
    await DocumentChunk.deleteMany({ documentId: doc._id });

    const chunkDocs = chunks.map((c, i) => ({
      documentId: doc._id,
      content: c.content,
      chunkIndex: c.chunkIndex,
      embedding: embeddings[i],
      metadata: c.metadata,
    }));

    await DocumentChunk.insertMany(chunkDocs);

    // 8. Update document status
    doc.chunkCount = chunks.length;
    doc.status = 'ready';
    doc.errorMessage = null;
    await doc.save();
  } catch (err) {
    doc.status = 'error';
    doc.errorMessage = (err as Error).message;
    await doc.save();
    // Clean up any partial chunks
    await DocumentChunk.deleteMany({ documentId: doc._id });
  }
}
