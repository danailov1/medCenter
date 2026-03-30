export function renderCategoryFilters(rootElement, categories, activeCategory, onCategoryClick) {
  rootElement.innerHTML = categories
    .map(
      (category) => `
      <button
        class="chip ${category === activeCategory ? "chip--active" : ""}"
        type="button"
        data-category="${category}"
      >
        ${category === "all" ? "All" : category}
      </button>
    `,
    )
    .join("");

  rootElement.querySelectorAll("button[data-category]").forEach((button) => {
    button.addEventListener("click", () => onCategoryClick(button.dataset.category || "all"));
  });
}

export function renderServiceCards(rootElement, services) {
  rootElement.innerHTML = services
    .map(
      (service) => `
      <article class="card" id="service-${service.id}" aria-label="${service.name}">
        <p class="card__tag">${service.category}</p>
        <h3>${service.name}</h3>
        <p>${service.description}</p>
        <p class="card__meta">Duration: ${service.durationMinutes} min</p>
      </article>
    `,
    )
    .join("");
}
