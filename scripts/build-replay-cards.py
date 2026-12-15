"""Refresh /connect from the connector's read tools. Never runs in the browser or CI.

Use the statsplus-mcp venv and local read credentials from its README. The December 15
captures used dcbb77efa3fc95ada915153d6ebdeca41a856039. Check the accompanying
recorded answers and sample sizes before committing a new capture. The original
Cade/Charlotte matchupCardSnapshot.json is kept as recorded on October 20.
"""

import asyncio
import json
import re
import subprocess
from datetime import date
from pathlib import Path

from statsplus_mcp.api import Settings, StatsPlusAPI
from statsplus_mcp.auth_local import FirebaseTokenProvider
from statsplus_mcp.ops.access import watch_account
from statsplus_mcp.ops.cache import SharedCache
from statsplus_mcp.ops.limits import caller_uid
from statsplus_mcp.server import build_card
from statsplus_mcp.tools import (
    backtest,
    game_logs,
    injuries,
    matchup,
    on_off,
    rotation,
    slate,
)

ROOT = Path(__file__).resolve().parents[1]
SEASON = "2025-26"
DATE = "2026-04-10"


async def capture(api):
    cache = SharedCache()
    watch_account(cache.access, caller_uid())

    async def logs(player, *, row=None, **filters):
        return await game_logs.run(
            api,
            player=player,
            season=SEASON,
            last_n=None,
            today=date.today,
            vs=[game_logs.VsFilter(row=row, ranks=[21, 30])] if row else None,
            date=DATE if row else None,
            send_date_to=True,
            sheet_filters=True,
            **filters,
        )

    return {
        "detroit": ("injuries", await injuries.run(api, date=DATE, team="DET")),
        "cade-games": (
            "game-logs",
            await logs(
                "Cade Cunningham",
                market="PTS",
                row="sheet:play_types:PRBallHandler:PTS",
            ),
        ),
        "jenkins": (
            "game-logs",
            await logs("Daniss Jenkins", market="AST", without=["Cade Cunningham"]),
        ),
        "rotation": (
            "rotation",
            await rotation.run(
                api,
                game="GSW @ DET",
                date="2026-03-20",
                player=None,
                team=None,
                last_n=None,
                season=SEASON,
            ),
        ),
        "usage": (
            "on-off",
            await on_off.run(api, team="DET", off=["Cade Cunningham"], on=None, season=SEASON),
        ),
        "ware": (
            "matchup",
            await matchup.run(
                api,
                player="Kel'el Ware",
                game="MIA @ WAS",
                date=DATE,
                cache=cache,
                season=SEASON,
                sheet_filters=True,
            ),
        ),
        "rim": (
            "backtest",
            await backtest.run(
                api,
                opponent="WAS",
                columns=["PTS", "PTS/36"],
                graded_by="PTS",
                season=SEASON,
                qualifiers=[
                    backtest.ShotZoneQualifier(
                        base="shot_zones",
                        slice_key="Restricted Area",
                        comparator="at_or_above",
                        threshold=0.4,
                    )
                ],
            ),
        ),
        "slate": (
            "slate",
            await slate.run(api, date=DATE, cache=cache, sheet_filters=True, season=SEASON),
        ),
        "ware-games": (
            "game-logs",
            await logs("Kel'el Ware", market="PTS", row="sheet:shot_zones:Restricted Area:FGM"),
        ),
    }


def write(cards):
    if any(output.error or output.unavailable or not output.card for _, output in cards.values()):
        raise ValueError("Incomplete capture. Keeping the previous cards.")
    for name, (card, output) in cards.items():
        # Collection timestamps change on each read and are never displayed by the slate.
        data = {key: value for key, value in output.data.items() if key != "matchup_generation"}
        payload = {"card": card, "data": data}
        if output.meta:
            payload["meta"] = output.meta
        (ROOT / f"src/connect/replays/{name}.json").write_text(
            json.dumps(payload, ensure_ascii=False)
        )
    for card in {card for card, _ in cards.values()}:
        # Let the renderer use its built-in font fallback. Replays stay on this site.
        html = re.sub(
            r'<link rel="stylesheet" href="https://fonts.googleapis.com/[^"]+">\n',
            "",
            build_card(card),
        )
        (ROOT / f"public/mcp-cards/{card}.html").write_text(html)
    subprocess.run(["npx", "prettier", "--write", "src/connect/replays"], cwd=ROOT, check=True)


async def main():
    api = StatsPlusAPI(Settings.from_env(), FirebaseTokenProvider.from_env())
    try:
        write(await capture(api))
    finally:
        await api.aclose()


if __name__ == "__main__":
    asyncio.run(main())
