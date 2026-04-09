import { t } from "../../i18n/index.js";

export function renderSearchResults(rootElement, results) {
  if (results.length === 0) {
    rootElement.innerHTML = `<p class="result-empty">${t("search.resultEmpty")}</p>`;
    return;
  }

  rootElement.innerHTML = results
    .map((item) => {
      const typeLabel = t(`search.resultType.${item.type}`) || String(item.type || "")
        .replace(/_/g, " ")
        .replace(/^\w/, (character) => character.toUpperCase());

      return `
      <article class="card card--result" aria-label="${item.title}">
        <p class="card__tag">${typeLabel}</p>
        <h3>${item.title}</h3>
        <p>${item.subtitle}</p>
        <p>${item.description}</p>
        <p class="card__meta">${t("search.resultMeta")}</p>
        <a class="button button--primary card__action" href="${item.href}">${t("search.resultAction")}</a>
      </article>
    `;
    })
    .join("");
}
