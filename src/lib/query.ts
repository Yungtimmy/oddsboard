export function param(
  searchParams: Record<string, string | string[] | undefined>,
  key: string,
): string {
  const value = searchParams[key];
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export function flag(
  searchParams: Record<string, string | string[] | undefined>,
  key: string,
): boolean {
  const value = param(searchParams, key);
  return value === "1" || value === "true" || value === "on";
}
