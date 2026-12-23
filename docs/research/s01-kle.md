# S01 — KLE parser comparison

M0c · P0.3 · R06 · [Replay](trials/README.md) · [Decision](../adr/0024-kle-parser.md)

The [fixture commit](https://github.com/mattijs/keyviz/commit/c841ac78d2d64b16915670d1d1edf19df02300c56abe1209b9c2448f943c490c)
precedes both runs. The [Node trial](trials/s01.mjs) decodes independent
copies of the same inputs and checks the caller's data after each call.
The [browser trial](trials/browser.mjs) imports each bundled ES module in
Chromium, compares the six F01 origins and labels, then typechecks both imports.
The measurement covers a deserialize wrapper and subtracts a 51-byte
gzipped identity function. It excludes Keyviz integration. No production parser was selected.

| Observation | [@ijprest/kle-serial 0.15.1](https://www.npmjs.com/package/@ijprest/kle-serial/v/0.15.1) | [@adamws/kle-serial 0.19.0](https://github.com/adamws/kle-serial2/tree/e70fbaa1c633a7091d41269396db189daef38bd3) |
| --- | --- | --- |
| Distribution | npm archive with CommonJS and declarations, MIT, JSON5 2.2.3 resolved | MIT source archive, no runtime dependency, compiled to CommonJS and declarations with TS 5.9.3 |
| Browser entry raw / gzip / gzip delta | 35,942 / 11,414 / +11,363 bytes | 8,156 / 3,221 / +3,170 bytes |
| Strict NodeNext types and browser F01 | Pass | Pass |
| F03 secondary shape, F04 flags and stepped face | Pass | Pass |
| F06 board origins | 0 of 4 correct | 4 of 4 correct |
| F12 metadata, legacy inheritance and 12 aligned legends | Pass | Pass |
| F14 numeric row item | Silently skipped | Threw TypeError |
| F14 overflow width | Accepted | Accepted |
| Reserved property fixture | No caller mutation observed | No caller mutation observed |
| Packed VIA, raw positions only | Pass | Pass |

## What changes the decision

For F06 the original produced (−0.5, 0.25), (0.75, 0.75), (−1.5, 1.5)
and (−0.25, 2). The expected first origin is (−2.5, −0.75), obtained by
adding the fractional offset to the new pivot (−2, −1). The original
records the rotation origin without moving the placement cursor there.
The [fork resets the cursor](https://github.com/adamws/kle-serial2/blob/e70fbaa1c633a7091d41269396db189daef38bd3/index.ts#L191-L202)
and agrees with both clusters. Recovering the missing offsets after parsing
would require tracking row state in parallel.

Both returned the 12 expected labels and effective font sizes for alignment
zero. After switching to centered alignment, they returned effective sizes
1 and 8 respectively. Revisit that difference against the editor
only if standalone import is requested at M8+. Do not select a golden by majority vote.

Malformed JSON fails in the strict decoder before deserialization. As a
separate check, the original's optional JSON5 parser rejected the incomplete
text and the fork had no text parser. All 20 caller comparisons passed.
Validate structure, reserved names, resource limits and finite coordinates
before deserializing. Report Keyviz diagnostics independently of exceptions.
Check output bounds again after conversion. Packed option coverage remains
an adapter responsibility at M5.

## Reproduction limits

An npm registry query for the fork returned 404. A scratch Git install at
the commit above with npm 11.21.3 and `--ignore-scripts` fetched source
without the declared `dist/index.js`. This is a result for that install mode.
The trial uses a digest-checked archive and an explicit compiler instead.
The [preparation script](trials/prepare.sh) pins all three upstream archives.
The npm trial audit reported zero advisories after updating the isolated
geometry trial's Lodash to 4.18.1. It does not audit uninstalled upstream
development tools. No third-party source is included in Keyviz.
