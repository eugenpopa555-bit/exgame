import { createMiddleware } from '@tanstack/react-start';
import { trackServerCall } from './perf';

/** Times every server call in the browser and records server-side failures for the owner's Performance view. */
export const perfMiddleware = createMiddleware({ type: 'function' })
  .client(async ({ next, serverFnMeta }) => {
    const started = performance.now();
    try {
      const result = await next();
      const name = (result.context as { perfName?: unknown } | undefined)?.perfName;
      trackServerCall(serverFnMeta.id, typeof name === 'string' ? name : undefined, performance.now() - started, true);
      return result;
    } catch (error) {
      trackServerCall(serverFnMeta.id, undefined, performance.now() - started, false);
      throw error;
    }
  })
  .server(async ({ next, serverFnMeta }) => {
    try {
      return await next({ sendContext: { perfName: serverFnMeta.name } });
    } catch (error) {
      if (error instanceof Error) {
        const { recordServerError } = await import('./perf.server');
        await recordServerError(serverFnMeta.name, error);
      }
      throw error;
    }
  });
