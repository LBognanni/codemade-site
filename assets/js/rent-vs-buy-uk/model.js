import { stampDuty } from "./tax.js";

export function calculateBuying({ price, cashDeposit, lisa, firstTimeBuyer, rate, term }) {
  let lisaExclusion = null;
  if (lisa > 0) {
    if (!firstTimeBuyer) lisaExclusion = "not-first-time-buyer";
    else if (price > 450000) lisaExclusion = "over-price-cap";
  }

  const lisaUsable = lisaExclusion ? 0 : lisa;
  const totalDeposit = cashDeposit + lisaUsable;
  const loan = Math.max(0, price - totalDeposit);
  const monthlyRate = rate / 100 / 12;
  const termMonths = term * 12;
  let payment = 0;
  if (loan > 0 && termMonths > 0) {
    const growth = Math.pow(1 + monthlyRate, termMonths);
    payment = monthlyRate > 0
      ? loan * monthlyRate * growth / (growth - 1)
      : loan / termMonths;
  }

  return { price, lisaUsable, lisaExclusion, totalDeposit, loan, monthlyRate, payment };
}

export function compareRentAndBuy(buyingInputs, {
  nation, rent, horizon, invReturn, houseGrowth, rentGrowth, maintPct,
  insurance, groundRent, serviceCharge, buyFees, agentPct, legalSell
}) {
  const buying = calculateBuying(buyingInputs);
  const { price, totalDeposit, loan, monthlyRate, payment } = buying;
  const tax = stampDuty(price, nation, buyingInputs.firstTimeBuyer);

  // The renter invests the deposit and upfront costs avoided by renting.
  let renterPot = totalDeposit + buyFees + tax;
  let buyerPot = 0;
  let balance = loan;
  let houseValue = price;
  let rentMonthly = rent;
  const investmentGrowthMonthly = invReturn / 100 / 12;
  const houseGrowthMonthly = houseGrowth / 100 / 12;
  const rentGrowthMonthly = rentGrowth / 100 / 12;
  const insuranceMonthly = insurance / 12;
  const leaseholdMonthly = (groundRent + serviceCharge) / 12;

  const months = Math.round(horizon * 12);
  for (let month = 0; month < months; month++) {
    const maintenanceMonthly = (houseValue * maintPct / 100) / 12;
    const buyerCost = (balance > 0 ? payment : 0) + maintenanceMonthly + insuranceMonthly + leaseholdMonthly;
    const difference = buyerCost - rentMonthly;
    if (difference > 0) renterPot += difference;
    else buyerPot += -difference;

    renterPot *= 1 + investmentGrowthMonthly;
    buyerPot *= 1 + investmentGrowthMonthly;

    if (balance > 0) {
      const interest = balance * monthlyRate;
      const principal = Math.min(balance, payment - interest);
      balance -= principal;
      if (balance < 0.01) balance = 0;
    }

    houseValue *= 1 + houseGrowthMonthly;
    rentMonthly *= 1 + rentGrowthMonthly;
  }

  const sellingCosts = houseValue * agentPct / 100 + legalSell;
  const equity = houseValue - balance - sellingCosts;
  const buyerNetWorth = equity + buyerPot;
  const renterNetWorth = renterPot;
  const gap = buyerNetWorth - renterNetWorth;

  // Treat a difference within 2% of the original property price as roughly even.
  const evenBand = price * 0.02;
  let verdict;
  if (Math.abs(gap) <= evenBand) verdict = "even";
  else verdict = gap > 0 ? "buy" : "rent";

  return {
    buying, tax, balance, houseValue, sellingCosts, equity,
    buyerPot, buyerNetWorth, renterNetWorth, gap, evenBand, verdict
  };
}
