// Lets tests and scripts import the app's TypeScript modules, which use
// extensionless relative imports (Vite resolves them in the app).
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      const relative = specifier.startsWith('.') || specifier.startsWith('/');
      if (!relative || /\.[cm]?[jt]sx?$/.test(specifier)) throw error;
      for (const suffix of ['.ts', '/index.ts']) {
        try {
          return nextResolve(`${specifier}${suffix}`, context);
        } catch {
          // Try the next candidate.
        }
      }
      throw error;
    }
  },
});
