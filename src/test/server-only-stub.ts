/**
 * Stub for the `server-only` package under Vitest.
 *
 * That package throws on import outside a React Server Component graph, which
 * is exactly the guard we want in the app and exactly what stops a plain Node
 * test runner from importing a server module. Aliased in vitest.config.mts.
 */
export {};
