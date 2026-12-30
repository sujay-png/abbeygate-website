/**
 * Product names end with the colour, after a comma or a dash:
 * "Apple Peel A5 Notebook, Feint Ruled, Black" or "Apple Peel A5 Notebook, Feint Ruled – Black".
 * A plain hyphen is part of a two-tone colour ("Black-Red"), so it never splits the name.
 */
const SEPARATOR = /\s*,\s*|\s*(?:–|&#8211;|&ndash;)\s*/;

/** The colour at the end of the name, or '' when the name has only one part. */
export function getNameColour(name?: string | null): string {
  const parts = (name || '').split(SEPARATOR).filter(Boolean);
  return parts.length > 1 ? parts[parts.length - 1].trim() : '';
}

/** The first part of the name, without layout or colour. */
export function getBaseName(name?: string | null): string {
  return (name || '').split(SEPARATOR)[0].trim();
}
