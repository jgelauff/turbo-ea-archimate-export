// Translation bundles for the extension. English is the source language;
// Dutch ships as a separate file (nl.js).
import en from "./en.js";
import nl from "./nl.js";

export const BUNDLES = { en, nl };
export const LANGS = ["en", "nl"];

/** The app language currently in use, from Turbo EA's own locale storage. */
export function appLocale() {
  try {
    return window.localStorage.getItem("turboea-locale") || "en";
  } catch {
    return "en";
  }
}

/** Pick the bundle for a language tag: "nl", "nl-NL" → nl; anything else → en. */
export function bundleLang(locale) {
  const lang = String(locale || "en").toLowerCase().split("-")[0];
  return BUNDLES[lang] ? lang : "en";
}

/**
 * Translate a key with the given bundle.
 * Falls back to English when the key is missing from the bundle.
 */
export function translate(bundle, key) {
  const value = bundle && bundle[key];
  if (value !== undefined) return value;
  return en[key] !== undefined ? en[key] : key;
}
