export function validateSearchQuery(query) {
  const text = String(query || "").trim();

  if (text.length < 2) {
    return {
      isValid: false,
      error: "Please enter at least 2 characters.",
    };
  }

  return { isValid: true, error: "" };
}
