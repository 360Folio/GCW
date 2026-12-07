/* Address helpers for uploaded pictures, safe to use anywhere (no file or image library). */

/** "/media/x-large.webp" → "/media/x-small.webp"; other addresses are returned as they are. */
export const smallVersion = (url: string) => url.replace(/-large\.webp$/, "-small.webp");

export const isUploaded = (url: string | null | undefined): url is string => !!url && /^\/media\/[a-f0-9]{24}-large\.webp$/.test(url);
