export const MATERIALS_PATH = "/trainer/content/documents";

const LIST_QUERY_KEY = "trainer.materials.list";

export const rememberMaterialsList = (): void => {
  try {
    sessionStorage.setItem(LIST_QUERY_KEY, window.location.search);
  } catch {
    return;
  }
};

export const materialsListHref = (): string => {
  try {
    return `${MATERIALS_PATH}${sessionStorage.getItem(LIST_QUERY_KEY) ?? ""}`;
  } catch {
    return MATERIALS_PATH;
  }
};
