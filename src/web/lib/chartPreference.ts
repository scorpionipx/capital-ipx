// Dashboard chart gallery: which slide (by stable id, not index — slide
// order can change) opens first. A per-device display preference, same
// localStorage pattern as theme.ts.
const KEY = "capital-ipx-favorite-chart";

export function getFavoriteChart(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function setFavoriteChart(id: string | null) {
  try {
    if (id === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, id);
  } catch {
    /* private mode — favorite still applies for this page load */
  }
}
