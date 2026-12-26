# ArchiMate Export (Turbo EA extension)

Self-built Turbo EA extension (`local-` key) that exports the repository to the
ArchiMate Exchange File Format (XML). Shown in Turbo EA as **ArchiMate Export**.

## Files

- `extension.json` — manifest (key, capabilities, grants, permissions, entrypoints)
- `backend/` — Python package `turbo_ext_local_archimate_export` with the
  FastAPI router and the XML builder
- `frontend/entry.js` — UI page with a download button (React/MUI from
  `window.TurboEA.sdk`)
- `frontend/i18n.js` — translation bundles and helpers
- `frontend/en.js` — English strings (source language)
- `frontend/nl.js` — Dutch strings
- `wheels/` — the built `py3-none-any` wheel lands here
- `dist/` — the signed bundle (`.teax`)
- `CHANGELOG.md` — release notes for Turbo EA

## Languages

The extension's own texts are English. `frontend/nl.js` holds the Dutch
strings. The UI follows Turbo EA's own language setting through
`useTranslation()` (react-i18next from the host app: `i18n.language`, e.g.
`en`, `nl`, `de`). The page also has its own language picker ("Application
language" or an explicit language) so a user can override the app language
for this page without changing the workspace setting. The fallback for an
unknown language is English.

## Architecture (after source-code research)

The SDK bridge `ctx.data.get_card_types()` / `get_relation_types()` does **not**
return the ArchiMate mapping: `data_service._card_type_to_dict()` has no
`archimate_element` and `_relation_type_to_dict()` has no
`archimate_relationship` / `archimate_inverse`. The core endpoints
`GET /api/v1/metamodel/types` and `/api/v1/metamodel/relation-types` do
(`metamodel._serialize_type` / `_serialize_relation_type`).

Therefore:

1. The UI fetches `/metamodel/types` and `/metamodel/relation-types` with the
   `api` client (the user's session, so allowed) and POSTs them to the
   extension route.
2. The extension reads cards and relations through `ctx.data` (grant
   `core.cards.read`) and builds the XML.

The mapping values are **kebab-case ids** from the ArchiMate 4 library
(`services/archimate.py`), for example `application-component`, `serving`,
`association-directed`. The exchange format uses CamelCase `xsi:type` names;
`_camel()` translates that, and `association-directed` → `Association`.

Fields in the metamodel:

- card type: `archimate_element` (kebab id or `null`);
- subtype: `subtypes[i].archimate_element` (wins over the card type);
- relation type: `archimate_relationship` + `archimate_inverse` (bool: the
  ArchiMate source is the relation's target).

## Publisher name (required for this key)

The extension key is `local-jgelauff--archimate-export`: the shape
`local-<publisher>--<name>` is reserved for a **named** publisher. Such a bundle
only installs when the operator also lists the key by name:

```
EXTENSION_LOCAL_PUBLIC_KEYS=jgelauff=<public key>
```

An unnamed entry (just the key) trusts only plain `local-<name>` extensions and
refuses this bundle. Signing keys are kept locally and are not part of this
repository.

## Build and install

1. **Key pair** (once) with `scripts/extension-tools/teax.py` from the
   Turbo EA repository. Put the public key in `EXTENSION_LOCAL_PUBLIC_KEYS` on
   the Turbo EA server and restart the backend (use `docker compose up -d
   backend`; `restart` does not reload `.env`).
2. **Lint**: `python scripts/extension-tools/teax.py lint .`
3. **Wheel**: `pip wheel --no-deps -w wheels ./backend`
4. **Pack and sign**: `python scripts/extension-tools/teax.py pack . --key-file signing.key --out dist/local-jgelauff--archimate-export-0.3.0.teax`
5. **Upload**: Admin → Extensions → Installed → Install from file… (or POST
   `/api/v1/admin/extensions/install`), then apply, then restart the backend.
6. **Grant the permission** `ext.local-jgelauff--archimate-export.export` to the
   roles that may export (Admin → Users & Roles).

## Still to check

- **Schema**: Archi reads ArchiMate 3.x; Turbo EA maps to ArchiMate 4. Test
  with a small model in Archi whether the newer schemaLocation is needed.
