import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/dashboard";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // Auto-join any pending invites for this user's email
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user?.email) {
        const { data: invites } = await supabase
          .from("group_invites")
          .select("group_id")
          .eq("email", user.email);

        if (invites && invites.length > 0) {
          for (const invite of invites) {
            await supabase.from("group_members").upsert(
              { group_id: invite.group_id, user_id: user.id },
              { onConflict: "group_id,user_id" }
            );
          }
          await supabase
            .from("group_invites")
            .delete()
            .eq("email", user.email);
        }
      }
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_failed`);
}
