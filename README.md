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
| `revenue \| amount \| name` | Money in every month. Use as many lines as you like. |
| `cost \| amount \| name` | Money out every month. |
| `revenue growth:` / `cost growth:` | Monthly growth, compounded (for example 2%). |
| `once in` / `once out \| month \| amount \| name` | A one off item in that month. |
| `scenario \| name \| changes` | A what if case. Changes, separated by commas: `cost -15%`, `revenue +3000`, `revenue -4000 from month 3`, `cash +150000 month 6`. |

Runway counts whole months plus the part of the last month that your remaining cash covers. Break even is the first month where monthly revenue covers monthly costs (one off items are left out). Lines the plugin cannot read are listed under the result, never silently dropped.

## Privacy

Everything is calculated in your vault. The plugin makes no network requests, collects nothing, needs no account and is free.

## Related

- Break even point, margin and price what ifs: [Lowpoint Break Even](https://community.obsidian.md/plugins/lowpoint-break-even) (free plugin).
- Week by week cash planning in a note: [Lowpoint Cash Flow](https://community.obsidian.md/plugins/lowpoint-cash-flow) (free plugin, 13 week forecast).
- The same 13 week forecast as a free web app: [Lowpoint](https://machinebout.github.io/lowpoint/)
- Paid, optional: [Lowpoint Pro](https://machinebout.gumroad.com/l/lowpoint-cash-flow-forecast), US$29 one time: an Excel workbook and an offline app with a stress test (late payers, lost customers). The plugin is complete without it.

## License

MIT
