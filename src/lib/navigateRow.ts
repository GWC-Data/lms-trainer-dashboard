/**
 * Whole-row navigation used by list pages: a plain click goes to `href` in this tab, Ctrl/Cmd+click opens it in a new one.
 * Pair it with the grid's `onRowClick`, which already ignores clicks on links, buttons, inputs and menus inside the row.
 */
export function navigateRow(
  router: { push: (href: string) => void },
  href: string,
  event?: { ctrlKey?: boolean; metaKey?: boolean }
): void {
  if (event && (event.ctrlKey || event.metaKey)) window.open(href, "_blank", "noopener");
  else router.push(href);
}
