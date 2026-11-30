import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServer } from "@/lib/supabase-server";
import { sendOtpEmail } from "@/lib/mailer";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { resolveGuestCommissionName } from "@/lib/guest-branding";

export const dynamic = "force-dynamic";

/** Generate a random 6-digit OTP string */
function generateOtp(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * POST /api/guest/elections/[id]/auth
 * Validates a guest voter's matric number for this election.
 * - Checks voter exists in guest_voters
 * - Checks voter is assigned to this guest election
 * - Checks voter hasn't already voted
 * - Generates OTP, stores in guest_voter_otps, and sends via email
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: electionId } = await params;
    const body = await req.json();
    const supabase = getSupabaseServer();

    // 1. Check election exists, is open, and get auth method
    const { data: election, error: elErr } = await supabase
      .from("guest_elections")
      .select("id, title, is_open, status, voter_auth_type, require_accreditation")
      .eq("id", electionId)
      .single();

    if (elErr || !election) {
      return NextResponse.json(
        { error: "Election not found." },
        { status: 404 }
      );
    }

    if (!election.is_open || election.status === "Completed") {
      return NextResponse.json(
        { error: "This election is closed for voting." },
        { status: 403 }
      );
    }

    const authType = election.voter_auth_type === "email" ? "email" : "matric";
    const rawIdentifier = (
      authType === "email"
        ? (body.email || body.identifier || body.matric_number)
        : (body.matric_number || body.identifier || body.email)
    )?.trim();

    if (!rawIdentifier) {
      return NextResponse.json(
        { error: authType === "email" ? "Email address is required." : "Matric number is required." },
        { status: 400 }
      );
    }

    // Rate limit: protects SMTP from being hammered while keeping UX completely natural.
    // 5 attempts per voter identifier every 3 minutes; generous 150/5min for shared campus Wi-Fi IPs.
    const ip = getClientIp(req);
    const rlId = await checkRateLimit(`guest_auth_id:${electionId}:${rawIdentifier.toLowerCase()}`, 5, 3 * 60 * 1000);
    const rlIp = await checkRateLimit(`guest_auth_ip:${ip}`, 150, 5 * 60 * 1000);
    if (!rlId.success) {
      return NextResponse.json(
        { error: "A code was recently sent to your email. Please check your inbox (including spam) or wait a minute to request a new one." },
        { status: 429 }
      );
    }
    if (!rlIp.success) {
      return NextResponse.json(
        { error: "High traffic from your network. Please wait a moment and try again." },
        { status: 429 }
      );
    }

    // 2. Find voter in guest_voters by email or matric number
    let voterQuery = supabase
      .from("guest_voters")
      .select("id, name, matric_number, email");

    if (authType === "email") {
      voterQuery = voterQuery.ilike("email", rawIdentifier);
    } else {
      voterQuery = voterQuery.eq("matric_number", rawIdentifier);
    }

    const { data: voter, error: voterErr } = await voterQuery.maybeSingle();

    if (voterErr || !voter) {
      return NextResponse.json(
        {
          error:
            authType === "email"
              ? "No guest voter found with this email address."
              : "No guest voter found with this matric number.",
        },
        { status: 404 }
      );
    }

    // 3. Check voter assignment
    const { data: assignment, error: assignErr } = await supabase
      .from("guest_election_voter_assignments")
      .select("id, has_voted, is_accredited")
      .eq("election_id", electionId)
      .eq("voter_id", voter.id)
      .single();

    if (assignErr || !assignment) {
      return NextResponse.json(
        { error: "You are not eligible to vote in this guest election." },
        { status: 403 }
      );
    }

    if (election.require_accreditation && !assignment.is_accredited) {
      return NextResponse.json(
        {
          error:
            "You have not completed accreditation for this election. Please open the accreditation link sent to your email before voting.",
          requires_accreditation: true,
        },
        { status: 403 }
      );
    }

    if (assignment.has_voted) {
      return NextResponse.json(
        { error: "You have already voted in this election." },
        { status: 409 }
      );
    }

    // 4. Check voter has an email address
    if (!voter.email) {
      return NextResponse.json(
        { error: "No email address on file. Contact an administrator." },
        { status: 422 }
      );
    }

    // 5. Server-side cooldown: enforce minimum 60s between email dispatches per voter
    const { data: recentOtp } = await supabase
      .from("guest_voter_otps")
      .select("created_at")
      .eq("voter_id", voter.id)
      .eq("election_id", electionId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (recentOtp?.created_at) {
      const ageMs = Date.now() - new Date(recentOtp.created_at).getTime();
      const COOLDOWN_MS = 60_000;
      if (ageMs < COOLDOWN_MS) {
        const remainingSec = Math.ceil((COOLDOWN_MS - ageMs) / 1000);
        return NextResponse.json(
          {
            error: `A verification code was just sent. Please check your inbox or wait ${remainingSec}s before requesting a new code.`,
          },
          { status: 429 }
        );
      }
    }

    // 6. Delete any previous OTPs for this voter + election
    await supabase
      .from("guest_voter_otps")
      .delete()
      .eq("voter_id", voter.id)
      .eq("election_id", electionId);

    // 6. Generate OTP with 10-minute expiry
    const otpCode = generateOtp();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    const { error: insertErr } = await supabase
      .from("guest_voter_otps")
      .insert({
        voter_id: voter.id,
        election_id: electionId,
        otp_code: otpCode,
        expires_at: expiresAt,
      });

    if (insertErr) {
      console.error("Guest OTP insert error:", insertErr);
      return NextResponse.json(
        { error: "Failed to generate verification code." },
        { status: 500 }
      );
    }

    // 7. Send OTP email using guest email sender name (default: SEMS)
    try {
      const { data: guestBranding } = await supabase
        .from("guest_branding")
        .select("email_sender_name, electoral_commission_name, organization_name, faculty_name")
        .eq("id", "default")
        .maybeSingle();
      const senderName = guestBranding?.email_sender_name?.trim() || "SEMS";
      const commission = resolveGuestCommissionName(guestBranding);

      await sendOtpEmail({
        to: voter.email,
        voterName: voter.name || "Guest Voter",
        otp: otpCode,
        electionTitle: election.title || "Guest Electoral Session",
        senderName,
        commissionName: commission,
        footerText: "Powered by SEMS",
      });
    } catch (emailErr) {
      console.error("SMTP send error for guest OTP:", emailErr);
      return NextResponse.json(
        { error: "Failed to send verification email. Please try again." },
        { status: 500 }
      );
    }

    // 8. Mask voter email for display
    const [local, domain] = voter.email.split("@");
    const maskedEmail = (local.length > 2 ? local.slice(0, 2) : local) + "***@" + (domain || "");

    return NextResponse.json({
      voter_id: voter.id,
      voter_name: voter.name,
      matric_number: voter.matric_number,
      masked_email: maskedEmail,
      otp_sent: true,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Authentication failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
