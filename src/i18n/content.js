const LEGACY_BG_TRANSLATIONS = {
  "MediCore Center": "Медикор Център",
  "Mon-Fri, 08:00-18:30": "Пон-Пет, 08:00-18:30",
  "Same-day confirmation before 15:00": "Потвърждение в същия ден до 15:00",
  "Cardiology": "Кардиология",
  "Pediatrics": "Педиатрия",
  "Dermatology": "Дерматология",
  "Diagnostics": "Диагностика",
  "Cardiology Consultation": "Кардиологична консултация",
  "Pediatrics Checkup": "Педиатричен преглед",
  "Dermatology Screening": "Дерматологичен преглед",
  "Basic Lab Panel": "Базов лабораторен панел",
  "Clinical assessment, ECG interpretation, and cardiovascular risk planning.":
    "Клинична оценка, интерпретация на ЕКГ и планиране на сърдечно-съдовия риск.",
  "Clinical assessment, ECG interpretation, and a clear cardiovascular follow-up plan.":
    "Клинична оценка, интерпретация на ЕКГ и ясен план за проследяване на сърдечно-съдовия риск.",
  "Routine and preventive care for infants, children, and adolescents.":
    "Рутинна и профилактична грижа за бебета, деца и юноши.",
  "Routine preventive visit focused on growth, vaccination status, and parent guidance.":
    "Рутинен профилактичен преглед с фокус върху растежа, имунизационния статус и насоките към родителите.",
  "Skin condition diagnosis, treatment planning, and referral guidance.":
    "Диагностика на кожни състояния, план за лечение и насоки при необходимост от консултация.",
  "Skin assessment for common conditions, treatment planning, and follow-up recommendations.":
    "Преглед на кожата за чести състояния, план за лечение и препоръки за проследяване.",
  "Blood count and metabolic panel with result explanation.":
    "Кръвна картина и метаболитен панел с обяснение на резултатите.",
  "Core blood and metabolic tests with clinician-ready summary notes.":
    "Основни кръвни и метаболитни изследвания с кратко клинично обобщение.",
  "Dr. Ivan Petrov": "Д-р Иван Петров",
  "Dr. Elena Georgieva": "Д-р Елена Георгиева",
  "Dr. Martin Nikolov": "Д-р Мартин Николов",
  "12 years in preventive cardiology and chronic care follow-up.":
    "12 години опит в профилактичната кардиология и проследяването на хронични състояния.",
  "12 years in preventive cardiology, ECG review, and long-term chronic care follow-up.":
    "12 години опит в профилактичната кардиология, ЕКГ оценката и дългосрочното проследяване на хронични пациенти.",
  "Family-centered pediatric care with vaccination and growth monitoring.":
    "Семейно ориентирана педиатрична грижа с имунизации и проследяване на растежа.",
  "Family-centered pediatric care with strong focus on prevention, vaccination, and growth monitoring.":
    "Семейно ориентирана педиатрична грижа със силен фокус върху профилактиката, имунизациите и проследяването на растежа.",
  "Focused on diagnostic dermatology and long-term treatment planning.":
    "Фокус върху диагностичната дерматология и дългосрочното планиране на лечението.",
  "Focused on diagnostic dermatology, lesion assessment, and practical long-term treatment planning.":
    "Фокус върху диагностичната дерматология, оценката на кожни изменения и практичното дългосрочно планиране на лечението.",
  "Cardiology specialist": "Кардиологичен специалист",
  "Pediatrics specialist": "Педиатричен специалист",
};

const LEGACY_VALUE_TRANSLATIONS = {
  bg: LEGACY_BG_TRANSLATIONS,
  en: Object.fromEntries(
    Object.entries(LEGACY_BG_TRANSLATIONS).map(([englishValue, bulgarianValue]) => [bulgarianValue, englishValue]),
  ),
};

function normalizeString(value) {
  return String(value || "").trim();
}

function translateLegacyString(value, locale) {
  const normalizedValue = normalizeString(value);
  if (!normalizedValue) {
    return "";
  }

  return normalizeString(LEGACY_VALUE_TRANSLATIONS[locale]?.[normalizedValue]) || normalizedValue;
}

function collectLegacyStringVariants(value) {
  const normalizedValue = normalizeString(value);
  if (!normalizedValue) {
    return [];
  }

  const variants = new Set([normalizedValue]);
  Object.values(LEGACY_VALUE_TRANSLATIONS).forEach((translationsByLocale) => {
    const localizedVariant = normalizeString(translationsByLocale[normalizedValue]);
    if (localizedVariant) {
      variants.add(localizedVariant);
    }
  });

  return Array.from(variants);
}

function normalizeStringList(value, locale = "") {
  return Array.isArray(value)
    ? value.map((item) => (locale ? translateLegacyString(item, locale) : normalizeString(item))).filter(Boolean)
    : [];
}

function normalizeSchemaValue(value, type) {
  if (type === "list") {
    return normalizeStringList(value);
  }

  return normalizeString(value);
}

function isMeaningfulValue(value, type) {
  if (type === "list") {
    return Array.isArray(value) && value.length > 0;
  }

  return normalizeString(value).length > 0;
}

export function normalizeTranslations(input, schema = {}) {
  const raw = input && typeof input === "object" ? input : {};
  const normalized = {};

  Object.entries(raw).forEach(([locale, localeFields]) => {
    if (!localeFields || typeof localeFields !== "object") {
      return;
    }

    const nextFields = {};
    Object.entries(schema).forEach(([fieldName, type]) => {
      const normalizedValue = normalizeSchemaValue(localeFields[fieldName], type);
      if (isMeaningfulValue(normalizedValue, type)) {
        nextFields[fieldName] = normalizedValue;
      }
    });

    if (Object.keys(nextFields).length > 0) {
      normalized[locale] = nextFields;
    }
  });

  return normalized;
}

export function getLocalizedFieldValue(record, fieldName, locale = "en") {
  const translated = record?.translations?.[locale]?.[fieldName];
  const normalizedTranslated = normalizeString(translated);
  if (normalizedTranslated) {
    return normalizedTranslated;
  }

  return translateLegacyString(record?.[fieldName], locale);
}

export function getLocalizedListValue(record, fieldName, locale = "en") {
  const translated = record?.translations?.[locale]?.[fieldName];
  const normalizedTranslated = normalizeStringList(translated);
  if (normalizedTranslated.length > 0) {
    return normalizedTranslated;
  }

  return normalizeStringList(record?.[fieldName], locale);
}

export function getLocalizedFieldValues(record, fieldName) {
  const values = new Set();
  collectLegacyStringVariants(record?.[fieldName]).forEach((value) => values.add(value));

  Object.values(record?.translations || {}).forEach((localeFields) => {
    collectLegacyStringVariants(localeFields?.[fieldName]).forEach((value) => values.add(value));
  });

  return Array.from(values);
}

export function getLocalizedListValues(record, fieldName) {
  const values = new Set();
  normalizeStringList(record?.[fieldName]).forEach((value) => {
    collectLegacyStringVariants(value).forEach((variant) => values.add(variant));
  });

  Object.values(record?.translations || {}).forEach((localeFields) => {
    normalizeStringList(localeFields?.[fieldName]).forEach((value) => {
      collectLegacyStringVariants(value).forEach((variant) => values.add(variant));
    });
  });

  return Array.from(values);
}

export function mergeLocalizedFields(record, locale, updates, schema = {}) {
  const safeRecord = record && typeof record === "object" ? record : {};
  const safeUpdates = updates && typeof updates === "object" ? updates : {};

  if (locale === "en") {
    const nextRecord = {
      ...safeRecord,
      translations: {
        ...(safeRecord.translations || {}),
      },
    };

    Object.entries(schema).forEach(([fieldName, type]) => {
      nextRecord[fieldName] = normalizeSchemaValue(safeUpdates[fieldName], type);
    });

    return nextRecord;
  }

  const existingLocaleTranslations = {
    ...(safeRecord.translations?.[locale] || {}),
  };

  Object.entries(schema).forEach(([fieldName, type]) => {
    existingLocaleTranslations[fieldName] = normalizeSchemaValue(safeUpdates[fieldName], type);
  });

  return {
    ...safeRecord,
    translations: {
      ...(safeRecord.translations || {}),
      [locale]: existingLocaleTranslations,
    },
  };
}

export { normalizeString, normalizeStringList };
