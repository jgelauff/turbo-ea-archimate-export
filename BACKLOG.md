# Backlog — remarks on the ArchiMate® Export extension

Working list of remarks, to be handled together in a next release. Newest remark
at the bottom of its section. Each entry has an id, so it can be referred to in a
commit or a changelog line.

Status: `open` · `in progress` · `done` (move the line to "Done" with the
version that fixed it).

## Round-trip through another tool (Archi, BiZZdesign, …)

Goal: an export that is opened in another ArchiMate® tool, edited there and
exported again must survive the trip back into Turbo EA: the `tea-*` property
keys must still be found, so that card fields, status, alias, tags,
stakeholders, lifecycle, parent and relation type are updated rather than
silently ignored.

| id | date | type | remark | status |
|---|---|---|---|---|
| E-01 | 2026-12-30 | gap | **The property keys do not survive a re-export by another tool.** The exchange XSD binds a `<property>` to its definition only through `propertyDefinitionRef` → `propertyDefinition/@identifier` (`xs:ID`, free: the standard says nothing about its form), and the human meaning sits in `<name>`. Archi (the reference implementation) renumbers every definition on export (`propid-1`, `propid-2`, …) and writes the *name* it read on import; our export puts the readable label there ("Turbo EA card type", "Hosting Type") and the key in `identifier`. After an Archi round-trip the file therefore has neither `tea-card-type` nor `tea-attr-hostingType` as a `propertyDefinitionRef`, and the import falls back to "plain export": no field, status, alias, tag, stakeholder, lifecycle, parent or relation-type change is picked up. Proposal: write the **canonical key in `<name>`** and the readable label in `<documentation>` of the definition (`NamedReferenceableType` allows documentation); keep `identifier` = the key (a Turbo EA → Turbo EA round-trip without another tool keeps working as now, and `doc` is only a bonus there). Trade-off: Archi's Properties panel then shows `tea-attr-hostingType` instead of "Hosting Type". Alternatives: (a) key in name and a friendly prefix ("Turbo EA attr: Hosting Type [tea-attr-hostingType]"), (b) leave the file as it is and let the import resolve via the *display* name (needs a fixed vocabulary plus the metamodel field labels — see import R-01), (c) do both: key in name here, and the name→key map in the import as a fallback for files already exported with the old scheme. | open |
| E-02 | 2026-12-30 | wish | Make the definition names unique over the whole model. A name-based lookup after a re-export (E-01 / import R-01) needs one name per definition: Archi builds `name → propid-…` and drops a duplicate. Today two card types may carry the same field label (e.g. `frequency` is "Frequency" on Interface and "Execution Frequency" on BusinessProcess — they differ now, but nothing enforces it) and `tea-tag`/`tea-stakeholder` are single definitions, so this mostly holds; add a check that no two definitions share a `<name>`, appending the field key when the label is already taken. | open |
| E-03 | 2026-12-30 | wish | Round-trip fixture and check: script that takes an export, applies what another tool does to it (renumber `propertyDefinition` identifiers to `propid-N`, copy `identifier` to `<name>`, put `xml:lang` on every `<value>`, drop `<documentation>` of the definitions and the labels), and asserts that the import preview of the result still recognises every `tea-…` property, reports every card as unchanged, and picks up an edited field, status, tag, stakeholder, parent and relation type. Can live in `DEVELOPING.md` next to the existing save-payload harnesses (`scratch-views/`). | open |
| E-04 | 2026-12-30 | question | Views do not survive a round-trip either (the import ignores `<views>`, and Turbo EA diagrams are not rebuilt from an exchange file). Out of scope for the property round-trip, but record the decision: either "views are export-only" in the README, or a separate backlog item to import ArchiMate® views as Turbo EA diagrams (needs draw.io generation and card linking by `elementRef`). | open |
