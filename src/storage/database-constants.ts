/**
 * Stable IndexedDB names used by the supported MV3 local composition.
 *
 * Keep this module dependency-free. Startup and persistence probes need to
 * agree on the database identity without importing the full application
 * storage graph.
 */
export const PERSISTENT_STORAGE_DB_NAME = 'memexPersistent'
