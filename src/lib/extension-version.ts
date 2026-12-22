/** Must match extension/manifest.json (the build stops if it doesn't). */
export const EXTENSION_VERSION = "1.7.1";
/** The version in the address stops browsers handing out a cached older zip. */
export const EXTENSION_ZIP = `/vintify-extension.zip?v=${EXTENSION_VERSION}`;
/** Saved under its own name, so it can't be mixed up with an older download. */
export const EXTENSION_FILE = `vintify-extension-${EXTENSION_VERSION}`;
/** The oldest version that can bring Vinted results back to Search. */
export const SEARCH_NEEDS = "1.7.0";
