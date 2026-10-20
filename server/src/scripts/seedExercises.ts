import 'dotenv/config';
import mongoose from 'mongoose';
import { getDb } from '../db.js';
import { ExerciseModel } from '../models/Exercise.js';

const BASE_EXERCISES: { name: string; category: string }[] = [
  { name: 'Penkkipunnerrus', category: 'push' },
  { name: 'Kapea penkkipunnerrus', category: 'push' },
  { name: 'Pystypunnerrus', category: 'push' },
  { name: 'Dippi', category: 'push' },
  { name: 'Kyykky', category: 'legs' },
  { name: 'Etukyykky', category: 'legs' },
  { name: 'Maastaveto', category: 'legs' },
  { name: 'Niskan takaa punnerrus', category: 'push' },
  { name: 'Leuanveto', category: 'pull' },
  { name: 'Ylätalja', category: 'pull' },
  { name: 'Kulmasoutu', category: 'pull' },
  { name: 'Taliveto', category: 'pull' },
  { name: 'Hauiskääntö', category: 'pull' },
  { name: 'Ojentajapunnerrus', category: 'push' },
  { name: 'Askelkyykky', category: 'legs' },
  { name: 'Jalkaprässi', category: 'legs' },
  { name: 'Vatsarutistus', category: 'core' },
  { name: 'Planka', category: 'core' },
];

async function run() {
  await getDb();

  for (const exercise of BASE_EXERCISES) {
    await ExerciseModel.findOneAndUpdate(
      { name: exercise.name },
      { name: exercise.name, category: exercise.category, isCustom: false },
      { upsert: true }
    );
  }

  console.log(`Seeded ${BASE_EXERCISES.length} base exercises.`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
