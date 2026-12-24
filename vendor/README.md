# Recovered WorldBrain packages

These directories are source recoveries used by the extension build because the
original Git submodules are no longer available. They are intentionally kept
outside `node_modules`; dependency installation must not overwrite them.

## Canonical packages

The canonical directories are:

- `worldbrain-memex-common`
- `worldbrain-memex-stemmer`
- `worldbrain-storex`
- `worldbrain-storex-backend-dexie`
- `worldbrain-storex-backend-firestore`
- `worldbrain-storex-backend-typeorm`
- `worldbrain-storex-hub`
- `worldbrain-storex-hub-interfaces`
- `worldbrain-storex-middleware-change-watcher`
- `worldbrain-storex-pattern-modules`
- `worldbrain-storex-sync`

Version-suffixed and generic duplicate directories are recovery artifacts and
must not be added to new imports. They can be removed once the recovery is
committed and verified from a clean checkout.

The Vite aliases are the build boundary. Any compatibility code required by
the extension must be either:

1. an explicit first-party module under `src/`, or
2. a documented, reviewable change in one of these canonical vendor packages.

Never edit `node_modules` to make the build pass.
