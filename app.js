"use strict";

const byId = id => document.getElementById(id);
const round12 = x => Number(x.toFixed(12));
const sum = values => values.reduce((a, b) => a + b, 0);
const leadingIndex = values => values.indexOf(Math.max(...values));

function readVotes(raw, n, family) {
  if (!raw.trim()) throw new Error("Enter vote shares for " + family + ".");
  const parts = raw.trim().split(/[,;\s]+/);
  const values = parts.map(x => x === "" ? NaN : Number(x));
  if (values.length !== n || !values.every(Number.isFinite)) throw new Error("Enter " + n + " percentages for " + family + ".");
  if (values.some(x => x < 0 || x > 100)) throw new Error("Each " + family + " percentage must be between 0 and 100.");
  const total = sum(values);
  if (Math.abs(total - 100) > 0.1) throw new Error(family + " percentages must sum to 100 (within 0.1 for rounding).");
  return values.map(x => x / total);
}

function estimate(shares, domain, model, domains) {
  const n = shares[0].length;
  const avg = shares[0].map((_, i) => round12(sum(shares.map(row => row[i])) / shares.length));
  const leader = leadingIndex(avg);
  const top = shares.map(row => leadingIndex(row.map(round12)));
  let agreeing = 0;
  let pairs = 0;
  for (let i = 0; i < top.length; i++) {
    for (let j = i + 1; j < top.length; j++) {
      pairs++;
      if (top[i] === top[j]) agreeing++;
    }
  }
  const ranked = [...avg].sort((a, b) => b - a);
  const features = {
    share: avg[leader], margin: ranked[0] - ranked[1], agreement: agreeing / pairs,
    endorsing: shares.filter(row => round12(row[leader]) >= 0.75).length / shares.length,
    log2_options: Math.log2(n)
  };
  for (const value of domains) features[value] = Number(value === domain);
  const score = stage => {
    const logit = Object.entries(stage.coefficients).reduce((z, [key, beta]) => z + beta * features[key], stage.intercept);
    return 1 / (1 + Math.exp(-logit));
  };
  const match = score(model.match);
  return { leader, tie: avg.filter(x => x === avg[leader]).length > 1, match, consensus: match * score(model.consensus) };
}

function update(spec) {
  const primary = byId("config").value === "primary";
  byId("gemini-row").hidden = !primary;
  byId("output").hidden = true;
  byId("status").hidden = false;
  try {
    const domain = byId("domain").value;
    if (!domain) throw new Error("Choose a clinical domain to begin.");
    const n = Number(byId("k").value);
    const families = primary ? [["chat","ChatGPT"],["claude","Claude"],["gemini","Gemini"]] : [["chat","ChatGPT"],["claude","Claude"]];
    const votes = families.map(([id, name]) => readVotes(byId(id).value, n, name));
    const raw = byId("names").value.trim();
    const labels = raw ? raw.split(/\r?\n/).map(x => x.trim()) : Array.from({length:n}, (_,i) => "Option " + String.fromCharCode(65+i));
    if (labels.length !== n || labels.some(x => !x) || new Set(labels).size !== n) throw new Error("Enter one distinct name per option, or leave the names blank.");
    const result = estimate(votes, domain, spec.models[byId("config").value], spec.domains);
    byId("option").textContent = labels[result.leader];
    byId("tie").hidden = !result.tie;
    byId("match").textContent = Math.round(100 * result.match) + "%";
    byId("consensus").textContent = Math.round(100 * result.consensus) + "%";
    byId("status").hidden = true;
    byId("output").hidden = false;
  } catch (error) {
    byId("status").textContent = error.message;
  }
}

async function init() {
  try {
    const response = await fetch("models.json");
    if (!response.ok) throw new Error();
    const spec = await response.json();
    for (const domain of spec.domains) byId("domain").add(new Option(domain, domain));
    document.addEventListener("input", () => update(spec));
    document.addEventListener("change", () => update(spec));
    update(spec);
  } catch {
    byId("status").textContent = "The calculator could not load the model. Reload the page or open the R Shiny version below.";
  }
}
if (typeof document !== "undefined") init();
if (typeof module !== "undefined") module.exports = { estimate, readVotes };
