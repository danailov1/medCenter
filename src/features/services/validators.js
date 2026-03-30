export function validateServiceCategory(category, availableCategories) {
  if (!category || category === "all") {
    return { isValid: true };
  }

  const isValid = availableCategories.includes(category);
  return {
    isValid,
    error: isValid ? "" : "Unknown service category.",
  };
}
