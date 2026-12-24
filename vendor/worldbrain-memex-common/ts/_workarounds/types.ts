/**
 * There is a bug in the Memex-Social build throwing whenever TS tuples are used:
 *  `Parsing error: Cannot read properties of undefined (reading 'map')`
 * This type is to be temporarily used in place of TS tuples to avoid that error until we have more time to fix it.
 *
 * At TS 4.0 a property related to tuple types in the TS AST was renamed causing some third party tools that interact
 * with the TS AST to no longer work until they update their reference to that property. Likely one of our build deps
 * is interacting with the TS AST.
 */
export type _Tuple<A, B> = any
