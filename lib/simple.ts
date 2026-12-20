/*
 * Easy mode: a larger, calmer interface for people who are less used to
 * phones. The choice lives in this device's storage and shows as a
 * `data-simple` attribute on <html>, so plain CSS can restyle every page.
 */

export const SIMPLE_KEY = 'tailored.simple.v1';
export const SIMPLE_ATTR = 'data-simple';

/**
 * Runs before the first paint (inline in the layout's <head>), so a player
 * who turned easy mode on never sees the small interface flash first.
 */
export const SIMPLE_BOOT_SCRIPT = `(function(){try{if(localStorage.getItem(${JSON.stringify(SIMPLE_KEY)})==="1")document.documentElement.setAttribute(${JSON.stringify(SIMPLE_ATTR)},"")}catch(e){}})()`;
