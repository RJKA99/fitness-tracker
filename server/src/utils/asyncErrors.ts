import type { Application, NextFunction, Request, Response } from 'express';

type Handler = (req: Request, res: Response, next: NextFunction) => unknown;
interface Layer {
  handle: Handler & { stack?: Layer[] };
  route?: { stack: Layer[] };
}

// Express 4 ignores promises returned by handlers: a rejected one (a
// database error mid-request, a CastError from a malformed id) never
// reaches the error middleware, and the request hangs until Vercel kills
// the function minutes later. Wraps every registered handler — routes and
// middleware, recursing into routers — so a rejection is passed to next()
// and answered by the error handler right away. Call after all routes are
// registered and before the error handler is added.
export function forwardAsyncErrors(app: Application) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const root = (app as any)._router as { stack: Layer[] } | undefined;
  if (root) wrapStack(root.stack);
}

function wrapStack(stack: Layer[]) {
  for (const layer of stack) {
    if (layer.route) {
      wrapStack(layer.route.stack);
    } else if (layer.handle.stack) {
      wrapStack(layer.handle.stack);
    } else if (layer.handle.length <= 3) {
      // length > 3 marks an error handler; Express dispatches on arity, so
      // those are left untouched (and the wrapper keeps arity 3).
      const original = layer.handle;
      layer.handle = function (req: Request, res: Response, next: NextFunction) {
        try {
          const result = original.call(this, req, res, next);
          if (result && typeof (result as Promise<unknown>).catch === 'function') {
            (result as Promise<unknown>).catch(next);
          }
        } catch (err) {
          next(err);
        }
      };
    }
  }
}
