import { tokensCss } from './tokens';

// What index.html carries so the very first paint is already in the right theme,
// before the app's JavaScript has arrived. vite.config.ts puts both pieces into
// <head>; nothing here is written by hand in index.html, so the design values
// stay in tokens.ts only. Relative import on purpose: vite.config.ts loads this
// file outside the app's "@/…" alias.

/** localStorage key of the saved choice (zustand persist: {"state":{"mode":…},"version":0}). */
export const THEME_STORAGE_KEY = 'mt-theme-storage';

/**
 * Version of that saved value (zustand persist `version`). zustand drops the saved
 * state when its version is a number other than this one (there is no migrate), so
 * bootScript() must drop it too, or the first paint and the running app disagree
 * (audit MT-RESTYLE-02: saved light with version 99 painted light, then turned dark).
 */
export const THEME_STORAGE_VERSION = 0;

/** The design values as CSS variables, and the page ground. */
export const bootCss = (): string => `${tokensCss()}\nhtml{background:var(--ground)}`;

/**
 * Sets <html data-theme> from the saved choice, else from the PC setting.
 * Same rule as resolveTheme() in store/theme.store.ts: only 'light' and 'dark'
 * are taken as a choice; anything else (nothing saved, 'system', a damaged
 * value, storage not readable) follows the PC. A saved value whose version is a
 * number other than THEME_STORAGE_VERSION is ignored, as zustand persist does.
 */
export const bootScript = (): string =>
  `(function(){var m;try{var o=JSON.parse(localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)}));` +
  `if(!(typeof o.version==='number'&&o.version!==${THEME_STORAGE_VERSION}))m=o.state.mode}catch(e){}` +
  `var d=m==='dark'||(m!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);` +
  `document.documentElement.setAttribute('data-theme',d?'dark':'light')})()`;
