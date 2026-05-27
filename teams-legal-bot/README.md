# Teams Legal Assistant Bot

A Microsoft Copilot Studio bot deployed to Teams that answers legal/IT questions from a SharePoint knowledge base and creates Freshservice tickets when no answer is found.

## Architecture

```
User (Teams) → Copilot Studio Bot
                  ├── SharePoint KB Search (Generative AI)
                  │     ├── Answer found → Return article/video link
                  │     └── No answer → Offer ticket creation
                  └── Power Automate Flow → Freshservice API → Ticket created
```

## Prerequisites

- Microsoft Copilot Studio license (or Power Platform license with Copilot Studio access)
- SharePoint site with Woodsmith sidebar knowledge base content
- Freshservice account with API key
- Teams admin access to deploy the bot

## Setup Order

1. [Configure SharePoint Knowledge Source](docs/01-sharepoint-setup.md)
2. [Create the Power Automate Flow](docs/02-power-automate-setup.md)
3. [Build Copilot Studio Topics](docs/03-copilot-studio-setup.md)
4. [Deploy to Teams](docs/04-teams-deployment.md)

## Topic Overview

| Topic | Trigger | Purpose |
|---|---|---|
| Greeting | Bot opened / "hi" | Welcome + sets user context |
| Legal Question | Any question | Searches SharePoint KB, returns answer + link |
| Create Ticket | No KB answer / "create ticket" | Collects info, calls Power Automate, returns ticket # |
| Fallback | Unrecognized input | Catches anything not handled, offers ticket option |

## Files

```
teams-legal-bot/
├── copilot-studio/
│   └── topics/
│       ├── 01-greeting.yaml         # Welcome topic
│       ├── 02-legal-question.yaml   # Main KB search topic
│       ├── 03-create-ticket.yaml    # Escalation topic
│       └── 04-fallback.yaml         # Default fallback
├── power-automate/
│   └── create-freshservice-ticket.json  # Flow definition
└── docs/
    ├── 01-sharepoint-setup.md
    ├── 02-power-automate-setup.md
    ├── 03-copilot-studio-setup.md
    └── 04-teams-deployment.md
```
