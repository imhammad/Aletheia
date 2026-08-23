import { createClient } from "@/lib/supabase/server";
import { logger } from "@/lib/logger";

const DAILY_LIMIT = 5;

export async function checkAndIncrementUsage(
  userId: string,
  endpoint: string
): Promise<{ allowed: boolean; remaining: number }> {
  const supabase = await createClient();
  const today = new Date().toISOString().split("T")[0];

  const { data: existing } = await supabase
    .from("ai_usage")
    .select("request_count")
    .eq("user_id", userId)
    .eq("endpoint", endpoint)
    .eq("used_on", today)
    .single();

  const currentCount = existing?.request_count ?? 0;

  if (currentCount >= DAILY_LIMIT) {
    return { allowed: false, remaining: 0 };
  }

    const { error } = await supabase
    .from("ai_usage")
    .upsert(
      { user_id: userId, endpoint, used_on: today, request_count: currentCount + 1 },
      { onConflict: "user_id,endpoint,used_on" }
    );

  if (error) {
    logger.error("Failed to record AI usage", { userId, endpoint, error: error.message });
  }

  return { allowed: true, remaining: DAILY_LIMIT - currentCount - 1 };
}