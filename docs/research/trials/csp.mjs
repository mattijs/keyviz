import assert from "node:assert/strict";
import { bundle, withBrowser } from "./common.mjs";

// A control for S03. This entry deliberately compiles in the browser.
const dynamic = await bundle(`
  import Ajv from "ajv";
  export default new Ajv().compile({ type: "number" })(1);
`);
await withBrowser(async page => {
  await page.setContent(`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src blob:">`);
  for (const [source, expected] of [["export default true", true], [dynamic.code, "EvalError"]]) {
    const actual = await page.evaluate(async code => {
      const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
      try { return (await import(url)).default; }
      catch (error) { return error.name; }
      finally { URL.revokeObjectURL(url); }
    }, source);
    assert.equal(actual, expected);
  }
  console.log("CSP allowed a static module and blocked browser-side Ajv compilation");
});
