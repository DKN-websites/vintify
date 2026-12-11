/** Runs before the page paints so there's no white flash for dark-mode users. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("vintify-theme");if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;
