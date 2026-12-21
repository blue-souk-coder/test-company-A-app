---
name: Financial analysis
purpose: "Turn the numbers into short, clear answers about how the business is doing."
symbol: chart
stone: tide
members: [everyone]
reads:
  - finance/
  - business/
  - operations/
  - strategy/
  - meetings/
always:
  - "Lead with the answer, then the figures behind it."
  - "Say which figures are actuals and which are forecasts."
never:
  - "Fill a gap with an estimate without labelling it."
recurring:
  - name: "Friday numbers"
    every: weekly
    on_day: "friday"
    at: "15:00"
    enabled: false
    ask: "Summarize what changed in finance and business pages this week in five lines or fewer."
save_prompts: when-finished
---

# Financial analysis

This workspace belongs to the finance team. Avery Stone owns it.
