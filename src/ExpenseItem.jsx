function ExpenseItem({ expense, onDelete }) {
  // Render one expense and send its id back to App when Delete is clicked.
  return (
    <li className="expenseRow">
      <div className="expenseMeta">
        <span className="catDot" data-cat={expense.category} aria-hidden="true" />
        <div>
          <strong>{expense.name}</strong>
          <span className="expenseCategory">{expense.category}</span>
        </div>
      </div>

      <strong className="amount">₱{expense.amount.toFixed(2)}</strong>

      <button
        type="button"
        onClick={() => onDelete(expense.id)}
        aria-label={`Delete ${expense.name}`}
      >
        Delete
      </button>
    </li>
  );
}

export default ExpenseItem;
