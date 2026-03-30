import { searchCatalog } from "./repository.js";
import { validateSearchQuery } from "./validators.js";

export async function searchByQuery(query) {
  const validation = validateSearchQuery(query);

  if (!validation.isValid) {
    return {
      results: [],
      error: validation.error,
    };
  }

  const results = await searchCatalog(query);
  return { results, error: "" };
}
