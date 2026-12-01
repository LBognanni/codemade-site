import assert from "node:assert/strict";
import test from "node:test";
import { stampDuty } from "../../assets/js/rent-vs-buy-uk/tax.js";

test("matches published residential property tax examples", () => {
  // https://www.gov.uk/stamp-duty-land-tax/residential-property-rates
  assert.equal(stampDuty(295_000, "england", false), 4_750);
  assert.equal(stampDuty(500_000, "england", true), 10_000);

  // https://revenue.scot/taxes/land-buildings-transaction-tax/residential-property
  assert.equal(stampDuty(875_000, "scotland", false), 63_350);

  // https://www.gov.wales/land-transaction-tax-rates-and-bands
  assert.equal(stampDuty(280_000, "wales", false), 3_300);
});

test("taxes only the slice above each residential band boundary at the next rate", () => {
  const cases = [
    ["england", 125_000, 0, 2],
    ["england", 250_000, 2_500, 2_505],
    ["england", 925_000, 36_250, 36_260],
    ["england", 1_500_000, 93_750, 93_762],
    ["scotland", 145_000, 0, 2],
    ["scotland", 250_000, 2_100, 2_105],
    ["scotland", 325_000, 5_850, 5_860],
    ["scotland", 750_000, 48_350, 48_362],
    ["wales", 225_000, 0, 6],
    ["wales", 400_000, 10_500, 10_507.50],
    ["wales", 750_000, 36_750, 36_760],
    ["wales", 1_500_000, 111_750, 111_762]
  ];
  for (const [nation, boundary, taxAtBoundary, taxAboveBoundary] of cases) {
    assert.equal(stampDuty(boundary, nation, false), taxAtBoundary, `${nation}: at £${boundary}`);
    assert.equal(stampDuty(boundary + 100, nation, false), taxAboveBoundary, `${nation}: £100 above £${boundary}`);
  }
});

test("England and Northern Ireland withdraw first-time buyer relief above £500,000", () => {
  assert.equal(stampDuty(300_000, "england", true), 0);
  assert.equal(stampDuty(300_001, "england", true), 0.05);
  assert.equal(stampDuty(499_999, "england", true), 9_999.95);
  const aboveCutoff = stampDuty(500_001, "england", true);
  assert.ok(Math.abs(aboveCutoff - 15_000.05) < 1e-6, `Expected £15,000.05, got £${aboveCutoff}`);
});

test("Scotland raises its nil-rate threshold for first-time buyers without a price cap", () => {
  assert.equal(stampDuty(175_000, "scotland", true), 0);
  assert.equal(stampDuty(175_001, "scotland", true), 0.02);
  assert.equal(stampDuty(875_000, "scotland", true), 62_750);
});

test("Wales has no first-time buyer relief", () => {
  assert.equal(stampDuty(280_000, "wales", true), 3_300);
});
