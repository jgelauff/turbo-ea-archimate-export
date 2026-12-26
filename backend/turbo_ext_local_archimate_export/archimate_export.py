"""Exports the Turbo EA repository to the ArchiMate Exchange File Format.

Only ``app.services.extensions.sdk`` is imported; everything else is the
standard library.

Important: the SDK bridge ``ctx.data.get_card_types()`` / ``get_relation_types()``
does NOT return the ArchiMate mapping (``data_service._card_type_to_dict`` has
no ``archimate_element``). The mapping therefore comes from the core endpoints
``/api/v1/metamodel/types`` and ``/api/v1/metamodel/relation-types``, which the
frontend fetches with the ``api`` client and posts along as the request body.
"""
from __future__ import annotations

import uuid
import xml.etree.ElementTree as ET
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.services.extensions.sdk import (
    ExtensionContext,
    ExtensionJob,
    ExtensionMigration,
    get_current_user,
    require_permission,
)

KEY = "local-jgelauff--archimate-export"
EXPORT = f"ext.{KEY}.export"

ARCHIMATE_NS = "http://www.opengroup.org/xsd/archimate/3.0/"
XSI_NS = "http://www.w3.org/2001/XMLSchema-instance"
SCHEMA_LOCATION = (
    "http://www.opengroup.org/xsd/archimate/3.0/ "
    "https://www.opengroup.org/xsd/archimate/3.1/archimate3_Model.xsd"
)

ET.register_namespace("xsi", XSI_NS)

router = APIRouter()
_state: dict[str, Any] = {"ctx": None}


def _ctx() -> ExtensionContext:
    ctx = _state.get("ctx")
    if ctx is None:
        raise HTTPException(status_code=503, detail="Extension has not started yet")
    return ctx


# --- helpers --------------------------------------------------------------

def _attr(obj: Any, *names: str) -> Any:
    """Read a field of a dataclass, object or dict, trying several names."""
    for name in names:
        if isinstance(obj, dict) and name in obj:
            return obj[name]
        if hasattr(obj, name):
            return getattr(obj, name)
    return None


def _camel(kebab: str | None) -> str | None:
    """'application-component' -> 'ApplicationComponent'; 'association-directed' -> 'Association'.

    The values in the metamodel are kebab-case ids from the ArchiMate 4 library
    (``services/archimate.py``); the exchange format uses CamelCase ``xsi:type``
    names. The directed variant ``association-directed`` falls under
    ``Association`` in the exchange format.
    """
    if not kebab:
        return None
    value = str(kebab).strip()
    if value == "association-directed":
        return "Association"
    parts = [p for p in value.replace("_", "-").split("-") if p]
    if not parts:
        return None
    return "".join(p[0].upper() + p[1:] for p in parts)


def _type_element(t: dict[str, Any], subtype: str | None) -> str | None:
    """The ArchiMate element for a card type, with the subtype mapping first."""
    if subtype:
        for st in t.get("subtypes") or []:
            if isinstance(st, dict) and st.get("key") == subtype:
                if st.get("archimate_element"):
                    return _camel(st["archimate_element"])
                break
    return _camel(t.get("archimate_element"))


def _rel_relationship(r: dict[str, Any]) -> tuple[str | None, bool]:
    """(ArchiMate relationship, invert?) for a relation type."""
    return (
        _camel(r.get("archimate_relationship")),
        bool(r.get("archimate_inverse", False)),
    )


async def _all_cards(ctx: ExtensionContext, include_archived: bool) -> list[Any]:
    """All cards, fetched page by page (max 500 per page)."""
    cards: list[Any] = []
    page = 1
    page_size = 500
    while True:
        res = await ctx.data.search_cards(
            include_archived=include_archived, page=page, page_size=page_size
        )
        items = list(_attr(res, "items", "results", "cards", "data") or [])
        cards.extend(items)
        total = _attr(res, "total")
        if len(items) < page_size:
            break
        if total is not None and len(cards) >= total:
            break
        page += 1
        if page > 1000:  # safety net
            break
    return cards


async def _all_relations(ctx: ExtensionContext, card_ids: list[str]) -> list[Any]:
    """All relations of the given cards, in batches of 500 (the SDK limit)."""
    out: dict[str, Any] = {}
    for start in range(0, len(card_ids), 500):
        batch = card_ids[start : start + 500]
        for rel in await ctx.data.get_relations_for(batch):
            rid = _attr(rel, "id")
            if rid is not None:
                out[str(rid)] = rel
    return list(out.values())


# --- XML building ---------------------------------------------------------

def build_model(
    *,
    name: str,
    cards: list[Any],
    relations: list[Any],
    card_types: dict[str, dict[str, Any]],
    relation_types: dict[str, dict[str, Any]],
) -> tuple[str, dict[str, Any]]:
    """Build the XML. Returns (xml, report); the report counts and reports gaps."""
    model = ET.Element(
        "model",
        {
            "xmlns": ARCHIMATE_NS,
            f"{{{XSI_NS}}}schemaLocation": SCHEMA_LOCATION,
            "identifier": f"tea-{uuid.uuid4()}",
        },
    )
    ET.SubElement(model, "name").text = name or "Turbo EA export"

    elements = ET.SubElement(model, "elements")
    exported: set[str] = set()
    unmapped_types: set[str] = set()
    for card in cards:
        ctype = _attr(card, "type") or ""
        subtype = _attr(card, "subtype")
        type_name = _type_element(card_types.get(ctype, {}), subtype)
        if type_name is None:
            unmapped_types.add(ctype)
            continue
        card_id = str(_attr(card, "id"))
        el = ET.SubElement(
            elements,
            "element",
            {"identifier": f"id-{card_id}", f"{{{XSI_NS}}}type": type_name},
        )
        ET.SubElement(el, "name").text = str(_attr(card, "name") or "")
        if _attr(card, "description"):
            ET.SubElement(el, "documentation").text = str(_attr(card, "description"))
        exported.add(card_id)

    rels = ET.SubElement(model, "relationships")
    unmapped_relations: set[str] = set()
    count_rels = 0
    for rel in relations:
        rtype = _attr(rel, "type") or ""
        rel_name, inverse = _rel_relationship(relation_types.get(rtype, {}))
        source = str(_attr(rel, "source_id", "source", "from_id", "from") or "")
        target = str(_attr(rel, "target_id", "target", "to_id", "to") or "")
        if rel_name is None:
            unmapped_relations.add(rtype)
            continue
        if source not in exported or target not in exported:
            continue  # card not exported (e.g. hidden type or archived)
        if inverse:
            source, target = target, source
        rel_el = ET.SubElement(
            rels,
            "relationship",
            {
                "identifier": f"rel-{_attr(rel, 'id')}",
                "source": f"id-{source}",
                "target": f"id-{target}",
                f"{{{XSI_NS}}}type": rel_name,
            },
        )
        ET.SubElement(rel_el, "name").text = str(_attr(rel, "description") or "")
        count_rels += 1

    xml = ET.tostring(model, encoding="unicode")
    xml = '<?xml version="1.0" encoding="UTF-8"?>\n' + xml
    report = {
        "elements": len(exported),
        "relationships": count_rels,
        "skipped_cards": len(cards) - len(exported),
        "unmapped_card_types": sorted(unmapped_types),
        "unmapped_relation_types": sorted(unmapped_relations),
    }
    return xml, report


# --- routes ---------------------------------------------------------------

class ExportRequest(BaseModel):
    include_archived: bool = False
    name: str = "Turbo EA repository"
    card_types: list[dict[str, Any]] = []
    relation_types: list[dict[str, Any]] = []


@router.post("/export/archimate")
async def export_archimate(
    body: ExportRequest,
    dependencies=[Depends(require_permission(EXPORT))],
) -> dict[str, Any]:
    """Build the model and return XML plus a report as JSON.

    The frontend sends the metamodel answers from ``/metamodel/types`` and
    ``/metamodel/relation-types`` along: the SDK bridge does not return the
    ArchiMate mapping.
    """
    ctx = _ctx()
    card_types = {str(t.get("key")): t for t in body.card_types if t.get("key")}
    relation_types = {str(t.get("key")): t for t in body.relation_types if t.get("key")}

    cards = await _all_cards(ctx, body.include_archived)
    ids = [str(_attr(c, "id")) for c in cards if _attr(c, "id") is not None]
    relations = await _all_relations(ctx, ids)

    xml, report = build_model(
        name=body.name,
        cards=cards,
        relations=relations,
        card_types=card_types,
        relation_types=relation_types,
    )
    return {
        "filename": "turbo-ea-archimate-exchange.xml",
        "xml": xml,
        "report": report,
    }


@router.get("/export/archimate/status")
async def export_status(
    dependencies=[Depends(require_permission(EXPORT))],
) -> dict[str, Any]:
    """Small check: has the extension started and is there a context?"""
    ctx = _state.get("ctx")
    return {"started": ctx is not None, "key": getattr(ctx, "key", None)}


# --- extension object -----------------------------------------------------

class ArchimateExportExtension:
    key = KEY
    sdk_version = "1.23"

    def get_router(self) -> APIRouter:
        return router

    def get_permissions(self) -> dict[str, str]:
        return {EXPORT: "Export the repository to ArchiMate Exchange"}

    def get_migrations(self) -> list[ExtensionMigration]:
        return []

    def get_jobs(self) -> list[ExtensionJob]:
        return []

    async def on_startup(self, ctx: ExtensionContext) -> None:
        _state["ctx"] = ctx


extension = ArchimateExportExtension()
