import { sendOnce } from "./email";
import { FREE, PRO, gbp } from "./plans";
import { proOpen } from "./pro-sales";
import { contactEmail, siteUrl, traderAddress, traderName } from "./site";
import type { User } from "./users";

interface Section { title: string; body: string; path: string; link: string }

/** What a new account can use today. Pro is described as paused while the owner has it switched off. */
function sections(): Section[] {
  const open = proOpen();
  return [
    { title: "Search for clothes to resell", body: `Use a computer for this one. You get ${FREE.searches} searches a week on eBay, and each result shows a deal score and the profit you might make. Add our Chrome extension to bring in Vinted results too.`, path: "/search", link: "Search" },
    { title: "Save what you like to buy", body: `Keep up to ${FREE.watches} searches in the Deal finder and run them whenever you want. Bookmark the good finds and they wait for you in Saved.`, path: "/deals", link: "Open the Deal finder" },
    { title: "See what you really made", body: "Write down what you paid and what it sold for on any site. The Profit page takes off fees and postage and adds up each month and tax year. It works on your phone too.", path: "/profit", link: "Open Profit" },
    { title: "Add the Chrome extension", body: "It's free and works on a computer. It brings Vinted results into Vintify, and can show your own Vinted and Depop listings together on the Selling page. Vinted and Depop don't allow automated tools, so read the note on that page before you use it.", path: "/extension", link: "Get the extension" },
    { title: "Learn how to sell", body: "Our guide goes from taking photos to getting paid. It covers postage, tax and when you need a business account.", path: "/guide", link: "Read the guide" },
    { title: `Pro, ${gbp(PRO.pricePence)} a month`, body: `${PRO.features.join(". ")}. ${open ? "Cancel any time." : "New Pro sign-ups are paused for now, because the AI it uses isn't available. Everything above works without it."}`, path: "/billing", link: open ? "See Pro" : "See the plans" },
  ];
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function welcomeEmail() {
  const url = siteUrl();
  const intro = "Thanks for joining. Vintify helps you find second-hand clothes worth reselling, and sell your own. Your account is free and there's no card on it. Here's what's inside.";
  const notYou = `You're getting this one email because someone made a Vintify account with this address. If it wasn't you, ${contactEmail() ? "reply and we'll remove it" : "you can ignore it"}.`;
  const by = [traderName(), traderAddress()].filter(Boolean).join(", ");
  const list = sections();

  const text = `Welcome to Vintify

${intro}

${list.map((s) => `${s.title}\n${s.body}\n${s.link}: ${url}${s.path}`).join("\n\n")}

Not sure where to begin? Open your dashboard: ${url}/dashboard
${contactEmail() ? "\nStuck on something? Just reply to this email.\n" : ""}
${notYou}

${["Vintify", by, url].filter(Boolean).join("\n")}`;

  // Tables and inline styles, because that's what email apps understand.
  const font = "font-family:Arial,Helvetica,sans-serif";
  const html = `<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Welcome to Vintify</title></head>
<body style="margin:0;padding:0;background:#eef2f3">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f3"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px">
<tr><td style="background:#04724d;border-radius:16px 16px 0 0;padding:28px;${font};color:#ffffff"><div style="font-size:16px;font-weight:bold">Vintify</div><h1 style="margin:14px 0 0;font-size:28px;line-height:1.15">Welcome to Vintify</h1></td></tr>
<tr><td style="padding:24px 28px 4px;${font};font-size:16px;line-height:1.55;color:#27323a">${esc(intro)}</td></tr>
${list.map((s) => `<tr><td style="padding:18px 28px 0;${font};font-size:15px;line-height:1.55;color:#3f4b54"><h2 style="margin:0 0 4px;font-size:17px;color:#111b21">${esc(s.title)}</h2>${esc(s.body)}<br><a href="${esc(url + s.path)}" style="display:inline-block;padding:6px 0;color:#047857;font-weight:bold">${esc(s.link)}</a></td></tr>`).join("\n")}
<tr><td style="padding:24px 28px 8px"><a href="${esc(url)}/dashboard" style="display:inline-block;background:#ffd640;color:#10231b;${font};font-size:16px;font-weight:bold;text-decoration:none;padding:14px 24px;border-radius:12px">Open your dashboard</a></td></tr>
<tr><td style="padding:12px 28px 28px;${font};font-size:13px;line-height:1.5;color:#5b6770">${contactEmail() ? "Stuck on something? Just reply to this email.<br><br>" : ""}${esc(notYou)}${by ? `<br><br>Vintify is run by ${esc(by)}.` : ""}</td></tr>
</table></td></tr></table></body></html>`;

  return { subject: "Welcome to Vintify: here's what you can do", text, html };
}

/** Greets a new account once. Never throws, and signing up doesn't wait for it. */
export const sendGreeting = (u: User) => sendOnce(`welcome:${u.id}`, u.id, { to: u.email, ...welcomeEmail() });
