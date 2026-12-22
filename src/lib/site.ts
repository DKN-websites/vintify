/** Who runs Vintify, set in Railway. UK law says paying customers must be able to see all three. */
const clean = (v: string | undefined) => (v ?? "").trim();
export const contactEmail = () => clean(process.env.VINTIFY_CONTACT_EMAIL);
export const traderName = () => clean(process.env.VINTIFY_TRADER_NAME);
export const traderAddress = () => clean(process.env.VINTIFY_TRADER_ADDRESS);
export const siteUrl = () => (clean(process.env.APP_URL) || "https://vintify.uk").replace(/\/$/, "");
