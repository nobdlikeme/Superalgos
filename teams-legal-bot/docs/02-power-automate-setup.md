# Step 2 — Power Automate Flow Setup (Freshservice)

## What this does

The Power Automate flow takes user input from Copilot Studio and creates a Freshservice ticket via the REST API. It returns the ticket number back to the bot so the user sees a confirmation.

## Prerequisites

- Freshservice admin account
- Freshservice API key (from your profile → API Settings)
- Your Freshservice domain (e.g., `yourcompany` from `yourcompany.freshservice.com`)

## Steps

### 1. Get your Freshservice API key

1. Log in to Freshservice as an admin
2. Click your profile icon (top right) → **Profile Settings**
3. Scroll to **Your API Key** — copy this value
4. Keep it secure — treat it like a password

### 2. Create the flow in Power Automate

**Option A — Import from JSON (recommended)**

1. Go to [Power Automate](https://make.powerautomate.com)
2. Click **My flows → Import → Import package (Legacy)**
3. Upload `create-freshservice-ticket.json` from this repo
4. Map the connections if prompted

> **Note:** The JSON file in this repo is a flow definition template. You may need to recreate it manually using the steps below if the direct import doesn't work, as Power Automate import formats vary by environment.

**Option B — Build manually**

1. Go to [Power Automate](https://make.powerautomate.com)
2. Click **Create → Instant cloud flow**
3. Name it: `Create Freshservice Ticket - Teams Legal Bot`
4. Trigger: **Power Apps** (this allows Copilot Studio to call it)

**Add these steps in order:**

| Step | Type | Config |
|------|------|--------|
| 1 | Initialize variable | Name: `TicketBody`, Type: Object |
| 2 | HTTP | POST to Freshservice API (see below) |
| 3 | Parse JSON | Parse the HTTP response |
| 4 | Respond to Copilot Studio | Return ticketId and ticketNumber |

### 3. Configure the HTTP action

- **Method:** POST
- **URI:** `https://YOURDOMAIN.freshservice.com/api/v2/tickets`
- **Headers:**
  ```
  Content-Type: application/json
  Authorization: Basic [base64 of "APIKEY:X"]
  ```
- **Body:**
  ```json
  {
    "subject": "[subject input from Copilot Studio]",
    "description": "<b>Submitted via Teams Legal Bot</b><br/>[description input]",
    "email": "[requesterEmail input]",
    "name": "[requesterName input]",
    "priority": 2,
    "status": 2,
    "type": "Incident",
    "source": 8,
    "tags": ["teams-bot", "legal"]
  }
  ```

**Freshservice priority values:**
- `1` = Low, `2` = Medium, `3` = High, `4` = Urgent

**Freshservice status values:**
- `2` = Open, `3` = Pending, `5` = Resolved

### 4. Store API key securely

Do **not** hardcode the API key in the flow. Instead:

1. In Power Automate, go to **Environment variables**
2. Create: `FreshserviceApiKey` (type: Secret)
3. Create: `FreshserviceDomain` (type: Text)
4. Reference these in the HTTP action using `@parameters('FreshserviceApiKey')`

### 5. Test the flow

1. Click **Test** in Power Automate
2. Provide sample inputs:
   ```json
   {
     "subject": "Test ticket from Teams bot",
     "description": "Testing the integration",
     "requesterEmail": "your.email@company.com",
     "requesterName": "Your Name"
   }
   ```
3. Verify a ticket appears in Freshservice

### 6. Share the flow with Copilot Studio

1. In Power Automate, open the flow → **Share**
2. Add the Copilot Studio service principal or the account used by the bot
3. Grant **Run** permissions

## Troubleshooting

| Error | Cause | Fix |
|-------|-------|-----|
| 401 Unauthorized | Wrong API key or encoding | Re-encode: `base64("APIKEY:X")` — note the literal `:X` |
| 403 Forbidden | API key lacks ticket creation rights | Use an admin account's API key |
| 404 Not Found | Wrong domain in URL | Check your Freshservice domain in the URL bar |
