# Step 3 — Copilot Studio Bot Setup

## Create the bot

1. Go to [Copilot Studio](https://copilotstudio.microsoft.com)
2. Click **Create → New copilot**
3. Name: `IT Legal Assistant`
4. Language: English
5. Click **Create**

## Configure Generative AI mode

1. Go to **Settings → Generative AI**
2. Enable **Generative answers**
3. Set **Boost conversations with generative answers** — ON
4. This allows the bot to answer questions without requiring explicit topics for every possible question

## Import or recreate topics

The YAML files in `copilot-studio/topics/` define the conversation logic. Use them as a reference to build each topic in the UI.

> **Note:** Copilot Studio does not currently support direct YAML import from external files in the standard UI. Use the topic YAMLs as a spec to recreate each topic via the graphical editor. The Copilot Studio VS Code extension can sync YAMLs directly if you prefer a code-first approach.

---

### Topic 1 — Greeting (`01-greeting.yaml`)

1. Go to **Topics → System topics → Conversation Start**
2. Edit the default message to match the greeting in the YAML
3. Add a **Set variable** node: `Global.UserDisplayName = System.User.DisplayName`
4. The welcome message should mention: searches the KB, creates tickets if needed

---

### Topic 2 — Legal Question (`02-legal-question.yaml`)

This is your main topic. It handles all real questions.

1. **Topics → Add topic → From blank**
2. Name: `Legal Question`
3. Add trigger phrases from the YAML (10–15 examples covering how legal/IT questions are phrased)
4. **First node:** Set variable `Topic.OriginalQuestion = Activity.Text`
5. **Second node:** Add a **Generative answers** node
   - Source: your SharePoint site URL (from Step 1)
   - Input: `Topic.OriginalQuestion`
   - Output: `Topic.GenerativeAnswer`
6. **Condition node:** `IsBlank(Topic.GenerativeAnswer) = false`
   - **True branch:** Show the answer → ask "Was this helpful?" with Yes/No/Create ticket options
   - **False branch:** Send "I couldn't find an answer" message → redirect to Create Ticket topic

---

### Topic 3 — Create Ticket (`03-create-ticket.yaml`)

1. **Topics → Add topic → From blank**
2. Name: `Create Ticket`
3. Add trigger phrases: "create a ticket", "open a ticket", "I need help", "escalate", etc.
4. Build the conversation flow:
   - Check if `Global.OriginalQuestion` already has a value (arrived from Legal Question topic)
   - If yes: pre-fill the subject and show it to the user
   - If no: ask "What is your issue?"
   - Ask for additional details (allow "none" to skip)
   - Show a confirmation card with subject + description + their email
   - **Call an action node:** Select your Power Automate flow (`Create Freshservice Ticket - Teams Legal Bot`)
     - Input: subject, description, requesterEmail, requesterName
     - Output: ticketId, ticketNumber
   - Show confirmation message with ticket number

---

### Topic 4 — Fallback (`04-fallback.yaml`)

1. Go to **Topics → System topics → Fallback**
2. Replace the default message
3. Add a choice card: "Rephrase question / Create ticket / End"
4. Route "Create ticket" choice to the Create Ticket topic

---

## Configure the Power Automate action

In the Create Ticket topic:

1. Add a **Call an action** node
2. Select **Create a flow** or choose your existing flow
3. Map inputs:
   | Flow input | Bot variable |
   |---|---|
   | subject | `Topic.TicketSubject` |
   | description | `Topic.TicketDescription` |
   | requesterEmail | `System.User.Email` |
   | requesterName | `System.User.DisplayName` |
4. Map outputs:
   | Flow output | Bot variable |
   |---|---|
   | ticketNumber | `Topic.CreatedTicketNumber` |

## Test the bot

1. Click **Test** in the top bar
2. Try: "What is the approval process for external vendor contracts?"
3. Verify the bot searches SharePoint and returns an answer
4. Try: "dskjfhsdkf" (nonsense) — verify it falls back to the ticket option
5. Complete the ticket creation flow end-to-end — verify the ticket appears in Freshservice
