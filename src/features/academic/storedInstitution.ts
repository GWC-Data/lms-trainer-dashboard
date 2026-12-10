export const readStoredInstitution = (key: string): string => {
  try {
    return sessionStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
};

export const writeStoredInstitution = (key: string, institutionId: string): void => {
  try {
    if (institutionId) sessionStorage.setItem(key, institutionId);
    else sessionStorage.removeItem(key);
  } catch {
    return;
  }
};
