import { BUNDLES, appLocale, bundleLang, translate } from "./i18n.js";

const { React, mui, api, useTranslation } = window.TurboEA.sdk;
const h = React.createElement;

const KEY = "local-jgelauff--archimate-export";
const MANUAL_URL =
  "https://github.com/jgelauff/turbo-ea-archimate-export/blob/main/archimate-migration-sync.md";

function ArchimateExportPage() {
  // Turbo EA's own language setting (react-i18next from the host app). The
  // extension has no language picker of its own: it always follows the app.
  const { i18n } = useTranslation();
  const lang = bundleLang((i18n && i18n.language) || appLocale());
  const bundle = BUNDLES[lang] || BUNDLES.en;
  const t = (key) => translate(bundle, key);

  const [busy, setBusy] = React.useState(false);
  const [report, setReport] = React.useState(null);
  const [error, setError] = React.useState(null);
  const [includeArchived, setIncludeArchived] = React.useState(false);
  const [includeDiagrams, setIncludeDiagrams] = React.useState(false);
  const [archimateOnly, setArchimateOnly] = React.useState(false);
  const [looseArchimate, setLooseArchimate] = React.useState(false);
  const [exportProperties, setExportProperties] = React.useState(false);
  const [exportHierarchy, setExportHierarchy] = React.useState(false);
  const [modelName, setModelName] = React.useState("");
  const [includeMetadata, setIncludeMetadata] = React.useState(false);
  const [metadata, setMetadata] = React.useState({});
  const [settingsLoaded, setSettingsLoaded] = React.useState(false);
  const [settingsSaved, setSettingsSaved] = React.useState(false);
  // 0.9.0 (E-V2-01): export a selection (the cards of a chosen diagram, plus
  // the cards reachable via a relation up to N hops) instead of everything.
  const [diagramList, setDiagramList] = React.useState([]);
  const [scopeDiagramId, setScopeDiagramId] = React.useState("");
  const [scopeHops, setScopeHops] = React.useState(0);
  const [scopeOn, setScopeOn] = React.useState(false);

  React.useEffect(() => {
    if (!scopeOn) return;
    let alive = true;
    api
      .get("/diagrams")
      .then((list) => {
        if (!alive) return;
        const rows = Array.isArray(list) ? list : (list && list.items) || [];
        setDiagramList(rows);
        if (rows.length && !scopeDiagramId) setScopeDiagramId(rows[0].id);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [scopeOn]);

  // 0.9.0 (E-06/E-07): the saved model name and metadata values are loaded
  // once, so they are filled in once and not on every export.
  React.useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await api.get("/ext/" + KEY + "/export/settings");
        if (!alive) return;
        if (res && res.model_name) setModelName(res.model_name);
        if (res && res.metadata) setMetadata(res.metadata);
        // 0.9.0: the saved checkboxes and selection settings are defaults for
        // the page; the export itself still sends what is on screen.
        const o = (res && res.options) || {};
        const flag = (k) => o[k] === "1" || o[k] === "true" || o[k] === true;
        if (Object.keys(o).length) {
          if (o.include_archived !== undefined) setIncludeArchived(flag("include_archived"));
          if (o.include_diagrams !== undefined) setIncludeDiagrams(flag("include_diagrams"));
          if (o.diagrams_archimate_only !== undefined) setArchimateOnly(flag("diagrams_archimate_only"));
          if (o.diagrams_loose_archimate !== undefined) setLooseArchimate(flag("diagrams_loose_archimate"));
          if (o.export_properties !== undefined) setExportProperties(flag("export_properties"));
          if (o.export_hierarchy !== undefined) setExportHierarchy(flag("export_hierarchy"));
          if (o.include_metadata !== undefined) setIncludeMetadata(flag("include_metadata"));
          if (o.scope_on !== undefined) setScopeOn(flag("scope_on"));
          if (o.scope_hops !== undefined && o.scope_hops !== "") setScopeHops(String(o.scope_hops));
          if (o.scope_diagram_id) setScopeDiagramId(String(o.scope_diagram_id));
        }
      } catch (e) {
        // no settings yet: empty is fine
      } finally {
        if (alive) setSettingsLoaded(true);
      }
    })();
    return () => { alive = false; };
  }, []);

  const saveSettings = async () => {
    try {
      await api.post("/ext/" + KEY + "/export/settings", {
        model_name: modelName,
        metadata: metadata,
        // 0.9.0: the checkboxes and selection settings are saved with the
        // model name and metadata, so the page comes back as it was left.
        options: {
          include_archived: !!includeArchived,
          include_diagrams: !!includeDiagrams,
          diagrams_archimate_only: !!archimateOnly,
          diagrams_loose_archimate: !!looseArchimate,
          export_properties: !!exportProperties,
          export_hierarchy: !!exportHierarchy,
          include_metadata: !!includeMetadata,
          scope_on: !!scopeOn,
          scope_hops: String(scopeHops === "" ? 0 : scopeHops),
          scope_diagram_id: scopeDiagramId || "",
        },
      });
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 2500);
    } catch (e) {
      setError(e && e.message ? e.message : String(e));
    }
  };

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
      let scopeCardIds = [];
      if (scopeOn && scopeDiagramId) {
        const dg = await api.get("/diagrams/" + scopeDiagramId);
        scopeCardIds = (dg && dg.card_ids) || [];
      }
      const res = await api.post("/ext/" + KEY + "/export/archimate", {
        scope_card_ids: scopeOn ? scopeCardIds : [],
        scope_hops: scopeOn ? Number(scopeHops) || 0 : 0,
        include_archived: includeArchived,
        include_diagrams: includeDiagrams,
        diagrams_archimate_only: archimateOnly,
        diagrams_loose_archimate: looseArchimate,
        export_properties: exportProperties,
        export_hierarchy: exportHierarchy,
        // Every element gets a property with the link to its Turbo EA card;
        // the origin of this page is the base of that link.
        card_link_property: true,
        base_url:
          typeof window !== "undefined" && window.location
            ? window.location.origin
            : "",
        name: modelName,
        lang: lang,
        include_metadata: includeMetadata,
        metadata: includeMetadata ? metadata : {},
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

  // One checkbox row; the diagram-related ones are indented under the
  // "Export diagrams as views" option and disabled while it is off.
  const option = (checked, setChecked, labelKey, indented, disabled) =>
    h(
      mui.FormControlLabel,
      {
        sx: indented ? { ml: 3, alignItems: "flex-start" } : { alignItems: "flex-start" },
        control: h(mui.Checkbox, {
          checked: checked,
          disabled: !!disabled,
          onChange: (e) => setChecked(e.target.checked),
        }),
        label: h(
          mui.Typography,
          { variant: "body2", sx: { pt: 1.2, lineHeight: 1.4 } },
          t(labelKey)
        ),
      }
    );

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
      mui.Typography,
      { variant: "body2", color: "text.secondary", sx: { mb: 2 } },
      h("a", { href: MANUAL_URL, target: "_blank", rel: "noreferrer" }, t("page.manualLink"))
    ),
    // 0.9.0: the model name is the first field of the page, a block of its own
    // and separate from the options below it.
    h(
      mui.Box,
      { sx: { mb: 2, maxWidth: 520 } },
      h(
        mui.TextField,
        {
          size: "small",
          label: t("page.modelName"),
          value: modelName,
          onChange: (e) => setModelName(e.target.value),
          helperText: t("page.modelNameHelp"),
          fullWidth: true,
        }
      )
    ),
    h(
      mui.Box,
      { sx: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 0.5, mb: 1 } },
      option(includeArchived, setIncludeArchived, "page.includeArchived", false, false),
      option(includeDiagrams, setIncludeDiagrams, "page.includeDiagrams", false, false),
      option(archimateOnly, setArchimateOnly, "page.archimateOnly", true, !includeDiagrams),
      option(looseArchimate, setLooseArchimate, "page.looseArchimate", true, !includeDiagrams),
      option(exportProperties, setExportProperties, "page.exportProperties", false, false),
      option(exportHierarchy, setExportHierarchy, "page.exportHierarchy", false, false)
    ),
    h(
      mui.Box,
      { sx: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 0.5, mb: 1 } },
      option(scopeOn, setScopeOn, "page.scope.enable", false, false)
    ),
    scopeOn &&
      h(
        mui.Box,
        { sx: { display: "flex", flexDirection: "column", gap: 1, mb: 2, ml: 3, maxWidth: 520 } },
        h(
          mui.Typography,
          { variant: "body2", color: "text.secondary" },
          t("page.scope.help")
        ),
        h(
          mui.TextField,
          {
            select: true,
            size: "small",
            label: t("page.scope.diagram"),
            value: scopeDiagramId,
            onChange: (e) => setScopeDiagramId(e.target.value),
            fullWidth: true,
          },
          diagramList.map((d) => h(mui.MenuItem, { key: d.id, value: d.id }, d.name))
        ),
        h(
          mui.TextField,
          {
            type: "number",
            size: "small",
            label: t("page.scope.hops"),
            value: scopeHops,
            onChange: (e) => setScopeHops(e.target.value),
            helperText: t("page.scope.hopsHelp"),
            inputProps: { min: 0, max: 5 },
            fullWidth: true,
          }
        )
      ),
    h(
      mui.Box,
      { sx: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 0.5, mb: 1 } },
      option(includeMetadata, setIncludeMetadata, "page.includeMetadata", false, false)
    ),
    includeMetadata &&
      h(
        mui.Box,
        { sx: { display: "flex", flexDirection: "column", gap: 1, mb: 2, ml: 3, maxWidth: 520 } },
        ["subject", "description", "publisher", "coverage", "relation", "rights"].map((key) =>
          h(
            mui.TextField,
            {
              key: key,
              size: "small",
              label: t("page.metadata." + key),
              value: metadata[key] || "",
              onChange: (e) => setMetadata((prev) => ({ ...prev, [key]: e.target.value })),
              fullWidth: true,
            }
          )
        )
      ),
    h(
      mui.Box,
      { sx: { display: "flex", alignItems: "center", gap: 1.5, mb: 2 } },
      h(
        mui.Button,
        { size: "small", variant: "outlined", onClick: saveSettings },
        t("page.saveSettings")
      ),
      settingsSaved &&
        h(mui.Typography, { variant: "body2", color: "success.main" }, t("page.settingsSaved"))
    ),
    h(
      mui.Box,
      { sx: { mt: 2 } },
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
          (report.invalid_relationships
            ? " · " + t("report.invalidRelationships") + ": " +
              report.invalid_relationships.count +
              (report.invalid_relationships.replaced
                ? " (" + t("report.asAssociation") + ": " +
                  report.invalid_relationships.replaced + ")"
                : "") +
              (report.invalid_relationships.skipped
                ? " (" + t("report.hierarchySkipped") + ": " +
                  report.invalid_relationships.skipped + ")"
                : "")
            : "") +
          (report.hierarchy
            ? " · " + t("report.hierarchy") + ": " + report.hierarchy.relationships +
              (report.hierarchy.skipped
                ? " (" + t("report.hierarchySkipped") + ": " + report.hierarchy.skipped + ")"
                : "") +
              (report.hierarchy.level_mismatch
                ? " · " + t("report.levelMismatch") + ": " + report.hierarchy.level_mismatch
                : "")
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
            : "") +
          (report.scope
            ? " · " + t("report.scope") + ": " + report.scope.cards_selected + "/" +
              report.scope.cards_total + " " + t("report.scopeCards") +
              " (" + t("report.scopeLeftOut") + ": " + report.scope.cards_left_out +
              " " + t("report.scopeCards") + ", " + report.scope.relations_left_out +
              " " + t("report.scopeRelations") + ")"
            : "")
      )
  );
}

// Menu label: follows the app language; the extension has no language picker
// of its own.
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
      navGroup: "admin",
      component: ArchimateExportPage,
    },
  ],
});
