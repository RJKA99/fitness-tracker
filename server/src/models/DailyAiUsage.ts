import { Schema, model } from 'mongoose';

// One document per UTC day, _id = "YYYY-MM-DD". Tracks AI calls across all
// users combined, independent of each user's own aiCallsLimit - a backstop
// against many different legitimate users each staying under their own
// quota but still adding up to an unexpectedly large shared bill in a day.
const dailyAiUsageSchema = new Schema({
  _id: { type: String, required: true },
  count: { type: Number, default: 0 },
});

export const DailyAiUsageModel = model('DailyAiUsage', dailyAiUsageSchema);
