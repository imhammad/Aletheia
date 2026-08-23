import { createClient } from "@/lib/supabase/server";
import { generateStructuredContent } from "@/lib/gemini";
import { NextResponse } from "next/server";
import type { CareerPlanInput } from "@/types/career-plan";
import { logger } from "@/lib/logger";
import { checkAndIncrementUsage } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "You must be logged in to generate a career plan." }, { status: 401 });
  }

  const { targetRole, currentField, timelineMonths }: CareerPlanInput = await request.json();

   if (!targetRole || !timelineMonths) {
    return NextResponse.json({ error: "Please provide a target role and timeline." }, { status: 400 });
  }

  if (targetRole.length > 100 || (currentField && currentField.length > 100)) {
    return NextResponse.json({ error: "Please keep your answers under 100 characters." }, { status: 400 });
  }

  if (timelineMonths < 1 || timelineMonths > 24) {
    return NextResponse.json({ error: "Timeline must be between 1 and 24 months." }, { status: 400 });
  }

    const { allowed } = await checkAndIncrementUsage(user.id, "career-plan");
  if (!allowed) {
    return NextResponse.json(
      { error: "You've reached today's limit for the career planner. Try again tomorrow." },
      { status: 429 }
    );
  }

  const prompt = `You are a career advisor for computer science students. Create a realistic, actionable career plan for a student aiming for this role:

Target role: ${targetRole}
Current field/background: ${currentField || "Not specified — assume early-stage student"}
Timeline: ${timelineMonths} months

Break the timeline into 3-5 phases. For each phase, give a short focus description and a list of specific skills to learn (not resources or links, just skill names). Also suggest 2-4 relevant certificates or credentials worth pursuing, and 3-5 concrete interview preparation tips specific to this role. Be realistic and specific to the role, not generic.`;

  const schema = {
    type: "object",
    properties: {
      overview: { type: "string" },
      timeline: {
        type: "array",
        items: {
          type: "object",
          properties: {
            phase: { type: "string" },
            duration: { type: "string" },
            focus: { type: "string" },
            skills: { type: "array", items: { type: "string" } },
          },
          required: ["phase", "duration", "focus", "skills"],
        },
      },
      certificates: { type: "array", items: { type: "string" } },
      interviewPrepTips: { type: "array", items: { type: "string" } },
    },
    required: ["overview", "timeline", "certificates", "interviewPrepTips"],
  };

  try {
    const text = await generateStructuredContent(prompt, schema);
    const plan = JSON.parse(text);

    await supabase.from("career_plans").insert({
      user_id: user.id,
      target_role: targetRole,
      current_field: currentField || null,
      plan_data: plan,
    });

    return NextResponse.json(plan);
   } catch (error) {
    logger.error("Gemini API error in /api/career-plan", {
      userId: user.id,
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Something went wrong generating your recommendation." }, { status: 500 });
  }
}