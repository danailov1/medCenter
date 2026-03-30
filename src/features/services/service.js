import { fetchServiceCategories, fetchServices } from "./repository.js";
import { validateServiceCategory } from "./validators.js";

export async function listServicesByCategory(category) {
  const categories = await fetchServiceCategories();
  const validation = validateServiceCategory(category, categories);

  if (!validation.isValid) {
    throw new Error(validation.error);
  }

  const services = await fetchServices(category);
  return { services, categories };
}
