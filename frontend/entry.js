import { BUNDLES, LANGS, appLocale, bundleLang, translate } from "./i18n.js";

const { React, mui, api, useTranslation } = window.TurboEA.sdk;
const h = React.createElement;

const KEY = "local-jgelauff--archimate-export";

function ArchimateExportPage() {
  // Turbo EA's own language setting (react-i18next from the host app).
  const { i18n } = useTranslation();
  const appLang = bundleLang((i18n && i18n.language) || appLocale());
  // The extension's own language option: "app" or an explicit language code.
  const [langChoice, setLangChoice] = React.useState("app");
  const lang =
    langChoice === "app" ? appLang : BUNDLES[langChoice] ? langChoice : "en";
  const bundle = BUNDLES[lang] || BUNDLES.en;
  const t = (key) => translate(bundle, key);

  const [busy, setBusy] = React.useState(false);
  const [report, setReport] = React.useState(null);
  const [error, setError] = React.useState(null);
  const [includeArchived, setIncludeArchived] = React.useState(false);
  const [includeDiagrams, setIncludeDiagrams] = React.useState(false);
  const [archimateOnly, setArchimateOnly] = React.useState(false);
  const [looseArchimate, setLooseArchimate] = React.useState(false);

  const run = async () => {
    setBusy(true);
    setError(null);
    setReport(null);
    try {
      // The SDK bridge does not return the ArchiMate mapping; the core
      // metamodel endpoints do. The signed-in user's session goes along.
      const [cardTypes, relationTypes] = await Promise.all([
        api.get("/metamodel/types"),
        api.get("/metamodel/relation-types"),
      ]);
      // Diagrams: the SDK has no diagrams bridge, so the list and each payload
      // come along from the core endpoints with the user's own session.
      let diagrams = [];
      if (includeDiagrams) {
        const list = await api.get("/diagrams");
        const rows = Array.isArray(list) ? list : (list && list.items) || [];
        diagrams = await Promise.all(
          rows.map((row) => api.get("/diagrams/" + row.id))
        );
      }
      const res = await api.post("/ext/" + KEY + "/export/archimate", {
        include_archived: includeArchived,
        include_diagrams: includeDiagrams,
        diagrams_archimate_only: archimateOnly,
        diagrams_loose_archimate: looseArchimate,
        // Every element gets a property with the link to its Turbo EA card;
        // the origin of this page is the base of that link.
        card_link_property: true,
        base_url:
          typeof window !== "undefined" && window.location
            ? window.location.origin
            : "",
        name: "Turbo EA repository",
        card_types: cardTypes,
        relation_types: relationTypes,
        diagrams,
      });
      const blob = new Blob([res.xml], { type: "application/xml" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.filename || "turbo-ea-archimate-exchange.xml";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setReport(res.report || null);
    } catch (e) {
      setError(e && e.message ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return h(
    mui.Box,
    { sx: { p: 3, maxWidth: 720 } },
    h(mui.Typography, { variant: "h5", gutterBottom: true }, t("page.title")),
    h(
      mui.Typography,
      { variant: "body2", color: "text.secondary", sx: { mb: 2 } },
      t("page.description")
    ),
    h(
      mui.FormControl,
      { size: "small", sx: { mb: 2, minWidth: 240 } },
      h(mui.InputLabel, { id: "archimate-export-lang-label" }, t("language.label")),
      h(
        mui.Select,
        {
          labelId: "archimate-export-lang-label",
          label: t("language.label"),
          value: langChoice,
          onChange: (e) => setLangChoice(e.target.value),
        },
        h(mui.MenuItem, { value: "app" }, t("language.app")),
        LANGS.map((code) =>
          h(mui.MenuItem, { key: code, value: code }, t("language." + code))
        )
      )
    ),
    h(
      mui.FormControlLabel,
      {
        control: h(mui.Checkbox, {
          checked: includeArchived,
          onChange: (e) => setIncludeArchived(e.target.checked),
        }),
        label: t("page.includeArchived"),
      }
    ),
    h(
      mui.FormControlLabel,
      {
        control: h(mui.Checkbox, {
          checked: includeDiagrams,
          onChange: (e) => setIncludeDiagrams(e.target.checked),
        }),
        label: t("page.includeDiagrams"),
      }
    ),
    h(
      mui.FormControlLabel,
      {
        control: h(mui.Checkbox, {
          checked: archimateOnly,
          disabled: !includeDiagrams,
          onChange: (e) => setArchimateOnly(e.target.checked),
        }),
        label: t("page.archimateOnly"),
      }
    ),
    h(
      mui.FormControlLabel,
      {
        sx: { ml: 3 },
        control: h(mui.Checkbox, {
          checked: looseArchimate,
          disabled: !includeDiagrams,
          onChange: (e) => setLooseArchimate(e.target.checked),
        }),
        label: t("page.looseArchimate"),
      }
    ),
    h(
      mui.Box,
      { sx: { mt: 1 } },
      h(
        mui.Button,
        { variant: "contained", onClick: run, disabled: busy },
        busy ? t("page.downloading") : t("page.download")
      )
    ),
    error && h(mui.Alert, { severity: "error", sx: { mt: 2 } }, error),
    report &&
      h(
        mui.Alert,
        { severity: "info", sx: { mt: 2 } },
        t("report.elements") + ": " + report.elements +
          " · " + t("report.relationships") + ": " + report.relationships +
          " · " + t("report.skipped") + ": " + report.skipped_cards +
          (report.unmapped_card_types.length
            ? " · " + t("report.unmappedCardTypes") + ": " +
              report.unmapped_card_types.join(", ")
            : "") +
          (report.unmapped_relation_types.length
            ? " · " + t("report.unmappedRelationTypes") + ": " +
              report.unmapped_relation_types.join(", ")
            : "") +
          (report.views
            ? " · " + t("report.views") + ": " + report.views.views +
              " (" + t("report.viewNodes") + ": " + report.views.nodes +
              ", " + t("report.viewConnections") + ": " + report.views.connections +
              ", " + t("report.viewLines") + ": " + report.views.lines +
              (report.views.loose_archimate
                ? ", " + t("report.looseArchimate") + ": " +
                  report.views.loose_archimate
                : "") + ")"
            : "")
      )
  );
}

// Menu label: follows the app language; an explicit language pick inside the
// page is per-visit state and cannot change the menu entry after the fact.
const routeLang = bundleLang(appLocale());

window.TurboEA.register(KEY, {
  key: KEY,
  sdkVersion: "1.48",
  routes: [
    {
      id: "archimate-export",
      path: "/ext/" + KEY + "/export",
      label: translate(BUNDLES[routeLang], "route.label"),
      icon: "account_tree",
      permission: "ext." + KEY + ".export",
      navGroup: "reports",
      component: ArchimateExportPage,
    },
  ],
});
