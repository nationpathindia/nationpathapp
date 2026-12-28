// Regression test for null/undefined/empty categories in NewsHomePage per-category useEffect.
// Simulates the guard logic at src/client/components/NewsHomePage.tsx:231-270.

let pass = 0, fail = 0;
const failedNames: string[] = [];
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) { pass++; console.log(`PASS ${name}`); }
  else { fail++; failedNames.push(name); console.log(`FAIL ${name}`, extra ?? ""); }
}

// Replicates the fixed useEffect body logic:
function getCategorySlugs(data: { categories?: { slug: string }[] | null } | null): string[] | null {
  if (!data?.categories) return null; // null/undefined data or categories -> bail out
  return data.categories.map((c) => c.slug).filter(Boolean);
}

// Test 1: null data -> should not crash, return null
try {
  const result = getCategorySlugs(null);
  check("null data returns null (no crash)", result === null, result);
} catch (e) { check("null data returns null (no crash)", false, e); }

// Test 2: undefined data -> should not crash, return null
try {
  const result = getCategorySlugs(undefined as any);
  check("undefined data returns null (no crash)", result === null, result);
} catch (e) { check("undefined data returns null (no crash)", false, e); }

// Test 3: data with null categories -> should not crash, return null
try {
  const result = getCategorySlugs({ categories: null });
  check("null categories returns null (no crash)", result === null, result);
} catch (e) { check("null categories returns null (no crash)", false, e); }

// Test 4: data with undefined categories -> should not crash, return null
try {
  const result = getCategorySlugs({ categories: undefined as any });
  check("undefined categories returns null (no crash)", result === null, result);
} catch (e) { check("undefined categories returns null (no crash)", false, e); }

// Test 5: data with empty categories array -> should not crash, return empty array
try {
  const result = getCategorySlugs({ categories: [] });
  check("empty categories returns empty array", Array.isArray(result) && result.length === 0, result);
} catch (e) { check("empty categories returns empty array", false, e); }

// Test 6: data with valid categories -> should return slugs
try {
  const result = getCategorySlugs({ categories: [{ slug: "india" }, { slug: "politics" }, { slug: "" }] });
  check("valid categories return filtered slugs", JSON.stringify(result) === JSON.stringify(["india", "politics"]), result);
} catch (e) { check("valid categories return filtered slugs", false, e); }

// Test 7: data with categories missing slug property -> filter removes it
try {
  const result = getCategorySlugs({ categories: [{ name: "No Slug" } as any] });
  check("category without slug is filtered out", JSON.stringify(result) === JSON.stringify([]), result);
} catch (e) { check("category without slug is filtered out", false, e); }

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
