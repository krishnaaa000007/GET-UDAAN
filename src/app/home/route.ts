/**
 * /home — "take me to my app". Every login without a specific page to return to ends here, and so does a
 * logged-in visit to the landing page (see proxy.ts). Sends each person to their own home:
 *   admin → /admin · partner → /partner · everyone else → /dashboard
 * ?as=student|partner (the login page tabs) picks between dashboard and partner app; admins always go to /admin.
 */
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser, homePathFor, LOGGED_IN_HINT } from "@/server/auth";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    // Session ended but the browser still had the "logged in" marker: clear it so "/" shows the landing page again.
    const res = NextResponse.redirect(new URL("/", req.url));
    res.cookies.delete(LOGGED_IN_HINT);
    return res;
  }
  const as = req.nextUrl.searchParams.get("as");
  return NextResponse.redirect(new URL(homePathFor(user.roles, as === "student" || as === "partner" ? as : undefined), req.url));
}
