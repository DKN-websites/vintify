import type { Condition } from "./types";

/** Vinted's five conditions in plain words, best first. eBay and Depop names differ a little but mean the same. */
export const CONDITIONS: { id: Condition; label: string; help: string }[] = [
  { id: "new_with_tags", label: "New with tags", help: "Never worn, shop tags still on." },
  { id: "new_without_tags", label: "New without tags", help: "Never worn, but the tags are gone." },
  { id: "very_good", label: "Very good", help: "Worn a few times. No marks or damage you'd notice." },
  { id: "good", label: "Good", help: "Clearly worn, with small signs such as light bobbling or fading." },
  { id: "satisfactory", label: "Satisfactory", help: "Well worn, with marks or damage. Show them in the photos." },
];
