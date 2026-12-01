// Each band is [upper threshold, rate on the slice within it].
function bandedTax(price, bands) {
  let tax = 0;
  let lower = 0;
  for (const [upper, rate] of bands) {
    if (price <= lower) break;
    tax += (Math.min(price, upper) - lower) * rate;
    lower = upper;
  }
  return tax;
}

export function stampDuty(price, nation, firstTimeBuyer) {
  if (nation === "scotland") {
    // LBTT raises the nil-rate threshold for first-time buyers.
    const start = firstTimeBuyer ? 175000 : 145000;
    return bandedTax(price, [
      [start, 0], [250000, 0.02], [325000, 0.05], [750000, 0.10], [Infinity, 0.12]
    ]);
  }
  if (nation === "wales") {
    // LTT main residential rates have no first-time buyer relief.
    return bandedTax(price, [
      [225000, 0], [400000, 0.06], [750000, 0.075], [1500000, 0.10], [Infinity, 0.12]
    ]);
  }
  // England and Northern Ireland (SDLT).
  if (firstTimeBuyer && price <= 500000) {
    return bandedTax(price, [[300000, 0], [500000, 0.05]]);
  }
  return bandedTax(price, [
    [125000, 0], [250000, 0.02], [925000, 0.05], [1500000, 0.10], [Infinity, 0.12]
  ]);
}
