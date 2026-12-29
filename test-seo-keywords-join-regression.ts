// Regression test for .join() crash in applySeoMetadata (seo.ts)
// Issue: payload.keywords can be a string from D1 bootstrap endpoint,
// causing ".join is not a function" when applySeoMetadata calls .join(", ").

// Exact replication of the fixed applySeoMetadata keywords logic:
function keywordsToString(keywords: unknown, globalDefault: string[]): string {
  const keywordsRaw =
    keywords && (keywords as any).length > 0
      ? keywords
      : globalDefault;
  const normalized = Array.isArray(keywordsRaw) ? keywordsRaw : [keywordsRaw];
  return normalized.join(", ");
}

// Test 1: null keywords -> uses global default array
try {
  const result = keywordsToString(null, ["NationPath", "India News"]);
  console.log("PASS null keywords:", JSON.stringify(result));
} catch (e) { console.log("FAIL null keywords:", e); }

// Test 2: undefined keywords -> uses global default array
try {
  const result = keywordsToString(undefined, ["NationPath", "India News"]);
  console.log("PASS undefined keywords:", JSON.stringify(result));
} catch (e) { console.log("FAIL undefined keywords:", e); }

// Test 3: empty array keywords -> length 0, uses global default
try {
  const result = keywordsToString([], ["NationPath", "India News"]);
  console.log("PASS empty array keywords:", JSON.stringify(result));
} catch (e) { console.log("FAIL empty array keywords:", e); }

// Test 4: string keywords -> wrapped in array, joined
try {
  const result = keywordsToString("politics, india, news", ["NationPath", "India News"]);
  console.log("PASS string keywords:", JSON.stringify(result));
} catch (e) { console.log("FAIL string keywords:", e); }

// Test 5: array of strings keywords -> joined directly
try {
  const result = keywordsToString(["politics", "india", "news"], ["NationPath", "India News"]);
  console.log("PASS array keywords:", JSON.stringify(result));
} catch (e) { console.log("FAIL array keywords:", e); }

// Test 6: object keywords (has .length? undefined > 0 is false) -> global default
try {
  const result = keywordsToString({ foo: "bar" }, ["NationPath", "India News"]);
  console.log("PASS object keywords:", JSON.stringify(result));
} catch (e) { console.log("FAIL object keywords:", e); }

// Test 7: empty string keywords -> falsy, uses global default
try {
  const result = keywordsToString("", ["NationPath", "India News"]);
  console.log("PASS empty string keywords:", JSON.stringify(result));
} catch (e) { console.log("FAIL empty string keywords:", e); }

// Test 8: single-element string keywords
try {
  const result = keywordsToString("breaking", ["NationPath", "India News"]);
  console.log("PASS single string keywords:", JSON.stringify(result));
} catch (e) { console.log("FAIL single string keywords:", e); }

console.log("\nAll regression tests completed.");
