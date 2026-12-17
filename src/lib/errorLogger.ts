import { getSupabaseBrowserClient } from "./supabase/client";

/**
 * Logs client errors to console and best-effort persists them to `public.app_error_logs`
 * when online and authenticated.
 */
export async function logAppError(
  source: string,
  error: unknown,
  context?: { shopId?: string | null; userId?: string | null; extra?: Record<string, unknown> },
): Promise<void> {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "Unknown error";
  const stack = error instanceof Error ? error.stack ?? null : null;

  console.error(`[DukanSaathi:${source}]`, error);

  if (typeof window !== "undefined" && !window.navigator.onLine) {
    return;
  }

  try {
    const supabase = getSupabaseBrowserClient();
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = context?.userId ?? sessionData.session?.user?.id ?? null;
    if (!userId) return;

    await supabase.from("app_error_logs").insert({
      shop_id: context?.shopId ?? null,
      user_id: userId,
      source,
      message: message.slice(0, 1000),
      stack: stack ? stack.slice(0, 3000) : null,
      context: context?.extra ?? null,
    });
  } catch {
    // Never throw inside error logger
  }
}
