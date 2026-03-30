import { listServicesByCategory } from "./service.js";
import { renderCategoryFilters, renderServiceCards } from "./view.js";

export async function initServicesController(rootElement, filtersElement) {
  let activeCategory = "all";

  async function render() {
    const { services, categories } = await listServicesByCategory(activeCategory);
    renderCategoryFilters(filtersElement, categories, activeCategory, async (nextCategory) => {
      activeCategory = nextCategory;
      await render();
    });
    renderServiceCards(rootElement, services);
  }

  await render();
}
