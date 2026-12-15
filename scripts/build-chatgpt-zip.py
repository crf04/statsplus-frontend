"""Rebuild the experimental personal import. Only public settings belong here."""

import json
from pathlib import Path
from zipfile import ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]

PLUGIN = {
    "$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
    "name": "courtai",
    "version": "0.1.0",
    "description": "Research NBA matchups, game logs, injuries and rotations with your CourtAI account. Save research or publish reports on request.",
    "author": {"name": "CourtAI", "url": "https://www.courtai.app"},
    "homepage": "https://www.courtai.app/connect",
    "extensions": {
        "com.openai": {
            "interface": {
                "displayName": "CourtAI",
                "shortDescription": "Explore NBA matchups, game logs, injuries and rotations.",
                "developerName": "CourtAI",
                "capabilities": ["Read", "Write"],
                "defaultPrompt": [
                    "Show Cade Cunningham’s assists matchup against Charlotte.",
                    "Which players have the most favorable points matchups on the next NBA slate?",
                ],
            }
        }
    },
}

MCP = {
    "$schema": "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
    "mcpServers": {
        "courtai": {
            "type": "streamable-http",
            "url": "https://mcp.courtai.app/mcp",
            "extensions": {
                "com.openai": {
                    "auth": {
                        "type": "oauth",
                        "client": {"mode": "dcr"},
                        "authorizationUrl": "https://mcp.courtai.app/authorize",
                        "tokenUrl": "https://mcp.courtai.app/token",
                        "registrationUrl": "https://mcp.courtai.app/register",
                    }
                }
            },
        }
    },
}

with ZipFile(ROOT / "public/courtai-chatgpt.zip", "w") as archive:
    for name, document in [("plugin.json", PLUGIN), ("mcp.json", MCP)]:
        archive.writestr(
            ZipInfo(name), json.dumps(document, indent=2, ensure_ascii=False) + "\n"
        )
