import {
  ABC_POLICY_TR,
  CATEGORY_TR,
  DAY_TR,
  FORECAST_MODEL_TR,
  Language,
  QUALITY_CHECK_TR,
  SQL_QUERY_TR,
  STATUS_TR,
} from "./translations";

export function getLocale(lang: Language): string {
  return lang === "tr" ? "tr-TR" : "en-US";
}

export function formatCurrency(
  value: number | null | undefined,
  lang: Language = "en",
  compact = false
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }
  const locale = getLocale(lang);
  if (compact) {
    const abs = Math.abs(value);
    const sign = value < 0 ? "-" : "";
    if (abs >= 1_000_000) {
      const n = (abs / 1_000_000).toLocaleString(locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      return lang === "tr" ? `${sign}₺${n} Mn` : `${sign}₺${n}M`;
    }
    if (abs >= 1_000) {
      const n = (abs / 1_000).toLocaleString(locale, {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      });
      return lang === "tr" ? `${sign}₺${n} B` : `${sign}₺${n}K`;
    }
  }
  const formatted = value.toLocaleString(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `₺${formatted}`;
}

export function formatNum(
  value: number | null | undefined,
  lang: Language = "en",
  decimals = 0
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }
  return value.toLocaleString(getLocale(lang), {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatPercent(
  value: number | null | undefined,
  lang: Language = "en",
  decimals = 1
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "—";
  }
  const n = value.toLocaleString(getLocale(lang), {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return lang === "tr" ? `%${n}` : `${n}%`;
}

export function formatDelta(value: number | null | undefined, lang: Language = "en"): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return lang === "tr" ? "Önceki veri yok" : "No prior data";
  }
  const sign = value > 0 ? "+" : value < 0 ? "-" : "";
  const absN = Math.abs(value).toLocaleString(getLocale(lang), {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return lang === "tr" ? `${sign}%${absN}` : `${sign}${absN}%`;
}

export function formatDateLocalized(isoDate: string | null | undefined, lang: Language = "en"): string {
  if (!isoDate) return "—";
  try {
    const dt = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
    if (Number.isNaN(dt.getTime())) return isoDate;
    return new Intl.DateTimeFormat(getLocale(lang), {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(dt);
  } catch {
    return isoDate;
  }
}

export function translateCategory(name: string, lang: Language): string {
  return lang === "tr" ? CATEGORY_TR[name] ?? name : name;
}

export function translateStatus(status: string, lang: Language): string {
  return lang === "tr" ? STATUS_TR[status] ?? status : status;
}

export function translateDay(day: string, lang: Language): string {
  return lang === "tr" ? DAY_TR[day] ?? day : day;
}

export function translateAbcPolicy(segment: string, fallback: string, lang: Language): string {
  return lang === "tr" ? ABC_POLICY_TR[segment] ?? fallback : fallback;
}

export function translateModel(
  modelId: string,
  fallbackName: string,
  fallbackFamily: string,
  fallbackDesc: string,
  lang: Language
) {
  if (lang === "tr" && FORECAST_MODEL_TR[modelId]) {
    return FORECAST_MODEL_TR[modelId];
  }
  return { name: fallbackName, family: fallbackFamily, desc: fallbackDesc };
}

export function translateQualityCheck(name: string, desc: string, lang: Language) {
  if (lang === "tr" && QUALITY_CHECK_TR[name]) {
    return QUALITY_CHECK_TR[name];
  }
  return { name, desc };
}

export function translateSqlMeta(
  queryId: string,
  fallback: { title: string; category: string; plain_english: string; academic_note: string },
  lang: Language
) {
  if (lang === "tr" && SQL_QUERY_TR[queryId]) {
    return SQL_QUERY_TR[queryId];
  }
  return fallback;
}
