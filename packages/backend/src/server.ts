import 'dotenv/config';
import mongoose from 'mongoose';
import app from './app.js';
import { StageTemplate } from './models/StageTemplate.js';
import { Document, DocumentChunk } from './models/Document.js';
import fs from 'fs';
import path from 'path';
import logger from './logger.js';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/strawberry';
const PORT = process.env.PORT || 4000;

async function seedDefaultTemplates() {
  const existingDefaults = await StageTemplate.findOne({ isDefault: true });
  if (existingDefaults) return;

  await StageTemplate.insertMany([
    {
      name: 'Software Development',
      stages: [
        { name: 'Requirements', order: 0 },
        { name: 'Design', order: 1 },
        { name: 'Development', order: 2 },
        { name: 'Testing', order: 3 },
        { name: 'Release', order: 4 },
      ],
      isDefault: true,
    },
    {
      name: 'General',
      stages: [
        { name: 'Planning', order: 0 },
        { name: 'In Progress', order: 1 },
        { name: 'Review', order: 2 },
        { name: 'Complete', order: 3 },
      ],
      isDefault: true,
    },
  ]);

  logger.info('Seeded default stage templates');
}

mongoose
  .connect(MONGODB_URI)
  .then(async () => {
    logger.info('Connected to MongoDB');
    await seedDefaultTemplates();

    // Ensure uploads directory exists
    const uploadsDir = path.resolve(new URL('.', import.meta.url).pathname, '../../uploads');
    if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

    // Recover interrupted document processing
    const interrupted = await Document.updateMany(
      { status: 'processing' },
      { $set: { status: 'error', errorMessage: 'Processing interrupted, please reprocess.' } },
    );
    if (interrupted.modifiedCount > 0) {
      logger.info(`Recovered ${interrupted.modifiedCount} interrupted document(s)`);
    }

    app.listen(PORT, () => {
      logger.info(`Server listening on port ${PORT}`);
    });
  })
  .catch((err) => {
    logger.error({ err }, 'Failed to connect to MongoDB');
    process.exit(1);
  });
