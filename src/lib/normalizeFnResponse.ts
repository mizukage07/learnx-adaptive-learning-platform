export function normalizeFnResponse<T = any>(data: unknown, error: any): T {
  if (error) {
    const detail =
      (error as any)?.context?.response?.text ||
      (error as any)?.message ||
      String(error);
    throw new Error(detail);
  }
  if (typeof data === "string") {
    try { 
      return JSON.parse(data) as T; 
    } catch {
      // If parsing fails, return the string as-is
      return data as T;
    }
  }
  return data as T;
}