// Small helpers shared by the pages: fetch JSON, format money and counts, draw a number tile.
async function getJSON(url) {
  const res = await fetch(url);
  return res.json();
}

// Brazilian reais, e.g. R$ 1,234.56
function money(n) {
  return n == null ? '–' : 'R$ ' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Short money for chart labels, e.g. R$ 1.3M or R$ 845K
function shortMoney(n) {
  if (n >= 1e6) return 'R$ ' + (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return 'R$ ' + Math.round(n / 1e3) + 'K';
  return 'R$ ' + Math.round(n);
}

function count(n) {
  return n == null ? '–' : Number(n).toLocaleString('en-US');
}

function tile(label, value) {
  return `<div class="tile"><div class="tile-label">${label}</div><div class="tile-value">${value}</div></div>`;
}
