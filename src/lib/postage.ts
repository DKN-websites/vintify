/**
 * Postage prices shown as a guide. Royal Mail changes them about twice a year (April and October), so
 * the figures hide themselves once they're old and only the link to the live price page is left.
 * To refresh: open ROYAL_MAIL_PRICES, update the numbers and the date.
 */
export const ROYAL_MAIL_PRICES = "https://www.royalmail.com/sending/uk/2nd-class";
export const SIMPLE_DELIVERY_PRICES = "https://www.ebay.co.uk/sellercentre/postage/simple-delivery?targetgroup=C2C";

const CHECKED = "2026-12-22";
const FRESH_DAYS = 120;
const SIZES = [
  { label: "Large letter", fits: "a T-shirt or thin top, packed flat under 2.5cm thick and up to 750g", from: 1.55, to: 2.7 },
  { label: "Small parcel", fits: "a jumper, jeans, trainers or most jackets, up to 45 x 35 x 16cm and 2kg", from: 4.4, to: 4.4 },
];

/** Royal Mail 2nd Class sizes, with prices only while they're recent enough to trust. */
export function postageGuide(now = new Date()) {
  const fresh = now.getTime() - Date.parse(CHECKED) < FRESH_DAYS * 86400_000;
  return {
    checked: fresh ? new Date(CHECKED).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : null,
    sizes: SIZES.map((s) => ({ label: s.label, fits: s.fits, price: fresh ? (s.from === s.to ? `£${s.to.toFixed(2)}` : `£${s.from.toFixed(2)} to £${s.to.toFixed(2)}`) : null, amount: fresh ? s.to : null })),
  };
}
