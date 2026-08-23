import { describe, it, expect, beforeAll } from "vitest";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

async function signInAs(email: string, password: string) {
  const client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) throw new Error(`Failed to sign in as ${email}: ${error?.message}`);
  return { client, userId: data.user.id };
}

describe("RLS: career_plans", () => {
  it("a user cannot read another user's career plans", async () => {
    const userA = await signInAs(process.env.TEST_USER_A_EMAIL!, process.env.TEST_USER_A_PASSWORD!);
    const userB = await signInAs(process.env.TEST_USER_B_EMAIL!, process.env.TEST_USER_B_PASSWORD!);

    // User A creates a career plan
    const { data: plan, error: insertError } = await userA.client
      .from("career_plans")
      .insert({
        user_id: userA.userId,
        target_role: "RLS Test Role",
        plan_data: { overview: "test", timeline: [], certificates: [], interviewPrepTips: [] },
      })
      .select()
      .single();

    expect(insertError).toBeNull();
    expect(plan).not.toBeNull();

    // User B tries to read it directly by id — RLS should return nothing, not an error
    const { data: leaked, error: readError } = await userB.client
      .from("career_plans")
      .select("*")
      .eq("id", plan!.id);

    expect(readError).toBeNull();
    expect(leaked).toEqual([]);

    // Cleanup
    await userA.client.from("career_plans").delete().eq("id", plan!.id);
  });
});

describe("RLS: ai_usage", () => {
  it("a user cannot see another user's AI usage records", async () => {
    const userA = await signInAs(process.env.TEST_USER_A_EMAIL!, process.env.TEST_USER_A_PASSWORD!);
    const userB = await signInAs(process.env.TEST_USER_B_EMAIL!, process.env.TEST_USER_B_PASSWORD!);

    const { data: leaked } = await userB.client
      .from("ai_usage")
      .select("*")
      .eq("user_id", userA.userId);

    expect(leaked).toEqual([]);
  });
});

describe("RLS: roadmap_resources", () => {
  it("a non-owner cannot add a resource to someone else's roadmap", async () => {
    const userA = await signInAs(process.env.TEST_USER_A_EMAIL!, process.env.TEST_USER_A_PASSWORD!);
    const userB = await signInAs(process.env.TEST_USER_B_EMAIL!, process.env.TEST_USER_B_PASSWORD!);

    const { data: roadmap } = await userA.client
      .from("roadmaps")
      .insert({ title: "RLS Test Roadmap", field: "Testing", created_by: userA.userId })
      .select()
      .single();

    const { error: insertError } = await userB.client.from("roadmap_resources").insert({
      roadmap_id: roadmap!.id,
      title: "Sneaky resource",
      url: "https://example.com",
      resource_type: "other",
      sort_order: 1,
    });

    expect(insertError).not.toBeNull();

    await userA.client.from("roadmaps").delete().eq("id", roadmap!.id);
  });
});