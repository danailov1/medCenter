import { searchByQuery } from "./service.js";
import { renderSearchResults } from "./view.js";

export function initSearchController(formElement, resultsRoot, errorElement) {
  formElement.addEventListener("submit", async (event) => {
    event.preventDefault();

    const formData = new FormData(formElement);
    const query = String(formData.get("query") || "");
    const { results, error } = await searchByQuery(query);

    errorElement.textContent = error;
    if (error) {
      resultsRoot.innerHTML = "";
      return;
    }

    renderSearchResults(resultsRoot, results);
  });
}
