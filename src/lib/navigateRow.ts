export function navigateRow(
  router: { push: (href: string) => void },
  href: string,
  event?: { ctrlKey?: boolean; metaKey?: boolean }
): void {
  if (event && (event.ctrlKey || event.metaKey)) window.open(href, "_blank", "noopener");
  else router.push(href);
}
