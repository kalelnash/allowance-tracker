import { useEffect, useMemo, useState } from "react";
import "./App.css";
import ExpenseChart from "./ExpenseChart.jsx";
import { CATEGORIES, CATEGORY_COLORS, CATEGORY_NAMES } from "./categories.js";
import ExpenseForm from "./ExpenseForm.jsx";
import ExpenseList from "./ExpenseList.jsx";
import { useAnimatedNumber } from "./useAnimatedNumber.js";

// Keep the filter options in one place so the menu and filtering use the same names.
const categories = ["All", ...CATEGORY_NAMES];
const storageKey = "baon-tracker-expenses";

// Older saved expenses used Tagalog category names — map them on load.
const categoryMigration = {
  Pagkain: "Food",
  Pamasahe: "Transport",
  "Iba pa": "Others",
};

const navItems = [
  { id: "dashboard", label: "Overview" },
  { id: "chart", label: "Analytics" },
  { id: "expenses", label: "Expenses" },
];

function Logo() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2v20M17 6.5H9.8a3.3 3.3 0 0 0 0 6.6h4.4a3.3 3.3 0 0 1 0 6.6H7" />
    </svg>
  );
}

function App() {
  // Load saved expenses when the app first opens; localStorage stores text, not arrays.
  const [expenses, setExpenses] = useState(() => {
    const savedExpenses = localStorage.getItem(storageKey);
    if (!savedExpenses) return [];
    return JSON.parse(savedExpenses).map((expense) => ({
      ...expense,
      category: categoryMigration[expense.category] ?? expense.category,
    }));
  });
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [activeNav, setActiveNav] = useState("dashboard");

  // Highlight whichever section is currently in view while scrolling.
  useEffect(() => {
    const sections = navItems
      .map((item) => document.getElementById(item.id))
      .filter(Boolean);
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActiveNav(entry.target.id);
        });
      },
      { rootMargin: "-35% 0px -55% 0px" },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  // Save the updated list after an expense is added or deleted.
  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(expenses));
  }, [expenses]);

  // Add by copying the old array and creating a unique id for the new item.
  function addExpense(newExpense) {
    setExpenses([...expenses, { ...newExpense, id: Date.now() }]);
  }

  // Keep every expense except the one whose id was selected for deletion.
  function deleteExpense(idToDelete) {
    setExpenses(expenses.filter((expense) => expense.id !== idToDelete));
  }

  // Keep the filtered list separate from the complete saved list.
  const shownExpenses = expenses.filter(
    (expense) =>
      selectedCategory === "All" || expense.category === selectedCategory,
  );

  // Derive the total from the list instead of saving a second, duplicate state value.
  const totalSpent = expenses.reduce(
    (total, expense) => total + expense.amount,
    0,
  );
  const spent = useAnimatedNumber(totalSpent);

  const stats = useMemo(() => {
    const byCategory = expenses.reduce((acc, expense) => {
      acc[expense.category] = (acc[expense.category] ?? 0) + expense.amount;
      return acc;
    }, {});
    const topEntry = Object.entries(byCategory).sort((a, b) => b[1] - a[1])[0];
    const largest = expenses.reduce(
      (max, expense) => (expense.amount > max.amount ? expense : max),
      { amount: 0, name: "—" },
    );
    const categoryTotals = CATEGORIES.map((category) => ({
      ...category,
      total: byCategory[category.name] ?? 0,
    })).sort((a, b) => b.total - a.total);
    return {
      average: expenses.length ? totalSpent / expenses.length : 0,
      topCategory: topEntry?.[0] ?? "—",
      topAmount: topEntry?.[1] ?? 0,
      topShare: totalSpent > 0 ? ((topEntry?.[1] ?? 0) / totalSpent) * 100 : 0,
      largest,
      categoryTotals,
    };
  }, [expenses, totalSpent]);

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const today = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="app">
      <header className="navbar">
        <a href="#dashboard" className="brand">
          <span className="brandMark" aria-hidden="true">
            <Logo />
          </span>
          <span>
            Allowance<span className="brandDot">.</span>
          </span>
        </a>

        <nav className="navLinks" aria-label="Main navigation">
          {navItems.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className={`navLink${activeNav === item.id ? " active" : ""}`}
              aria-current={activeNav === item.id ? "true" : undefined}
              onClick={() => setActiveNav(item.id)}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="navRight">
          <span className="savedBadge">
            <span className="liveDot" />
            Auto-saved
          </span>
          <span className="avatar" aria-hidden="true">
            S
          </span>
        </div>
      </header>

      <main className="page">
        <section className="hero" id="dashboard">
          <p className="eyebrow">Allowance Tracker — Personal finance</p>
          <h1>
            {greeting}
            <span className="heroPeriod">.</span>
          </h1>
          <p className="heroSub">
            {today} — here's where your school-day spending stands.
          </p>
        </section>

        <section className="summaryGrid" aria-label="Expense summary">
          <article className="statCard statCardAccent">
            <span className="statLabel">Total spent</span>
            <strong className="amount-live" key={totalSpent}>
              ₱{spent.toFixed(2)}
            </strong>
            <span className="statNote">across {expenses.length} entries</span>
          </article>
          <article className="statCard">
            <span className="statLabel">Largest expense</span>
            <strong>₱{stats.largest.amount.toFixed(2)}</strong>
            <span className="statNote">{stats.largest.name}</span>
          </article>
          <article className="statCard">
            <span className="statLabel">Avg per item</span>
            <strong>₱{stats.average.toFixed(2)}</strong>
            <span className="statNote">per transaction</span>
          </article>
          <article className="statCard">
            <span className="statLabel">Top category</span>
            <strong>{stats.topCategory}</strong>
            <span className="statNote">
              ₱{stats.topAmount.toFixed(0)} spent here
            </span>
          </article>
        </section>

        {expenses.length > 0 && (
          <p className="insight">
            <span
              className="insightDot"
              style={{
                backgroundColor: CATEGORY_COLORS[stats.topCategory],
                color: CATEGORY_COLORS[stats.topCategory],
              }}
              aria-hidden="true"
            />
            <span>
              <strong
                className="insightCategory"
                style={{ color: CATEGORY_COLORS[stats.topCategory] }}
              >
                {stats.topCategory}
              </strong>{" "}
              is your biggest category —{" "}
              <strong className="insightValue">
                {stats.topShare.toFixed(0)}%
              </strong>{" "}
              of everything you've spent.
            </span>
          </p>
        )}

        <div className="workspace">
          <div className="workspaceCol">
            <div id="chart" className="chartSlot">
              <ExpenseChart expenses={expenses} />
            </div>

            {expenses.length > 0 && (
              <section className="card breakdownCard">
                <div className="cardHead">
                  <span className="cardEyebrow">02 — Breakdown</span>
                  <h3>Category totals</h3>
                </div>
                <ul className="breakdownList">
                  {stats.categoryTotals.map((item) => {
                    const share =
                      totalSpent > 0 ? (item.total / totalSpent) * 100 : 0;
                    return (
                      <li key={item.name} className="breakdownRow">
                        <span className="breakdownLabel">
                          <i style={{ backgroundColor: item.color }} />
                          {item.name}
                        </span>
                        <span className="breakdownBar">
                          <span
                            style={{
                              width: `${share}%`,
                              backgroundColor: item.color,
                            }}
                          />
                        </span>
                        <strong>₱{item.total.toFixed(0)}</strong>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </div>

          <div className="workspaceCol sideCol" id="expenses">
            <section className="card listCard">
              <div className="listHeading">
                <div>
                  <span className="cardEyebrow">03 — Expenses</span>
                  <h3>Your expenses</h3>
                  <p>{shownExpenses.length} shown</p>
                </div>
                <label htmlFor="categoryFilter" className="filterLabel">
                  Filter
                  <select
                    id="categoryFilter"
                    value={selectedCategory}
                    onChange={(event) =>
                      setSelectedCategory(event.target.value)
                    }
                  >
                    {categories.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <ExpenseList
                expenses={shownExpenses}
                onDelete={deleteExpense}
              />
            </section>

            <section className="card formCard">
              <span className="cardEyebrow">Quick add</span>
              <h3>Add an expense</h3>
              <p>Log a purchase and watch the graph update instantly.</p>
              <ExpenseForm onAdd={addExpense} />
            </section>
          </div>
        </div>

        <footer className="appFooter">
          <span className="footerMono">allowance.tracker</span>
          <span>Your expenses stay in this browser.</span>
        </footer>
      </main>
    </div>
  );
}

export default App;
