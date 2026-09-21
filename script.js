/* =========================================================
   CASH-FLOW — vanilla JavaScript
   Pattern to remember:  state  ->  save()  ->  render()
   Every action only changes `state`, then calls render().
   ========================================================= */

const STORAGE_KEY = "cashflow.state.v1";

// ---------- 1. STATE ----------
let state = {
  salary: 0,
  expenses: [],      // [{ id, name, amount }]
  currency: "INR"
};

// Exchange rates. INR is the base (everything is stored in INR).
let rates = { INR: 1, USD: 0.012, EUR: 0.011 };
const symbols = { INR: "₹", USD: "$", EUR: "€" };

// ---------- 2. DOM REFERENCES ----------
const el = {
  salaryForm:   document.getElementById("salaryForm"),
  salaryInput:  document.getElementById("salaryInput"),
  salaryError:  document.getElementById("salaryError"),
  expenseForm:  document.getElementById("expenseForm"),
  expName:      document.getElementById("expName"),
  expAmount:    document.getElementById("expAmount"),
  expenseError: document.getElementById("expenseError"),
  list:         document.getElementById("expenseList"),
  emptyNote:    document.getElementById("emptyNote"),
  balance:      document.getElementById("balanceFigure"),
  salaryOut:    document.getElementById("salaryOut"),
  expensesOut:  document.getElementById("expensesOut"),
  meterFill:    document.getElementById("meterFill"),
  alertBanner:  document.getElementById("alertBanner"),
  currency:     document.getElementById("currency"),
  downloadBtn:  document.getElementById("downloadBtn"),
  resetBtn:     document.getElementById("resetBtn"),
  chartNote:    document.getElementById("chartNote")
};

// ---------- 3. PERSISTENCE (Phase 2) ----------
function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.warn("Could not save to localStorage:", e);
  }
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    state.salary = Number(saved.salary) || 0;
    state.expenses = Array.isArray(saved.expenses) ? saved.expenses : [];
    state.currency = saved.currency || "INR";
  } catch (e) {
    console.warn("Saved data was unreadable, starting fresh:", e);
  }
}

// ---------- 4. HELPERS ----------
function totalExpenses() {
  return state.expenses.reduce((sum, item) => sum + item.amount, 0);
}

function remaining() {
  return state.salary - totalExpenses();
}

// Takes an amount in INR and formats it in the selected currency.
function money(amountInInr) {
  const cur = state.currency;
  const converted = amountInInr * (rates[cur] || 1);
  return symbols[cur] + converted.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

// ---------- 5. VALIDATION + EVENTS (Phase 1) ----------
el.salaryForm.addEventListener("submit", function (event) {
  event.preventDefault();                       // stop the page from reloading
  const value = el.salaryInput.value.trim();

  if (value === "") {
    el.salaryError.textContent = "Enter your salary first.";
    return;
  }
  const salary = Number(value);
  if (isNaN(salary) || salary < 0) {
    el.salaryError.textContent = "Salary cannot be negative.";
    return;
  }

  el.salaryError.textContent = "";
  state.salary = salary;
  el.salaryInput.value = "";
  save();
  render();
});

el.expenseForm.addEventListener("submit", function (event) {
  event.preventDefault();
  const name = el.expName.value.trim();
  const amountRaw = el.expAmount.value.trim();

  if (name === "" || amountRaw === "") {
    el.expenseError.textContent = "Both the name and the amount are required.";
    return;
  }
  const amount = Number(amountRaw);
  if (isNaN(amount) || amount <= 0) {
    el.expenseError.textContent = "Amount must be a number greater than zero.";
    return;
  }

  el.expenseError.textContent = "";
  state.expenses.push({ id: Date.now(), name: name, amount: amount });
  el.expName.value = "";
  el.expAmount.value = "";
  save();
  render();
  el.expName.focus();
});

// Delete an expense (Phase 2)
function deleteExpense(id) {
  state.expenses = state.expenses.filter(item => item.id !== id);
  save();
  render();
}

el.resetBtn.addEventListener("click", function () {
  if (!confirm("Clear the salary and every expense?")) return;
  state.salary = 0;
  state.expenses = [];
  save();
  render();
});

// ---------- 6. RENDER: state -> screen ----------
function render() {
  const spent = totalExpenses();
  const left = remaining();

  el.salaryOut.textContent = money(state.salary);
  el.expensesOut.textContent = money(spent);
  el.balance.textContent = money(left);

  // Threshold alert (Phase 3): below 10% of salary
  const isLow = state.salary > 0 && left < state.salary * 0.10;
  el.balance.classList.toggle("low", isLow);
  el.meterFill.classList.toggle("low", isLow);
  el.alertBanner.classList.toggle("show", isLow);

  // Meter shows how much of the salary is still unspent
  const percentLeft = state.salary > 0
    ? Math.max(0, Math.min(100, (left / state.salary) * 100))
    : 0;
  el.meterFill.style.width = percentLeft + "%";

  // Rebuild the expense list in the DOM
  el.list.innerHTML = "";
  state.expenses.forEach(function (item) {
    const li = document.createElement("li");

    const name = document.createElement("span");
    name.className = "exp-name";
    name.textContent = item.name;

    const amt = document.createElement("span");
    amt.className = "exp-amt";
    amt.textContent = money(item.amount);

    const btn = document.createElement("button");
    btn.className = "trash";
    btn.type = "button";
    btn.setAttribute("aria-label", "Delete " + item.name);
    btn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>';
    btn.addEventListener("click", function () { deleteExpense(item.id); });

    li.append(name, amt, btn);
    el.list.appendChild(li);
  });

  el.emptyNote.style.display = state.expenses.length ? "none" : "block";
  el.currency.value = state.currency;
  drawChart(spent, left);
}

// ---------- 7. CHART (Phase 2) ----------
let chart = null;

function drawChart(spent, left) {
  const canvas = document.getElementById("pieChart");
  if (typeof Chart === "undefined") return;

  if (state.salary <= 0 && spent <= 0) {
    el.chartNote.style.display = "block";
    if (chart) { chart.destroy(); chart = null; }
    return;
  }
  el.chartNote.style.display = "none";

  const styles = getComputedStyle(document.documentElement);
  const data = [Math.max(0, left), spent];
  const colors = [
    styles.getPropertyValue("--accent").trim() || "#0d6b5f",
    styles.getPropertyValue("--danger").trim() || "#a8271b"
  ];

  if (chart) {
    chart.data.datasets[0].data = data;
    chart.update();
    return;
  }

  chart = new Chart(canvas, {
    type: "pie",
    data: {
      labels: ["Remaining balance", "Total expenses"],
      datasets: [{ data: data, backgroundColor: colors, borderWidth: 0 }]
    },
    options: {
      plugins: {
        legend: {
          position: "bottom",
          labels: { color: styles.getPropertyValue("--ink").trim(), boxWidth: 12, padding: 14 }
        },
        tooltip: {
          callbacks: {
            label: ctx => ctx.label + ": " + money(ctx.raw)
          }
        }
      }
    }
  });
}

// ---------- 8. CURRENCY API (Phase 3) ----------
el.currency.addEventListener("change", function () {
  state.currency = el.currency.value;
  save();
  render();
});

async function fetchRates() {
  try {
    const res = await fetch("https://api.frankfurter.app/latest?from=INR&to=USD,EUR");
    if (!res.ok) throw new Error("Request failed");
    const data = await res.json();
    rates = { INR: 1, USD: data.rates.USD, EUR: data.rates.EUR };
    render();
  } catch (e) {
    // No internet, or the request was blocked — keep the built-in rates.
    console.warn("Live rates unavailable, using fallback rates.", e);
  }
}

// ---------- 9. PDF REPORT (Phase 3) ----------
el.downloadBtn.addEventListener("click", function () {
  if (!window.jspdf) {
    alert("The PDF library did not load. Check your internet connection and reload.");
    return;
  }
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  let y = 20;

  doc.setFontSize(18);
  doc.text("Cash-Flow report", 20, y);
  y += 8;
  doc.setFontSize(10);
  doc.text("Generated on " + new Date().toLocaleDateString("en-IN"), 20, y);
  y += 12;

  doc.setFontSize(12);
  doc.text("Total salary: " + money(state.salary), 20, y);  y += 7;
  doc.text("Total expenses: " + money(totalExpenses()), 20, y); y += 7;
  doc.text("Remaining balance: " + money(remaining()), 20, y); y += 12;

  doc.setFontSize(11);
  doc.text("Expenses", 20, y); y += 7;
  doc.setFontSize(10);

  if (state.expenses.length === 0) {
    doc.text("No expenses logged.", 20, y);
  } else {
    state.expenses.forEach(function (item, i) {
      if (y > 275) { doc.addPage(); y = 20; }
      doc.text(String(i + 1) + ". " + item.name, 20, y);
      doc.text(money(item.amount), 150, y);
      y += 6;
    });
  }

  doc.save("cash-flow-report.pdf");
});

// ---------- 10. START ----------
load();      // read localStorage
render();    // paint the screen
fetchRates();  // then refresh the exchange rates in the background