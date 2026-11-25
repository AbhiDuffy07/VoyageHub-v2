"""Build one plan draft for real, without the server or a sign-in token.

    .venv\\Scripts\\python -m scripts.plan_once jaipur --days 2 --interests history,food
    (also --pace relaxed|standard|packed; standard is the default)

Reads AI keys from backend/.env (GROQ_API_KEY, GEMINI_API_KEY, OPENROUTER_API_KEY; all
optional). With none set, the rules path builds the plan. Fetches the real catalogue. Prints
the plan and which path answered (groq / gemini / openrouter / rules). Never prints a key or
the prompt. Exit code: 0 plan printed, 1 the planner refused or failed, 2 bad arguments.
"""

import argparse
import logging
import sys
from typing import TextIO

from pydantic import ValidationError

from app.adapters.catalogue import CatalogueClient
from app.ai.client import AiClient, providers_from
from app.errors import ApiError
from app.planner.schemas import DayCostSide, PlanDraft, PlanDraftRequest
from app.planner.service import CatalogueSource, JsonGenerator, PlannerService
from app.settings import Settings

_ZERO_DECIMAL_CURRENCIES = {"JPY", "KRW", "VND", "CLP", "ISK", "UGX"}
_REASONS = {
    "no_providers": "no AI key set",
    "all_failed": "every AI provider failed",
    "ai_invalid": "the AI's plan failed the checks",
}


def _parse(argv: list[str] | None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="python -m scripts.plan_once")
    parser.add_argument("city", help="catalogue slug, e.g. jaipur")
    parser.add_argument("--days", type=int, default=2)
    parser.add_argument("--pace", default="standard", help="relaxed, standard or packed")
    parser.add_argument("--interests", default="", help="comma-separated, e.g. history,food")
    return parser.parse_args(argv)


def _money(side: DayCostSide) -> str:
    places = 0 if side.currency in _ZERO_DECIMAL_CURRENCIES else 2
    scale = 10**places
    low, high = side.low_minor / scale, side.high_minor / scale
    text = f"{side.currency} {low:,.{places}f}-{high:,.{places}f}"
    return text if side.complete else f"{text} (not complete)"


def _print_draft(draft: PlanDraft, out: TextIO) -> None:
    generated = draft.generated_by
    answered = generated.provider
    if generated.fallback_reason:
        answered += f" ({_REASONS.get(generated.fallback_reason, generated.fallback_reason)})"
    print(f"{draft.city.title}: {len(draft.days)} day(s)", file=out)
    print(f"Answered by: {answered}", file=out)
    for day in draft.days:
        print(
            f"\nDay {day.day}: {day.title}" + (" [AI title]" if day.title_from_ai else ""), file=out
        )
        for block in day.blocks:
            walk = f", {block.walk_km} km on foot" if block.walk_km is not None else ""
            print(f"  [{block.slot}] {block.title} ({block.minutes} min{walk})", file=out)
            if block.note:
                print(f"    AI note: {block.note}", file=out)
            for stop in block.stops:
                print(f"    - {stop.name} ({stop.minutes_min}-{stop.minutes_max} min)", file=out)
        if day.cost is None:
            if not day.free_day:
                print("  Cost: not available", file=out)
        else:
            for who, side in (("foreigner", day.cost.foreigner), ("resident", day.cost.resident)):
                shown = _money(side) if side else "not available"
                print(f"  Cost ({who}, estimate): {shown}", file=out)
    print(f"\n{draft.disclaimer}", file=out)
    print("Photo credits:", file=out)
    for credit in draft.credits:
        print(f"  {credit.attribution}", file=out)


def main(
    argv: list[str] | None = None,
    *,
    settings: Settings | None = None,
    catalogue: CatalogueSource | None = None,
    ai: JsonGenerator | None = None,
    ai_models: str | None = None,
    out: TextIO | None = None,
) -> int:
    out = out or sys.stdout
    args = _parse(argv)
    interests = [i.strip() for i in args.interests.split(",") if i.strip()]
    try:
        request = PlanDraftRequest(
            city=args.city, days=args.days, pace=args.pace, interests=interests
        )
    except ValidationError as exc:
        fields = sorted({".".join(str(p) for p in e["loc"]) for e in exc.errors()})
        print(f"Bad arguments: {', '.join(fields)}", file=out)
        return 2

    settings = settings or Settings()
    owned = []
    if catalogue is None:
        catalogue = CatalogueClient(settings.catalogue_base_url)
        owned.append(catalogue)
    if ai is None:
        providers = providers_from(settings.ai_models, settings.ai_keys())
        ai = AiClient(providers, timeout=settings.ai_timeout_seconds)
        owned.append(ai)
    planner = PlannerService(catalogue, ai, ai_models=ai_models or settings.ai_models)
    try:
        draft = planner.draft(request)
    except ApiError as exc:
        print(f"Failed: {exc.code}: {exc.message}", file=out)
        return 1
    finally:
        for thing in owned:
            thing.close()
    _print_draft(draft, out)
    return 0


if __name__ == "__main__":
    logging.basicConfig(level=logging.WARNING, format="%(levelname)s %(name)s: %(message)s")
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")  # catalogue text has arrows the console may lack
    sys.exit(main())
