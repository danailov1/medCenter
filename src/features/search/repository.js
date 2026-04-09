import { fetchDoctors } from "../doctors/repository.js";
import { fetchServices } from "../services/repository.js";
import { collectFieldValues, collectListValues, getLocale, t, translateField, translateList } from "../../i18n/index.js";

const PAGE_RESULTS = [
  {
    id: "page-register",
    translationKey: "search.pages.register",
    href: "#auth",
  },
  {
    id: "page-staff-sign-in",
    translationKey: "search.pages.staff",
    href: "#auth",
  },
  {
    id: "page-doctors",
    translationKey: "search.pages.doctors",
    href: "#doctors",
  },
  {
    id: "page-services",
    translationKey: "search.pages.services",
    href: "#services",
  },
  {
    id: "page-hours",
    translationKey: "search.pages.hours",
    href: "#hours",
  },
];

function normalizeSearchText(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^\p{Letter}\p{Number}]+/gu, " ")
    .trim();
}

function toSearchTokens(value) {
  return normalizeSearchText(value)
    .split(/\s+/)
    .filter(Boolean);
}

function calculateEditDistance(first, second) {
  const left = String(first || "");
  const right = String(second || "");
  const matrix = Array.from({ length: left.length + 1 }, () => Array(right.length + 1).fill(0));

  for (let row = 0; row <= left.length; row += 1) {
    matrix[row][0] = row;
  }

  for (let column = 0; column <= right.length; column += 1) {
    matrix[0][column] = column;
  }

  for (let row = 1; row <= left.length; row += 1) {
    for (let column = 1; column <= right.length; column += 1) {
      const substitutionCost = left[row - 1] === right[column - 1] ? 0 : 1;
      matrix[row][column] = Math.min(
        matrix[row - 1][column] + 1,
        matrix[row][column - 1] + 1,
        matrix[row - 1][column - 1] + substitutionCost,
      );
    }
  }

  return matrix[left.length][right.length];
}

function isTokenMatch(queryToken, valueToken) {
  if (valueToken.includes(queryToken)) {
    return true;
  }

  if (queryToken.length >= 4 && valueToken.length >= 4 && queryToken.includes(valueToken)) {
    return true;
  }

  const maxLength = Math.max(queryToken.length, valueToken.length);
  if (maxLength < 5 || Math.abs(queryToken.length - valueToken.length) > 1) {
    return false;
  }

  return calculateEditDistance(queryToken, valueToken) <= 1;
}

function isStrictTokenMatch(queryToken, valueToken) {
  return valueToken.includes(queryToken)
    || (queryToken.length >= 4 && valueToken.length >= 4 && queryToken.includes(valueToken));
}

function includesQuery(values, normalizedQuery, options = {}) {
  const allowFuzzyTokens = options.allowFuzzyTokens !== false;
  const normalizedNeedle = normalizeSearchText(normalizedQuery);
  if (!normalizedNeedle) {
    return false;
  }

  const queryTokens = toSearchTokens(normalizedNeedle);
  return values.some((value) => {
    const normalizedValue = normalizeSearchText(value);
    if (!normalizedValue) {
      return false;
    }

    if (normalizedValue.includes(normalizedNeedle)) {
      return true;
    }

    const valueTokens = toSearchTokens(normalizedValue);
    return queryTokens.every((queryToken) =>
      valueTokens.some((valueToken) =>
        allowFuzzyTokens ? isTokenMatch(queryToken, valueToken) : isStrictTokenMatch(queryToken, valueToken)));
  });
}

function buildPageResult(page) {
  return {
    type: "page",
    id: page.id,
    title: t(`${page.translationKey}.title`),
    subtitle: t(`${page.translationKey}.subtitle`),
    description: t(`${page.translationKey}.description`),
    href: page.href,
  };
}

export async function searchCatalog(query) {
  const normalized = normalizeSearchText(query);
  const locale = getLocale();
  const [services, doctors] = await Promise.all([
    fetchServices("all"),
    fetchDoctors(),
  ]);

  const serviceResults = services.filter(
    (service) =>
      service.active
      && (includesQuery(collectFieldValues(service, "name"), normalized)
        || includesQuery(collectFieldValues(service, "description"), normalized)
        || includesQuery(collectFieldValues(service, "category"), normalized)),
  ).map((service) => ({
    type: "service",
    id: service.id,
    title: translateField(service, "name", locale),
    subtitle: translateField(service, "category", locale),
    description: translateField(service, "description", locale),
    href: `#service-${service.id}`,
  }));

  const doctorResults = doctors.filter(
    (doctor) =>
      doctor.active
      && (includesQuery(collectFieldValues(doctor, "fullName"), normalized)
        || includesQuery(collectListValues(doctor, "specialties"), normalized)
        || includesQuery(collectFieldValues(doctor, "bio"), normalized)),
  ).map((doctor) => ({
    type: "doctor",
    id: doctor.id,
    title: translateField(doctor, "fullName", locale),
    subtitle: translateList(doctor, "specialties", locale).join(", "),
    description: translateField(doctor, "bio", locale),
    href: `#doctor-${doctor.id}`,
  }));

  const pageResults = PAGE_RESULTS.filter(
    (page) =>
      includesQuery(
        [
          t(`${page.translationKey}.title`, {}, "en"),
          t(`${page.translationKey}.subtitle`, {}, "en"),
          t(`${page.translationKey}.description`, {}, "en"),
          t(`${page.translationKey}.title`, {}, "bg"),
          t(`${page.translationKey}.subtitle`, {}, "bg"),
          t(`${page.translationKey}.description`, {}, "bg"),
          ...translationsToKeywords(page.translationKey),
        ],
        normalized,
        { allowFuzzyTokens: false },
      ),
  ).map(buildPageResult);

  return [...serviceResults, ...doctorResults, ...pageResults];
}

function translationsToKeywords(pageTranslationKey) {
  return [
    ...t(`${pageTranslationKey}.keywords`, {}, "en"),
    ...t(`${pageTranslationKey}.keywords`, {}, "bg"),
  ];
}
