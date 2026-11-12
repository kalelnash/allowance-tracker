export const CATEGORIES = [
  { name: "Food", color: "#60a5fa" },
  { name: "Transport", color: "#2dd4bf" },
  { name: "School", color: "#a78bfa" },
  { name: "Others", color: "#fbbf24" },
];

export const CATEGORY_NAMES = CATEGORIES.map((category) => category.name);

export const CATEGORY_COLORS = Object.fromEntries(
  CATEGORIES.map((category) => [category.name, category.color]),
);
