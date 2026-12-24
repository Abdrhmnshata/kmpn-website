import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { getAuthClient } from "@/lib/supabase/auth";
import { isPrivatePath } from "@/lib/auth-paths";
import { homeOf } from "@/lib/hr/me";

/**
 * Where the links in Supabase's emails land (sign-up confirmation, login
 * link, password reset). Handles both shapes Supabase can send:
 *   ?code=…                    the default templates (PKCE, same browser)
 *   ?token_hash=…&type=…       custom templates, work from any browser
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const nextParam = searchParams.get("next") ?? "/portal";
  const next = isPrivatePath(nextParam) ? nextParam : "/portal";

  // Supabase sends ?error=… instead of a code when the link was already used
  // or expired; nothing was confirmed then.
  if (searchParams.has("error")) {
    return NextResponse.redirect(new URL("/login?link=invalid", request.url));
  }

  const supabase = await getAuthClient();
  if (supabase) {
    const code = searchParams.get("code");
    const tokenHash = searchParams.get("token_hash");
    const type = searchParams.get("type") as EmailOtpType | null;

    const { data, error } = code
      ? await supabase.auth.exchangeCodeForSession(code)
      : tokenHash && type
        ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
        : { data: { user: null }, error: new Error("missing code") };

    if (!error) {
      const target = type === "recovery" ? "/portal/account?reset=1" : next === "/portal" ? await homeOf(data.user?.email) : next;
      return NextResponse.redirect(new URL(target, request.url));
    }
  }

  return NextResponse.redirect(new URL("/login?link=expired", request.url));
}
