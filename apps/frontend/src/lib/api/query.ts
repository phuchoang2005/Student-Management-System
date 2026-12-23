export type Search = Record<string, string | string[] | undefined>;
export function param(query: Search, key: string) {
  const value = query[key];
  return typeof value === 'string' && value ? value : undefined;
}
