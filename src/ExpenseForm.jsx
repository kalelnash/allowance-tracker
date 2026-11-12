import { useState } from "react";
import { CATEGORY_NAMES } from "./categories.js";

const categories = CATEGORY_NAMES;

function ExpenseForm({ onAdd }) {
  // Controlled inputs keep each field's current value in React state.
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("Food");
  const [error, setError] = useState("");

  function handleSubmit(event) {
    event.preventDefault(); // Stop the browser from reloading the page on submit.

    const numericAmount = Number(amount);
    if (!name.trim()) {
      setError("Enter what you spent money on.");
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError("Amount must be greater than 0.");
      return;
    }

    // Send a clean expense object to App through the onAdd function prop.
    onAdd({ name: name.trim(), amount: numericAmount, category });

    // Clear the controlled fields after a successful add.
    setName("");
    setAmount("");
    setCategory("Food");
    setError("");
  }

  return (
    <form onSubmit={handleSubmit}>
      <div className="formGrid">
        <label>
          Expense name
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Lunch"
          />
        </label>

        <label>
          Amount (₱)
          <input
            type="number"
            min="0.01"
            step="0.01"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="0.00"
          />
        </label>

        <label>
          Category
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            {categories.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>

        <button type="submit">Add expense</button>
      </div>

      {error && (
        <p className="formError" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export default ExpenseForm;
