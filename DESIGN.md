# Design

Recorded from the built home page (`src/app/page.tsx`) and Selling page (`src/app/(app)/selling/`), then carried across the rest of the app. Tokens live in `src/app/globals.css`.

## Idea
One garment on a rail with three price tickets, one per site. When one sells, the other two come down. The ticket is the thread between the public site and the app.

## Colour
| Token | Light | Dark | Use |
|---|---|---|---|
| `field` | #04724d | #0a3b2b | Whole green regions on public pages, the Pro plan |
| `field-deep` | #03543a | #072a1f | Deal finder band and footer |
| `ticket` | #ffd640 | same | The main action on green, and the suggested or sold price. Nothing else |
| `vinted` / `ebay` / `depop` | #8fe3d6 / #b3ceff / #ffb9ad | slightly deeper | That site only, never decoration |
| `ticket-ink` | #10231b | same | Text on any ticket colour, in both modes |

In the app, `brand` green stays the action colour and `zinc` the neutrals. Dark mode flips the scale itself, so avoid one-off `dark:` classes.

## Type
- Gabarito (`font-display`), 800 weight: public headlines and large prices only.
- Inter (`font-sans`): everything else, and every heading inside the app.

## Components
- `.ticket`, with `.ticket-sm` for lists: coloured card with a punched hole, coloured by `ticket-<site>`. `data-state` is `up`, `sold` or `down`.
- `Garment`: drawn clothes in one shared frame. Use for examples, never in place of a seller's own photo.
- `btn-ticket`: the main action on green. `btn-primary` is the main action in the app.
- `Figures`: key numbers in one panel split by hairlines. `SectionHead`: section title, count and "see all" link. `SEGMENTS` / `segment()`: the bar of filters above a list, `field` green when chosen. All in `src/components/ui.tsx`.
- `PAPER`: a site's colour on its tabs, tags and rows. A listing that isn't live drops the site colour and shows its state instead.
- Icons sit on a flat tint (`brand-50` and friends) or on nothing. No gradient tiles.

## Rules
- Label example items, prices and profits as examples.
- In lists, only urgent jobs (take down, confirm a sale) get a filled button.
- On wide screens each site keeps its own column, so gaps show where an item isn't listed.
- One entrance movement, the clothes settling on the rail. It is off when reduced motion is requested.
- Avoid gradient text, coloured top bars on cards, and rows of matching icon cards.
