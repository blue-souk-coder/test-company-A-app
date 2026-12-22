/** A made-up company's figures, for trying out charts and files. */
const block = (x: unknown) => `\`\`\`chart\n${JSON.stringify(x)}\n\`\`\``
export const MONEY = { kind: 'columns', title: 'Money in and out', unit: '$', labels: ['January', 'February', 'March', 'April'], series: [{ name: 'Money in', values: [9800, 12400, 11200, 16800] }, { name: 'Money out', values: [8100, 9300, 13900, 10400] }], note: 'Source: the Acme bank summary, April' }
export const LINE = { kind: 'line', title: 'Orders each week', unit: 'orders', labels: Array.from({ length: 16 }, (_, i) => `Week ${i + 1}`), series: [{ name: 'Orders', values: [12, 15, 14, 19, 22, 21, 26, 25, 31, 30, 34, 33, 39, 42, 41, 47] }] }
export const BARS = { kind: 'bars', title: 'Sales by product', unit: '$', labels: ['Wool blankets', 'Hand-thrown bowls and plates', 'Cedar boxes', 'Tea towels'], series: [{ name: 'Sales', values: [18200, 14650, 9100, 3300] }] }
export const SHARE = { kind: 'share', title: 'Where the money went', unit: '$', labels: ['Stock', 'Shipping', 'Wages', 'Tools'], series: [{ name: 'Spent', values: [18400, 9200, 11800, 2300] }] }
export const NUMBERS = { kind: 'numbers', items: [{ label: 'Cash today', value: '$48,200', note: 'Up 4% on March' }, { label: 'Orders', value: '451' }, { label: 'Late', value: '6', note: 'All from one carrier' }] }
export const STEPS = { kind: 'steps', title: 'From order to door', items: [{ label: 'Order arrives', note: 'Checked the same day' }, { label: 'Packed', note: 'Within two days' }, { label: 'Handed to the carrier', note: 'Tuesdays and Fridays' }] }
export const NEGATIVE = { kind: 'columns', title: 'What was left each month', unit: '$', labels: ['January', 'February', 'March', 'April'], series: [{ name: 'Left over', values: [1700, 3100, -2700, 6400] }] }
export const STACK = { kind: 'columns', stacked: true, title: 'Orders by channel', labels: ['January', 'February', 'March', 'April'], series: [{ name: 'Shop', values: [40, 52, 61, 70] }, { name: 'Wholesale', values: [22, 18, 30, 41] }, { name: 'Gifts', values: [8, 12, 9, 15] }] }
export const BODY = `Acme had its best spring so far. Orders grew every month, and shipping is the one cost to watch.

${block(NUMBERS)}

## Money

More came in than went out in **three of four months**. March was the exception, when we bought stock for the summer.

${block(MONEY)}

## What sold

- Blankets lead, as they did last year
- Bowls grew fastest
  - Mostly from *wholesale*
- Tea towels are slow

${block(BARS)}

## Where it went

${block(SHARE)}

## Month by month

| Month | Orders | Money in | Note |
| --- | --- | --- | --- |
| January | 70 | $9,800 | Quiet start |
| February | 82 | $12,400 | Valentine gifts |
| March | 100 | $11,200 | Bought summer stock |
| April | 126 | $16,800 | Best month so far |

## What happens next

1. Ask two more carriers for a price
2. Order blankets before June
3. Look at tea towels again in the autumn

> Decide on the carrier by 15 May.

${block(STEPS)}`
export const SHEETS = [{ name: 'Money in and out', total: true, columns: [{ name: 'Month', type: 'date' }, { name: 'Money in', type: 'money' }, { name: 'Money out', type: 'money' }, { name: 'Left over', type: 'money' }, { name: 'Orders', type: 'number' }], rows: [['2026-01-31', 9800, 8100, '=B2-C2', 70], ['2026-02-28', 12400, 9300, '=B3-C3', 82], ['2026-03-31', 11200, 13900, '=B4-C4', 100], ['2026-04-30', 16800, 10400, '=B5-C5', 126]], chart: MONEY }, { name: 'Products', columns: [{ name: 'Product' }, { name: 'Share', type: 'percent' }, { name: 'Weight', type: 'number' }], rows: [['Wool blankets', 0.4, 1.5], ['Cedar boxes', '20%', 2]] }]
