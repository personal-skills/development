# Sample data

Weak data makes a good layout look fake, and viewers read the words. Write `plans/<project>/sample-data.json` **before the first screen**; every screen takes its text and numbers from it, so the same record reads the same everywhere.

## Rules
- Each entity (user, item, order, plan) has at least 15 records for a list shown paginated, each with its own values. No two records share the same set of numbers; no name or photo appears on two different items.
- Values are true to the thing: nutrition, prices, durations, categories and equipment that a domain expert would accept. Check a calendar for dates and weekdays.
- Arithmetic holds: parts add to totals; a list total equals the pagination total and the tab counts; a percentage matches its two numbers; a bar's length matches its value; nothing happens before the record was created or after "today" (set one "today" for the file).
- Include the awkward cases on purpose: a long name, a zero, a very large number, a missing photo (with a designed fallback), an overdue or failed item, every status at least once.
- Varied but not random: trends have a believable shape; not every series rises.
- Names: ordinary names of mixed origin; no celebrities, no real people, no "test" or "lorem". Emails on example.com.
- Invented claims, reviews and client names are marked as placeholders.

## Shape
```json
{ "today": "2026-03-12",
  "entities": { "item": [ { "id": "it-01", "name": "", "category": "", "value": 0, "status": "", "updated": "", "image": "img-01" } ] },
  "totals": { "item": 214 },
  "series": { "signups_30d": [] } }
```
