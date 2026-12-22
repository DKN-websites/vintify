# Product

<!-- impeccable:product-schema 1 -->

Written from the repository and the owner's requests. Lines marked (inferred) have not been confirmed by the owner.

## Platform

web

## Users
People in the UK who sell second-hand clothes on Vinted, eBay and Depop, from wardrobe clear-outs to full-time resellers. (inferred) They work in short bursts, at home among piles of clothes or out at charity shops and car boots, mostly on a phone, with longer sessions on a computer in the evening.

## Product Purpose
Turn a few photos of a garment into a priced, written listing for each site, keep one record of what is up where, and say what needs doing next. Success is more items listed with less effort, and nothing sold twice.

## Positioning
One garment, photographed once, becomes a listing for all three sites. When it sells on one, Vintify says to take the others down.

## Operating Context
- Phones focus on selling. Live marketplace search is for computers.
- eBay posting uses eBay's official API. Vinted and Depop have no public API, so the browser extension fills their forms and the seller presses Post.
- Sales read off a seller's own Vinted or Depop page are always a question to the seller, never marked sold automatically.

## Capabilities and Constraints
- Up to 12 photos an item. Quick-sale, suggested and max prices, after fees.
- Free has 5 searches a week; Pro is £14 a month for 10 items and 20 Fakeometer checks a week (`src/lib/plans.ts` is the source of truth).
- Next.js 15, Tailwind 4, SQLite. Light and dark mode are both first-class.
- Depop is for selling only, not for searching.

## Brand Commitments
- The name Vintify, the green tile with a white V, and the lowercase "vintify" wordmark.
- Plain British English with no jargon.

## Evidence on Hand
- No customer numbers, reviews or testimonials exist. Never invent them.
- Example garments, prices and deals on the home page are illustrations and must be labelled as examples.

## Product Principles
1. Say the next useful action before showing a number.
2. The seller confirms every sale and every post.
3. Be honest about garments: flaws stay visible.
4. Be plain about what each marketplace allows.

## Accessibility & Inclusion
(inferred) WCAG 2.2 AA: readable contrast in both modes, 44px touch targets on phones, keyboard use, and reduced motion respected.
