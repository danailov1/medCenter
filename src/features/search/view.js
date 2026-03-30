export function renderSearchResults(rootElement, results) {
  if (results.length === 0) {
    rootElement.innerHTML = '<p class="result-empty">No matches found.</p>';
    return;
  }

  rootElement.innerHTML = results
    .map(
      (item) => `
      <article class="card card--result" aria-label="${item.title}">
        <p class="card__tag">${item.type}</p>
        <h3>${item.title}</h3>
        <p>${item.subtitle}</p>
        <p>${item.description}</p>
        <a class="button button--primary card__action" href="${item.href}">Open result</a>
      </article>
    `,
    )
    .join("");
}
