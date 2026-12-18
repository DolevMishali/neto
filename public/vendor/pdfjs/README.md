# pdf.js 3.11.174

PDF reader used by the payslip check (`src/js/tools/payslip-pdf.js`), served from the app's own
files so that no outside server is asked for it. `pdf.min.js` and `pdf.worker.min.js` are copied
unchanged from the npm package `pdfjs-dist@3.11.174` (`build/`), by Mozilla, under the
Apache License 2.0 (`LICENSE` in this folder).

To update: `npm pack pdfjs-dist@<version>`, copy the two files from `package/build/` and the
`LICENSE`, and change the version here.
