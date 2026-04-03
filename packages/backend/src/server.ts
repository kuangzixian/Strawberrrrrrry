import 'dotenv/config';
import mongoose from 'mongoose';
import app from './app.js';
import { StageTemplate } from './models/StageTemplate.js';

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

  console.log('Seeded default stage templates');
}

mongoose
  .connect(MONGODB_URI)
  .then(async () => {
    console.log('Connected to MongoDB');
    await seedDefaultTemplates();
    app.listen(PORT, () => {
      console.log(`Server listening on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to connect to MongoDB:', err);
    process.exit(1);
  });
