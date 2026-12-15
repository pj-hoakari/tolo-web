import { isSingleOrigin } from "@/lib/control/tenant";
import { authMockingEnabled } from "@/server/auth/mocking";
import { completeOnboarding } from "@/server/registration";

export function GET(request: Request) {
  if (isSingleOrigin() || authMockingEnabled()) {
    return new Response(null, { status: 404 });
  }
  return completeOnboarding(request);
}
