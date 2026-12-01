import assert from "node:assert/strict";
import test from "node:test";
import { calculateBuying, compareRentAndBuy } from "../../assets/js/rent-vs-buy-uk/model.js";

const buyingInputs = {
  price: 450_000,
  cashDeposit: 40_000,
  lisa: 10_000,
  firstTimeBuyer: true,
  rate: 0,
  term: 25
};

const assumptions = {
  nation: "england",
  rent: 0,
  horizon: 1,
  invReturn: 0,
  houseGrowth: 0,
  rentGrowth: 0,
  maintPct: 0,
  insurance: 0,
  groundRent: 0,
  serviceCharge: 0,
  buyFees: 0,
  agentPct: 0,
  legalSell: 0
};

function assertClose(actual, expected, label) {
  assert.ok(Math.abs(actual - expected) < 1e-6, `${label}: expected ${expected}, got ${actual}`);
}

test("includes LISA at the £450,000 cap and excludes it just above", () => {
  const atCap = calculateBuying(buyingInputs);
  assert.equal(atCap.lisaUsable, 10_000);
  assert.equal(atCap.lisaExclusion, null);
  assert.equal(atCap.totalDeposit, 50_000);
  assert.equal(atCap.loan, 400_000);

  const aboveCap = calculateBuying({ ...buyingInputs, price: 450_001 });
  assert.equal(aboveCap.lisaUsable, 0);
  assert.equal(aboveCap.lisaExclusion, "over-price-cap");
  assert.equal(aboveCap.totalDeposit, 40_000);
  assert.equal(aboveCap.loan, 410_001);
});

test("excludes an existing LISA balance when the buyer has owned before", () => {
  const inputs = { ...buyingInputs, firstTimeBuyer: false };
  const returningBuyer = calculateBuying(inputs);
  assert.equal(returningBuyer.lisaUsable, 0);
  assert.equal(returningBuyer.lisaExclusion, "not-first-time-buyer");
  assert.equal(returningBuyer.loan, 410_000);
  assert.equal(calculateBuying({ ...inputs, lisa: 0 }).lisaExclusion, null);
});

test("spreads a zero-interest loan evenly across the term", () => {
  const buying = calculateBuying({ ...buyingInputs, price: 350_000 });
  assert.equal(buying.payment, 1_000);
});

test("has no loan or repayments when the deposit covers the price", () => {
  const buying = calculateBuying({ ...buyingInputs, price: 49_000, rate: 4.5 });
  assert.equal(buying.loan, 0);
  assert.equal(buying.payment, 0);
});

test("simulates two months of growing costs and invests the cheaper path's savings", () => {
  const result = compareRentAndBuy({
    price: 180_000, cashDeposit: 160_000, lisa: 8_000,
    firstTimeBuyer: true, rate: 0, term: 1
  }, {
    nation: "scotland", rent: 1_230, horizon: 2 / 12,
    invReturn: 12, houseGrowth: 1.2, rentGrowth: 12, maintPct: 1.2,
    insurance: 120, groundRent: 240, serviceCharge: 360,
    buyFees: 900, agentPct: 1, legalSell: 1_000
  });

  // Upfront: £168,000 deposit + £100 LBTT + £900 fees.
  // Month 1: buying costs £1,000 + £180 + £10 + £20 + £30 = £1,240;
  // the renter invests £10 before the pot grows to £170,700.10.
  // Month 2: rent rises to £1,242.30 and maintenance to £180.18;
  // the buyer invests £2.12 and both pots grow by another 1%.
  assert.equal(result.buying.payment, 1_000);
  assert.equal(result.tax, 100);
  assert.equal(result.balance, 10_000);
  assertClose(result.houseValue, 180_360.18, "house value");
  assertClose(result.sellingCosts, 2_803.6018, "selling costs");
  assertClose(result.equity, 167_556.5782, "equity");
  assertClose(result.buyerPot, 2.1412, "buyer pot");
  assertClose(result.buyerNetWorth, 167_558.7194, "buyer net worth");
  assertClose(result.renterNetWorth, 172_407.101, "renter net worth");
  assertClose(result.gap, -4_848.3816, "net worth difference");
  assert.equal(result.verdict, "rent");
});

test("amortises an interest-bearing loan and stops charging after payoff", () => {
  // Two £10,201 payments at 1% monthly cover a £20,100 loan:
  // £20,301 minus £10,201 leaves £10,100; that grows to £10,201 and is paid off.
  const inputs = {
    ...buyingInputs, price: 20_100, cashDeposit: 0, lisa: 0, rate: 12, term: 2 / 12
  };
  assertClose(calculateBuying(inputs).payment, 10_201, "monthly payment");

  const firstMonth = compareRentAndBuy(inputs, { ...assumptions, horizon: 1 / 12 });
  assertClose(firstMonth.balance, 10_100, "balance after one payment");

  const result = compareRentAndBuy(inputs, { ...assumptions, rent: 500, horizon: 3 / 12 });
  assert.equal(result.balance, 0);
  assertClose(result.renterNetWorth, 19_402, "renter saves £9,701 each of the first two months");
  assert.equal(result.buyerNetWorth, 20_600, "buyer saves £500 in the third month");
  assert.equal(result.verdict, "buy");
});

test("treats a difference equal to 2% of the price as roughly even", () => {
  const result = compareRentAndBuy({
    ...buyingInputs, price: 10_000, cashDeposit: 10_000, lisa: 0
  }, { ...assumptions, rent: 200, horizon: 1 / 12 });
  assert.equal(result.gap, 200);
  assert.equal(result.evenBand, 200);
  assert.equal(result.verdict, "even");
});
