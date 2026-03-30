import { SERVICES } from "../../services/catalog-data.js";

export async function fetchServices(category) {
  if (!category || category === "all") {
    return SERVICES.filter((item) => item.active);
  }

  return SERVICES.filter((item) => item.active && item.category === category);
}

export async function fetchServiceCategories() {
  const categories = new Set(SERVICES.filter((item) => item.active).map((item) => item.category));
  return ["all", ...categories];
}
