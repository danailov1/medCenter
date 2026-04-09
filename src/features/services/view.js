import { t, translateField } from "../../i18n/index.js";

export function renderCategoryFilters(rootElement, categories, activeCategory, onCategoryClick) {
  rootElement.innerHTML = categories
    .map(
      (categoryOption) => `
      <button
        class="chip ${categoryOption.id === activeCategory ? "chip--active" : ""}"
        type="button"
        data-category="${categoryOption.id}"
        aria-pressed="${categoryOption.id === activeCategory ? "true" : "false"}"
      >
        ${categoryOption.label}
      </button>
    `,
    )
    .join("");

  rootElement.querySelectorAll("button[data-category]").forEach((button) => {
    button.addEventListener("click", () => onCategoryClick(button.dataset.category || "all"));
  });
}

export function renderServiceCards(rootElement, services) {
  if (!services.length) {
    rootElement.innerHTML = `<p class="history-empty">${t("services.empty")}</p>`;
    return;
  }

  rootElement.innerHTML = services
    .map(
      (service) => `
      <article class="card" id="service-${service.id}" aria-label="${translateField(service, "name")}">
        <p class="card__tag">${translateField(service, "category")}</p>
        <h3>${translateField(service, "name")}</h3>
        <p>${translateField(service, "description")}</p>
        <p class="card__meta">${t("services.duration", { duration: service.durationMinutes })}</p>
        <p class="card__meta">${t("services.cardMeta")}</p>
      </article>
    `,
    )
    .join("");
}
