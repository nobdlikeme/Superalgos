# Step 1 — SharePoint Knowledge Source Setup

## What to configure

Copilot Studio's Generative Answers feature needs your SharePoint site URL so it knows where to search. The bot will use this as its single source of truth.

## Steps

### 1. Identify your SharePoint site URL

Your Woodsmith sidebar knowledge base lives at a URL like:
```
https://yourcompany.sharepoint.com/sites/WoodsmithKB
```

You can find this by opening SharePoint and copying the URL from the address bar.

### 2. Make sure articles include videos

For the bot to surface video links alongside articles, each SharePoint page should either:
- **Embed the video directly** in the page body (SharePoint Video web part), or
- **Include a clearly labeled link** in the page, e.g., "Watch: [title of video]"

Copilot Studio will return the page URL in its answer, so users can click through to watch.

### 3. Verify SharePoint permissions

The bot runs under the **Copilot Studio service identity** (or the signed-in user's identity depending on your auth config). Ensure:
- The SharePoint site is accessible to all staff (or at minimum the legal/IT users)
- No overly restrictive permission on individual pages/libraries

### 4. Add the SharePoint knowledge source in Copilot Studio

1. Open your bot in [Copilot Studio](https://copilotstudio.microsoft.com)
2. Navigate to **Settings → Generative AI**
3. Enable **Generative answers** (toggle on)
4. Under **Knowledge sources**, click **+ Add knowledge**
5. Select **SharePoint**
6. Paste your SharePoint site URL
7. Click **Add**

### 5. Set confidence threshold

In the same **Generative AI** settings:
- Set **Content moderation** to your preference
- Set the **Fallback behavior** to trigger the `CreateTicket` topic when confidence is below threshold

## Tips

- Index up to **3 SharePoint sites** if your KB is spread across multiple sites
- Ensure pages have descriptive **titles** and **metadata** — the AI uses these to rank relevance
- Pages with tables and structured headings perform better than raw unformatted text
