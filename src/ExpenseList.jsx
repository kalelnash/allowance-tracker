import ExpenseItem from "./ExpenseItem.jsx";

function ExpenseList({ expenses, onDelete }) {
  // Show a friendly empty state when the list or selected category has no items.
  if (expenses.length === 0) {
    return (
      <p className="listEmpty">
        No expenses to show. Add one above to get started.
      </p>
    );
  }

  return (
    <ul className="expenseList">
      {expenses.map((expense) => (
        <ExpenseItem
          key={expense.id}
          expense={expense}
          onDelete={onDelete}
        />
      ))}
    </ul>
  );
}

export default ExpenseList;
