# Lowpoint Runway

How many months of cash do you have left? Write your cash, your monthly revenue and your monthly costs in a `runway` code block, and the plugin shows your runway, your net burn, the month your cash runs out and the month revenue covers costs. Add what if scenarios (cut costs, lose a client, raise money) and compare them side by side.

![Runway in a note](https://raw.githubusercontent.com/machinebout/lowpoint-runway/main/images/runway.png)

## Quick start

Run **Lowpoint Runway: Insert a runway calculator** from the command palette. It inserts an example block starting this month. Change the numbers to yours.

## Block format

One item per line. Fields are separated by `|`. Lines starting with `#` are comments.

````
```runway
cash: 90000
start: 2027-01
currency: USD
alert: 6
revenue | 14000 | Subscriptions
cost | 26000 | Salaries
cost | 3500 | Rent and software
revenue growth: 2%
cost growth: 1%
once out | 2027-02 | 9000 | Laptops
once in | 2027-05 | 15000 | Grant
scenario | Cut costs 15% | cost -15%
scenario | Lose a client | revenue -4000 from month 3
scenario | Raise 150k in month 6 | cash +150000 month 6
```
````

| Line | Meaning |
| --- | --- |
| `cash:` | Cash in the bank at the start. |
| `start:` | First month (YYYY-MM). If missing, the current month. |
| `currency:` | Optional label shown next to amounts. |
| `months:` | How many months to project (default 24, up to 120). |
| `alert:` | Runway under this many months is shown in red (default 6). |
| `cut:` | Optional. The cost cut used by What moves your runway, in percent (5 to 100, default 20). |
| `revenue \| amount \| name` | Money in every month. Use as many lines as you like. |
| `cost \| amount \| name` | Money out every month. |
| `revenue growth:` / `cost growth:` | Monthly growth, compounded (for example 2%). |
| `once in` / `once out \| month \| amount \| name` | A one off item in that month. |
| `scenario \| name \| changes` | A what if case. Changes, separated by commas: `cost -15%`, `revenue +3000`, `revenue -4000 from month 3`, `cash +150000 month 6`. |

Runway counts whole months plus the part of the last month that your remaining cash covers. Break even is the first month where monthly revenue covers monthly costs (one off items are left out). Lines the plugin cannot read are listed under the result, never silently dropped.

## What moves your runway

Under the chart, Lowpoint tries one change at a time: losing each `revenue` line, and cutting each `cost` line by `cut:` percent. The free headline tells you how short your runway gets if you lose one revenue line, and how far one cost cut can stretch it. With Lowpoint Pro you also see which line is your biggest risk and which cost is your best lever, with the runway for every line.

## Lowpoint Pro (optional, paid)

The calculator is free and complete. [Lowpoint Pro](https://machinebout.gumroad.com/l/lowpoint-pro-obsidian) (US$12, one time) adds the full **What moves your runway** table (see above) and two buttons under each block: **Copy as Markdown** (summary, scenario table and month table, ready to paste into an investor update, a bank email or a monthly review note) and **Export CSV** (saves the month table next to your note for Excel or Google Sheets). It also includes 6 ready money notes for common business types. Without a key the buttons only explain Pro.

To turn Pro on, paste your key in Settings > Lowpoint Runway and press Verify.

## Privacy and network use

Everything is calculated in your vault. The plugin collects nothing, has no telemetry and needs no account. It makes exactly one kind of network request: when YOU press Verify for a Lowpoint Pro license key, the key and the product id are sent to Gumroad's license API (`https://api.gumroad.com/v2/licenses/verify`) to confirm the purchase. Nothing else is ever sent.

## Related

New: [Lowpoint Price](https://community.obsidian.md/plugins/lowpoint-price) (what a price increase or a discount does to profit), [Lowpoint Sales Goal](https://community.obsidian.md/plugins/lowpoint-sales-goal) (leads and deals needed for a revenue goal) and [Lowpoint Cash Cycle](https://community.obsidian.md/plugins/lowpoint-cash-cycle) (cash tied up in unpaid invoices and stock). The same Lowpoint Pro key works in all of them.

- Break even point, margin and price what ifs: [Lowpoint Break Even](https://community.obsidian.md/plugins/lowpoint-break-even) (free plugin).
- Subscription revenue, churn, LTV and CAC payback: [Lowpoint MRR](https://community.obsidian.md/plugins/lowpoint-mrr) (free plugin).
- What hourly and day rate to charge as a freelancer: [Lowpoint Rate](https://community.obsidian.md/plugins/lowpoint-rate) (free plugin).
- True cost of a new hire, payback month and cash needed: [Lowpoint Hire](https://community.obsidian.md/plugins/lowpoint-hire) (free plugin).
- Week by week cash planning in a note: [Lowpoint Cash Flow](https://community.obsidian.md/plugins/lowpoint-cash-flow) (free plugin, 13 week forecast).
- The same 13 week forecast as a free web app: [Lowpoint](https://machinebout.github.io/lowpoint/)
- Paid, optional: [Lowpoint Cash Flow Workbook](https://machinebout.gumroad.com/l/lowpoint-cash-flow-forecast), US$29 one time: an Excel workbook and an offline app with a stress test (late payers, lost customers).

## License

MIT

## Support

This plugin is free and stays free. If it saves you time, you can leave a tip of any amount here: https://machinebout.gumroad.com/l/support-obsidian-plugins . A tip unlocks nothing; it helps pay for fixes and new features.
