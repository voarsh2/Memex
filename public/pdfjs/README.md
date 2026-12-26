# PDF viewer

pdf.js 2.4.457 (Apache-2.0, https://github.com/mozilla/pdf.js), in the fork and
build which Memex shipped up to 3.20.14. Copied from that release, with
`../build/pdf*.js`; the only change is dropping the browser-polyfill script tag.

It predates the fix for CVE-2024-4367, which needs `eval`: the extension's
content security policy does not allow it. Moving to a current pdf.js means
building its full viewer and checking that existing highlights still anchor.

TODO(release/pdfjs): replace these checked-in assets with one CSP-compatible
current pdf.js build, keeping `viewer.js`, `pdf.js`, and `pdf.worker.js` on the
same version. Remove the legacy `build/static-files.js` copy path once Vite is
the only supported packager.
