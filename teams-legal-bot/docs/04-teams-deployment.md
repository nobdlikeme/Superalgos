# Step 4 — Deploy to Microsoft Teams

## Publish the bot

1. In Copilot Studio, click **Publish** (top right)
2. Wait for the publish to complete (1–2 minutes)
3. You must republish every time you make changes

## Add the Teams channel

1. Go to **Settings → Channels**
2. Click **Microsoft Teams**
3. Click **Turn on Teams**
4. Copilot Studio automatically registers the bot with Teams

## Install for IT testing group only

For the initial IT pilot, install the bot for a specific group rather than the whole org:

### Option A — Direct install link (quickest for testing)

1. In Copilot Studio → Channels → Teams
2. Click **Open the bot**
3. This opens a personal Teams chat with the bot — share this link with your IT testers

### Option B — Teams Admin Center (controlled rollout)

1. Go to [Teams Admin Center](https://admin.teams.microsoft.com)
2. Navigate to **Teams apps → Manage apps**
3. Search for your bot by name
4. Click the bot → **Permissions** → set to specific users or groups
5. Go to **Setup policies → Add apps** to pre-pin the bot for the IT group

### Option C — App manifest / custom app upload (most control)

1. In Copilot Studio → Channels → Teams → **Download app manifest**
2. This gives you a `.zip` file
3. In Teams Admin Center → **Manage apps → Upload new app**
4. Upload the zip → assign to IT security group only

## Recommended pilot setup

| Setting | Value |
|---------|-------|
| Scope | IT department (5–10 testers initially) |
| Auth | Teams SSO (automatic — no login prompt for users) |
| Availability | Personal chat only (not channel bots yet) |
| Feedback channel | Create a Teams channel for testers to report issues |

## Expanding after pilot

Once IT testing is complete, to roll out to Legal:

1. In Teams Admin Center → **Setup policies**
2. Create a new policy: `Legal Department Bot Access`
3. Add the bot to the policy's pinned apps
4. Assign the policy to the Legal department group via Entra ID (Azure AD)

## Monitor usage

In Copilot Studio:
- **Analytics** tab shows conversation volume, resolution rate, escalation rate
- Track the **Escalation rate** — high escalation = KB content gaps to fill
- **Unrecognized phrases** report shows what users asked that the bot couldn't answer — use this to improve KB articles

## User communication

When rolling out to Legal, send a short note like:

> "We've deployed a new Teams bot — IT Legal Assistant — to help answer common IT and legal policy questions. 
> Open it in Teams and ask any question. If it can't answer, it'll automatically open a support ticket for you. 
> No more waiting on hold or sending emails for quick policy questions."
