export function startOfDay(dateInput: string | Date): Date {
  const d = new Date(dateInput);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

// Mongoose throws a CastError for an unparseable date passed into a query,
// and an uncaught rejection inside an async Express route hangs the whole
// serverless function until Vercel's task timeout (minutes), instead of
// failing fast with a 400. Validate before ever constructing a Date from
// user input.
export function isValidDateString(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}
