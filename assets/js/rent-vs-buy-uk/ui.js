import { calculateBuying, compareRentAndBuy } from "./model.js";

const gbp = n => `<span class="pounds">£${Math.round(n).toLocaleString("en-GB")}</span>`;
const num = id => parseFloat(document.getElementById(id).value) || 0;

const lisaWarnings = {
  "not-first-time-buyer": "A LISA can only be used for a first home, so its balance isn't counted toward the deposit here.",
  "over-price-cap": "The property is over the £450,000 LISA cap, so the LISA can't be used for this purchase without a 25% penalty. It's excluded from the deposit."
};

function readBuyingInputs() {
  return {
    price: num("price"),
    cashDeposit: num("deposit"),
    lisa: num("lisa"),
    firstTimeBuyer: document.getElementById("ftb").checked,
    rate: num("rate"),
    term: num("term")
  };
}

function renderMortgage({ price, loan, payment, lisaUsable }) {
  const el = document.getElementById("liveMortgage");
  if (loan <= 0) {
    el.innerHTML = `<span>No mortgage needed — your deposit covers the full price.</span>`;
    return;
  }
  const ltv = price > 0 ? (loan / price) * 100 : 0;
  el.innerHTML =
    `<div class="lm-main">Estimated monthly mortgage: <strong>${gbp(payment)}</strong></div>` +
    `<div class="lm-sub">Borrowing ${gbp(loan)} (${Math.round(ltv)}% LTV)` +
    `${lisaUsable > 0 ? ", deposit includes " + gbp(lisaUsable) + " LISA" : ""}. ` +
    `Repayment mortgage, capital &amp; interest.</div>`;
}

function updateMortgage() {
  renderMortgage(calculateBuying(readBuyingInputs()));
}

function calculate() {
  const horizon = num("horizon");
  const buyFees = num("buyFees");
  const {
    buying, tax, houseValue, balance, sellingCosts, equity,
    buyerPot, buyerNetWorth, renterNetWorth, gap, evenBand, verdict
  } = compareRentAndBuy(readBuyingInputs(), {
    nation: document.getElementById("nation").value,
    rent: num("rent"),
    horizon,
    invReturn: num("invReturn"),
    houseGrowth: num("houseGrowth"),
    rentGrowth: num("rentGrowth"),
    maintPct: num("maint"),
    insurance: num("insurance"),
    groundRent: num("groundRent"),
    serviceCharge: num("serviceCharge"),
    buyFees,
    agentPct: num("agentPct"),
    legalSell: num("legalSell")
  });
  const { lisaUsable, lisaExclusion, totalDeposit, loan, payment } = buying;
  renderMortgage(buying);

  let verdictText;
  if (verdict === "even") {
    verdictText = `Over ${horizon} years it's roughly a wash — within about ${gbp(evenBand)} either way. Non-financial factors probably matter more than the money here.`;
  } else if (verdict === "buy") {
    verdictText = `Over ${horizon} years, buying comes out ahead by about ${gbp(gap)}.`;
  } else {
    verdictText = `Over ${horizon} years, renting and investing the difference comes out ahead by about ${gbp(-gap)}.`;
  }

  let html = `<div class="verdict ${verdict}">${verdictText}</div>`;
  if (lisaExclusion) html += `<div class="warn">${lisaWarnings[lisaExclusion]}</div>`;

  html += `<table>
    <tr class="group-head"><td>Upfront (buying)</td><td></td></tr>
    <tr><td>Stamp duty</td><td>${gbp(tax)}</td></tr>
    <tr><td>Deposit${lisaUsable > 0 ? " (incl. LISA " + gbp(lisaUsable) + ")" : ""}</td><td>${gbp(totalDeposit)}</td></tr>
    <tr><td>Legal, survey &amp; mortgage fees</td><td>${gbp(buyFees)}</td></tr>
    <tr><td>Mortgage loan</td><td>${gbp(loan)}</td></tr>
    <tr><td>Monthly mortgage payment</td><td>${gbp(payment)}</td></tr>

    <tr class="group-head"><td>After ${horizon} years — if you bought</td><td></td></tr>
    <tr><td>Property value</td><td>${gbp(houseValue)}</td></tr>
    <tr><td>Mortgage remaining</td><td>${gbp(balance)}</td></tr>
    <tr><td>Selling costs</td><td>&minus;${gbp(sellingCosts)}</td></tr>
    <tr><td>Equity after selling</td><td>${gbp(equity)}</td></tr>
    <tr><td>Invested surplus</td><td>${gbp(buyerPot)}</td></tr>
    <tr><td><strong>Net worth (buyer)</strong></td><td><strong>${gbp(buyerNetWorth)}</strong></td></tr>

    <tr class="group-head"><td>After ${horizon} years — if you rented</td><td></td></tr>
    <tr><td>Invested pot (deposit + costs + monthly savings, grown)</td><td>${gbp(renterNetWorth)}</td></tr>
    <tr><td><strong>Net worth (renter)</strong></td><td><strong>${gbp(renterNetWorth)}</strong></td></tr>
  </table>`;

  document.getElementById("rvbResult").innerHTML = html;
}

document.getElementById("compareBtn").addEventListener("click", calculate);

// Update the live mortgage figure as the buying inputs change.
["price", "deposit", "lisa", "rate", "term", "nation", "ftb"].forEach(id => {
  const ev = (id === "nation" || id === "ftb") ? "change" : "input";
  document.getElementById(id).addEventListener(ev, updateMortgage);
});

calculate();
