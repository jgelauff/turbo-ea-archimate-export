# Changelog

## [0.9.2] - 2026-12-31

### Changed
- Version number follows the ArchiMate® Import extension 0.9.2 (the shared
  manual and the `tea-export-version` written into exports). No functional
  change in the export itself; see the import changelog for the 0.9.2 fixes
  (deleting diagrams from the import log, view nodes linked to their cards for
  files from another tool, element name as node label).

## [0.9.1] - 2026-12-31

### Changed
- **Model name at the top of the page**, as a block of its own and separate from the options and the metadata fields.
- **Save settings now saves the whole page**: the model name, the metadata values and every checkbox (archived, diagrams as views, only ArchiMate notation, loose ArchiMate shapes, card fields as properties, hierarchy, metadata). The saved values are loaded as defaults when the page opens; a saved setting is never applied behind your back — the export still sends exactly what is on screen. A short "Saved" confirmation shows next to the button.
- Text field for the model name no longer sits inside the metadata block.

## [0.9.0] - 2026-12-31

Version 0.9.0 is the stepping stone to the first 1.0: the ArchiMate® exports of this
extension and the ArchiMate® Import extension now use the same property-key scheme
and the same version number.

### Changed
- **Property definitions carry the key in their `<name>` (E-01, R-01).** Since Archi
  renumbers `propertyDefinitionRef` on every round-trip, the definition `identifier`
  is now a short local id (`propid-1`, `propid-2`, …) and the key sits as a bracketed
  token in the human-readable name, e.g. `Turbo EA card type [tea-card-type]` or
  `Turbo EA attr: Hosting Type [tea-attr-hostingType]`; the label also goes in
  `<documentation>`. A file re-exported by Archi keeps that name, so the keys survive.
  Files from 0.6.0–0.8.3 read by the 0.9.0 import are still recognised by the old ref.
- **Model name (E-07)**, saved as an extension setting (`GET/POST /export/settings`):
  the name goes in `<name>` and the download is named `<slug>-<yyyy-mm-dd>.xml`.
- **`xml:lang` (E-09)** on names, documentation and values, from the UI language.

### Added
- **Model metadata (E-06)**, behind the *Include model metadata* checkbox:
  a `<metadata>` block with derived fields (title, contributor, date, identifier,
  source, language, type, format) plus the configurable subject, description,
  publisher, coverage, relation and rights (saved as settings).
- **Page links (E-10)**: the page links to the manual and the README.

### Fixed
- `ctx.get_setting` / `ctx.set_setting` are awaited (they are async in the SDK).

## [0.8.3] - 2026-12-30

### Fixed
- An export with "Export diagrams as views" on but no diagram views to write (no diagrams in the repository, a diagram whose XML has no readable page, or every diagram skipped by "Only diagrams in ArchiMate® notation") no longer writes an empty `<views><diagrams/></views>`. The exchange XSD requires at least one `<view>` in `<diagrams>` (`minOccurs="1"`), so Archi refused such a file with *The content of element 'diagrams' is not complete. One of '{…:view}' is expected.* The `<views>` wrapper is now only written when at least one view was built; otherwise the file is identical to an export with diagrams off. Files that do contain views are unchanged.

## [0.8.2] - 2026-12-29

- **Selection export (E-V2-01)**: export only the cards of a chosen diagram (plus, optionally, the cards reachable via a relation up to N hops) instead of the whole repository; the report shows what was selected and what was left out.

### Changed
- The relationship matrix rows in `archimate_matrix.py` are wrapped over two string literals when a row is longer than the 400-character line limit the Turbo EA community repository applies to submitted source. The matrix itself is unchanged (the rows are concatenated exactly as before), so the export output is identical.
- The bundle in `dist/` is re-packed from the committed source, so the community-repository submission (0.8.2) and this release carry the same file.

## [0.8.1] - 2026-12-29

### Changed
- The menu entry moved from the Reports group to the Admin section of the user menu (`navGroup: "admin"`), so the export sits in the same place as the ArchiMate® Import extension. The page and its permission are unchanged; a user without the export permission now sees no menu entry at all, as with the import.

## [0.8.0] - 2026-12-28

### Added
- Every relationship is checked against the ArchiMate® relationship matrix (the same table Archi's model checker uses: `archimate_matrix.py`, from Archi's `relationships.xml` version 3.2) before it is written. When the metamodel's relationship is not allowed between the ArchiMate® element types the two cards map to — for example a Serving from an Application Component to a Value Stream (a BusinessContext with the `valueStream` subtype), an Assignment from a Business Actor to a Value Stream, a Realization from a Business Process to a Business Process (a BusinessContext with the `process` subtype), or a Serving from an Artifact to an Application Component (an ITComponent with the `aiModel` subtype, where the relation type's `archimate_inverse` turns the Serving around) — the relationship is written as **Association** instead. Association is allowed between every pair of elements, so the file passes Archi's validator. The relationship keeps its identifier, name and properties, so nothing is lost. The report gets an `invalid_relationships` block (`count`, `replaced`, `skipped`, `detail` per original relationship and element types) and the page shows the total as "Invalid relationships (written as Association)".
- The card hierarchy export (`export_hierarchy`) checks its Aggregation/Composition against the same matrix. A link whose Aggregation is not allowed between the two element types (most often an Organization with a region subtype: a Business Actor to a Location) is skipped and counted in `hierarchy.skipped_detail.invalid_relationship`, not turned into an Association. Before, it was written and Archi reported an *Illegal relation*.

## [0.7.2] - 2026-12-28

### Fixed
- `<propertyDefinitions>` is written before `<views>` instead of after it. The exchange XSD fixes the child order of `<model>` (properties, metadata, elements, relationships, organizations, propertyDefinitions; the diagram extension appends views). With both "Export diagrams as views" and "Export card fields as properties" on, Archi refused the file with *Invalid content was found starting with element 'propertyDefinitions'. No child element is expected at this point.* Files without views were unaffected.

### Changed
- The option label on the export page no longer says "(for re-import)" (Dutch: "voor herimport"); it now reads "Export card fields as properties" in every language bundle.

## [0.7.0] - 2026-12-28

### Added
- Optional **Export card fields as properties (for re-import)** (`export_properties`, off by default). Every exported element carries, besides the card link, the properties needed to rebuild the card from the file: `tea-card-type`, `tea-subtype`, `tea-status`, `tea-alias`, `tea-parent`, `tea-parent-label`, the five lifecycle dates (`tea-lifecycle-plan` … `tea-lifecycle-endOfLife`), every non-derived card field as `tea-attr-<field key>` (single select and text as string, number/percentage as number, cost as currency, boolean as boolean, date as date, multiple select as repeated `<value>`), tags as `tea-tag` and stakeholder roles as `tea-stakeholder` (`<email>=<role>`). Every relationship carries `tea-relation-type`, its own attributes as `tea-rel-attr-<field key>` and its lifecycle dates as `tea-rel-lifecycle-<phase>`. The model carries `tea-export-version` (the extension version). All definitions are declared once in `<propertyDefinitions>` with prefix `tea-`. The derived read-only fields (`hierarchyLevel`, `capabilityLevel`) are left out: Turbo EA recomputes them from the parent link.
- Optional **Export the card hierarchy as aggregation relationships** (`export_hierarchy`, off by default). The card hierarchy (`parent_id`) becomes ArchiMate Aggregation relationships from parent to child — Composition for a WorkPackage parent — ordered root to leaf on (hierarchyLevel, name) and named after `parent_label`. A pair that closes a parent cycle is skipped, as is a pair that already has an Aggregation/Composition from the relations and a pair that involves a Grouping element (TechCategory, Platform). The report adds a `hierarchy` block: written links, skipped links with their reasons, and the number of cards whose stored `hierarchyLevel` disagrees with the depth of their parent chain.
- Both options are checkboxes on the export page; the report shows the hierarchy links and mismatches. The plain export is unchanged.


## [0.6.5] - 2026-12-27

### Changed
- The name ArchiMate® is written with the registered-trademark sign in the page texts, the listing text and the documents; the README has a trademark notice (ArchiMate® is a registered trademark of The Open Group. The ArchiMate® modeling language is a standard of The Open Group.).
- The permission description reads "Export the repository to ArchiMate® Exchange".

## [0.6.4] - 2026-12-27

### Changed
- Diagram XML is parsed through an expat parser that refuses any DOCTYPE/entity declaration and never expands parameter entities, so a crafted diagram cannot expand entities or reference external resources when the export runs (the earlier string check in 0.6.3 also satisfies CodeQL's xml-bomb query only for one of the two calls; this replaces it). Diagram payloads without a DTD behave exactly as before.


## [0.6.3] - 2026-12-27

### Changed
- Diagram XML is parsed with a guard: a DOCTYPE/ENTITY declaration in a diagram payload is refused (the page simply shows no views for it), so a crafted diagram cannot expand entities or reference external resources when the export runs.


## [0.6.2] - 2026-12-27

### Changed
- README is now a user guide: what the page offers, how diagrams become views, the link back to the card. The technical/developer notes moved to `DEVELOPING.md`.


## [0.6.1] - 2026-12-27

### Changed
- The language picker on the page is gone: the extension always follows Turbo EA's own language setting.
- Text bundles for all built-in Turbo EA locales (de, fr, es, it, pt, zh, ru, da, ar) and the community languages Dutch (nl) and Swedish (sv); every bundle has the same keys, fallback is English.
- The export options are stacked under each other; the two diagram options are indented under "Export diagrams as views" and disabled while that is off.
- The wording of the loose-shapes option: "Create ArchiMate® elements in the export for ArchiMate® shapes in diagrams without a link to Turbo EA cards".

### Removed
- The page-level language selector and its strings (`language.*`).


## [0.6.0] - 2026-12-27

### Added
- Every exported element carries a property with the link to its card in Turbo EA: `propertyDefinitions` gains `prop-turboea-card` ("Turbo EA card", type string) and each `<element>` gets `<properties><property propertyDefinitionRef="prop-turboea-card"><value>https://<turbo-ea-host>/cards/<card-id></value></property></properties>`. The base URL is the origin the extension page is loaded from (`window.location.origin`), sent by the frontend as `base_url`; without it the value is the relative path `/cards/<card-id>`. Synthetic elements for loose ArchiMate® stencils have no card and therefore no card link.


## [0.5.1] - 2026-12-27

### Added
- Optional "ArchiMate® shapes without a card as elements". With "Export diagrams as views" on, a draw.io ArchiMate® stencil that has no Turbo EA card behind it (for example the Product / Collaboration boxes in the GPP Woo diagram) becomes a real element of the model instead of a plain Container node: the element type is read from the stencil (`shape=mxgraph.archimate4.element;appType=…;archiDomain=…`, also the ArchiMate® 3 stencil names), a synthetic `shape-…` identifier is added to `<elements>`, and the view node gets an `elementRef` to it. Off by default, so the standard export is unchanged.
- The report counts the loose ArchiMate® shapes that became elements (`views.loose_archimate`).


## [0.5.0] - 2026-12-27

### Added
- Optional "Export diagrams as views": the Turbo EA DrawIO diagrams are added to the exchange file as ArchiMate® views (`<views><diagrams>`). Card cells become `Element` nodes with an `elementRef` to the exported element, relation lines become `Relationship` connections with a `relationshipRef` (or a loose `Line` with its label when the drawn line does not match an exported relation), and free shapes become named `Container` nodes. Multi-page diagrams yield one view per page.
- Second option "Only diagrams in ArchiMate® notation" (only diagrams whose `notation` is `archimate`).

### Changed
- The diagram payloads are fetched by the frontend with the signed-in user's session (`GET /diagrams` and `GET /diagrams/{id}`), because the SDK has no diagrams bridge (no `core.diagrams.read` grant).
- Report shows the view counts (views, nodes, connections, loose lines).

## [0.4.0] - 2026-12-26

### Added
- Logo: three stacked layer bars in the ArchiMate® colours (business, application, technology) with a purple motivation accent and an export arrow.

## [0.3.0] - 2026-12-26

### Changed
- The extension is shown as "ArchiMate® Export"; the page title follows the same name.
- Vendor set to Jos Gelauff.

## [0.2.0] - 2026-12-26

### Added
- Dutch translation in `frontend/nl.js`, English as the source language in `frontend/en.js`, and `frontend/i18n.js` with the bundles and helpers.

### Changed
- The UI follows Turbo EA's own language setting through `useTranslation()`, with a language picker on the page to override it.

## [0.1.0] - 2026-12-26

### Added
- Export of cards and relations to the ArchiMate® Exchange File Format.
