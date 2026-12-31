# DataMosaic369

Original local-first bounded CSV inspection workbench. Unlike a spreadsheet editor, this tool gives an explicit import-quality profile before downstream analysis. Not a database, scientific inference tool, or causal analysis. No formulas execute; no network or storage. Use only files you choose and are authorized to inspect. The built-in sample is synthetic.

Open index.html in a current browser. Apply CSV or choose a local CSV file. Strict UTF-8, no BOM; comma separator; quotes and doubled quotes; LF/CRLF records; multiline quoted cells; bare CR outside quotes rejected. Header names are distinct case-insensitively, nonempty, trimmed, no tabs/newlines. Unequal row widths are refused, never padded. Maximum 24 columns, 500 records, 1,000 characters/cell and 200,000 input UTF-16 units. Blank means exact empty string; NULL and spaces are text. Bounded numeric subset is exact base-10 signed integer or up to three decimal places, max magnitude 999999.999; noncanonical examples are text. Numeric mean is exact fraction of milliunits; no hidden rounding. Top eight exact nonblank values ordered by count then code-unit order. Distinct count includes all nonblank values. No prediction or causal claim.

CSV exports neutralize formula-like values with a leading apostrophe and quote all fields. Spreadsheet interpretation varies; the output is intentionally not a lossless backup. JSON backups preserve values and verify canonical bytes and SHA-256 integrity (not authenticity). File import rejects invalid UTF-8, BOM, tampering, and stale changes. Draft edits and selected file/type changes revoke prepared backup preview and download; exact revision and bytes required at download. Local session only.

Run `node --test test.cjs`. MIT code.
