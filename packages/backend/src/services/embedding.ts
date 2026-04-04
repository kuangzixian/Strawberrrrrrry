import mongoose from 'mongoose';
import { AIConfig } from '../models/AIConfig.js';
import { DocumentChunk } from '../models/Document.js';
import OpenAI from 'openai';

async function getEmbeddingClient(): Promise<{ client: OpenAI; model: string; dimensions: number }> {
  const config = await AIConfig.findOne({ isActive: true });
  if (!config) throw new Error('AI not configured');

  const client = new OpenAI({
    baseURL: config.baseURL,
    apiKey: config.apiKey,
  });

  return {
    client,
    model: (config as any).embeddingModel || 'text-embedding-3-small',
    dimensions: (config as any).embeddingDimensions || 1536,
  };
}

export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  const { client, model, dimensions } = await getEmbeddingClient();

  // Batch in groups of 20
  const results: number[][] = [];
  for (let i = 0; i < texts.length; i += 20) {
    const batch = texts.slice(i, i + 20);
    const response = await client.embeddings.create({
      model,
      input: batch,
      dimensions,
    });
    for (const item of response.data) {
      results.push(item.embedding);
    }
  }

  return results;
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const [embedding] = await generateEmbeddings([text]);
  return embedding;
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export interface SearchResult {
  chunkId: string;
  documentId: string;
  content: string;
  score: number;
  metadata: { page?: number; section?: string };
}

export async function searchSimilarChunks(
  queryEmbedding: number[],
  options?: { projectId?: string; limit?: number; minScore?: number },
): Promise<SearchResult[]> {
  const limit = options?.limit || 5;
  const minScore = options?.minScore || 0.3;

  // Try MongoDB $vectorSearch first
  try {
    const pipeline: any[] = [
      {
        $vectorSearch: {
          index: 'chunk_embedding_index',
          path: 'embedding',
          queryVector: queryEmbedding,
          numCandidates: limit * 10,
          limit: limit,
        },
      },
      { $addFields: { score: { $meta: 'vectorSearchScore' } } },
    ];

    if (options?.projectId) {
      pipeline.push(
        { $lookup: { from: 'documents', localField: 'documentId', foreignField: '_id', as: 'doc' } },
        { $unwind: '$doc' },
        { $match: { 'doc.projectId': new mongoose.Types.ObjectId(options.projectId), 'doc.status': 'ready' } },
      );
    } else {
      pipeline.push(
        { $lookup: { from: 'documents', localField: 'documentId', foreignField: '_id', as: 'doc' } },
        { $unwind: '$doc' },
        { $match: { 'doc.status': 'ready' } },
      );
    }

    pipeline.push({ $match: { score: { $gte: minScore } } });

    const results = await DocumentChunk.aggregate(pipeline);
    return results.map((r: any) => ({
      chunkId: String(r._id),
      documentId: String(r.documentId),
      content: r.content,
      score: r.score,
      metadata: r.metadata || {},
    }));
  } catch {
    // Fallback: application-level cosine similarity
    return fallbackSearch(queryEmbedding, options);
  }
}

async function fallbackSearch(
  queryEmbedding: number[],
  options?: { projectId?: string; limit?: number; minScore?: number },
): Promise<SearchResult[]> {
  const limit = options?.limit || 5;
  const minScore = options?.minScore || 0.3;

  const { Document } = await import('../models/Document.js');

  const docFilter: Record<string, any> = { status: 'ready' };
  if (options?.projectId) docFilter.projectId = options.projectId;

  const readyDocs = await Document.find(docFilter).select('_id').lean();
  const docIds = readyDocs.map((d) => d._id);

  if (docIds.length === 0) return [];

  const chunks = await DocumentChunk.find({ documentId: { $in: docIds } })
    .select('content embedding metadata documentId')
    .lean();

  const scored = chunks
    .map((c: any) => ({
      chunkId: String(c._id),
      documentId: String(c.documentId),
      content: c.content,
      score: cosineSimilarity(queryEmbedding, c.embedding),
      metadata: c.metadata || {},
    }))
    .filter((r) => r.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return scored;
}
