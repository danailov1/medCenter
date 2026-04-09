import { searchCatalog } from "./repository.js";
import { validateSearchQuery } from "./validators.js";
import { trackSearchEvent } from "../../services/telemetry.js";

export async function searchByQuery(query) {
  const validation = validateSearchQuery(query);

  if (!validation.isValid) {
    trackSearchEvent({
      query,
      resultsCount: 0,
      hasError: true,
    });
    return {
      results: [],
      error: validation.error,
    };
  }

  const results = await searchCatalog(query);
  trackSearchEvent({
    query,
    resultsCount: results.length,
    hasError: false,
  });
  return { results, error: "" };
}
