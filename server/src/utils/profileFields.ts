import { SEXES, ACTIVITY_LEVELS, type Sex, type ActivityLevel } from '../models/User.js';

export interface ProfileFields {
  heightCm: number;
  birthDate: Date;
  sex: Sex;
  activityLevel: ActivityLevel;
}

type ParseResult = { ok: true; value: ProfileFields } | { ok: false; error: string };

export function parseProfileFields(body: unknown): ParseResult {
  const { heightCm, birthDate, sex, activityLevel } = (body ?? {}) as Record<string, unknown>;

  if (typeof heightCm !== 'number' || heightCm < 100 || heightCm > 250) {
    return { ok: false, error: 'heightCm must be a number between 100 and 250' };
  }
  if (typeof birthDate !== 'string' || Number.isNaN(Date.parse(birthDate))) {
    return { ok: false, error: 'birthDate must be a valid date' };
  }
  const parsedBirthDate = new Date(birthDate);
  const ageYears = (Date.now() - parsedBirthDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
  if (ageYears < 10 || ageYears > 120) {
    return { ok: false, error: 'birthDate results in an implausible age' };
  }
  if (typeof sex !== 'string' || !SEXES.includes(sex as Sex)) {
    return { ok: false, error: `sex must be one of ${SEXES.join(', ')}` };
  }
  if (typeof activityLevel !== 'string' || !ACTIVITY_LEVELS.includes(activityLevel as ActivityLevel)) {
    return { ok: false, error: `activityLevel must be one of ${ACTIVITY_LEVELS.join(', ')}` };
  }

  return { ok: true, value: { heightCm, birthDate: parsedBirthDate, sex: sex as Sex, activityLevel: activityLevel as ActivityLevel } };
}
