import { Schema, model, type InferSchemaType } from 'mongoose';

export const SEXES = ['male', 'female'] as const;
export type Sex = (typeof SEXES)[number];

export const ACTIVITY_LEVELS = ['sedentary', 'light', 'moderate', 'active', 'very_active'] as const;
export type ActivityLevel = (typeof ACTIVITY_LEVELS)[number];

const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    // Not required at schema level: registration validates these for new
    // accounts, but older accounts created before this field existed won't
    // have them until filled in via the profile page.
    heightCm: { type: Number },
    birthDate: { type: Date },
    sex: { type: String, enum: SEXES },
    activityLevel: { type: String, enum: ACTIVITY_LEVELS },
    aiCallsUsed: { type: Number, default: 0 },
    aiCallsLimit: { type: Number, default: 10 },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    // Free-text "Oma tilanne" (split, goals, injuries, schedule) that the
    // training AI features include in their prompts — see routes/ai.ts.
    aiContext: { type: String, trim: true, maxlength: 2000, default: '' },
    aiContextUpdatedAt: { type: Date },
  },
  { timestamps: true }
);

export type User = InferSchemaType<typeof userSchema> & { _id: Schema.Types.ObjectId };

export const UserModel = model('User', userSchema);
