import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServer } from "@/lib/supabase-server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

function escapeIlikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

/**
 * GET /api/guest/elections/[id]/check-accreditation
 * Lightweight metadata fetch for the public guest accreditation checker page.
 * Works regardless of Draft, Upcoming, Active, or Completed status.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: electionId } = await params;
    const supabase = getSupabaseServer();

    const { data: election, error } = await supabase
      .from("guest_elections")
      .select("id, title, status, is_open, voter_auth_type, require_accreditation")
      .eq("id", electionId)
      .maybeSingle();

    if (error || !election) {
      return NextResponse.json({ error: "Election not found." }, { status: 404 });
    }

    return NextResponse.json(
      {
        id: election.id,
        title: election.title,
        status: election.status,
        is_open: Boolean(election.is_open),
        voter_auth_type: election.voter_auth_type === "email" ? "email" : "matric",
        require_accreditation: Boolean(election.require_accreditation),
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
        },
      }
    );
  } catch {
    return NextResponse.json({ error: "Unable to load election details." }, { status: 500 });
  }
}

/**
 * POST /api/guest/elections/[id]/check-accreditation
 * Public whitelist/accreditation status checker for a specific guest election.
 * Checks whether a voter (by matric number or email depending on voter_auth_type)
 * is assigned to this guest election and returns their captured name and registered email.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: electionId } = await params;
    const body = await req.json().catch(() => ({}));

    const ip = getClientIp(req);
    const rlIp = await checkRateLimit(`guest_check_accred_ip:${ip}`, 60, 5 * 60 * 1000);
    if (!rlIp.success) {
      return NextResponse.json(
        { error: "Too many checks from your network. Please wait a moment and try again." },
        { status: 429 }
      );
    }

    const supabase = getSupabaseServer();

    const { data: election, error: elErr } = await supabase
      .from("guest_elections")
      .select("id, title, status, is_open, voter_auth_type, require_accreditation")
      .eq("id", electionId)
      .maybeSingle();

    if (elErr || !election) {
      return NextResponse.json({ error: "Election not found." }, { status: 404 });
    }

    const authType: "email" | "matric" = election.voter_auth_type === "email" ? "email" : "matric";
    const rawIdentifier = String(
      authType === "email"
        ? (body.email ?? body.identifier ?? body.matric_number ?? "")
        : (body.matric_number ?? body.identifier ?? body.email ?? "")
    ).trim();

    if (!rawIdentifier) {
      return NextResponse.json(
        { error: authType === "email" ? "Please enter your email address." : "Please enter your matric number." },
        { status: 400 }
      );
    }

    const escapedIdentifier = escapeIlikePattern(rawIdentifier);
    const normalizedIdentifier = rawIdentifier.toLowerCase();

    let voterQuery = supabase
      .from("guest_voters")
      .select("id, name, matric_number, email, level, department, constituency");

    if (authType === "email") {
      voterQuery = voterQuery.ilike("email", escapedIdentifier);
    } else {
      voterQuery = voterQuery.ilike("matric_number", escapedIdentifier);
    }

    const { data: candidateVoters } = await voterQuery.limit(10);

    const matchedVoters = (candidateVoters || []).filter((v) => {
      const candidateVal = authType === "email" ? v.email : v.matric_number;
      return typeof candidateVal === "string" && candidateVal.trim().toLowerCase() === normalizedIdentifier;
    });

    if (matchedVoters.length === 0) {
      return NextResponse.json({
        accredited: false,
        on_list: false,
        pending_email_click: false,
        election_title: election.title,
        election_is_open: Boolean(election.is_open),
        voter_auth_type: authType,
        message: "You have not been accredited to participate in this election.",
      });
    }

    const matchedIds = matchedVoters.map((v) => v.id);
    const { data: assignments } = await supabase
      .from("guest_election_voter_assignments")
      .select("id, voter_id, is_accredited")
      .eq("election_id", electionId)
      .in("voter_id", matchedIds);

    const assignment =
      (assignments || []).find((a) => Boolean(a.is_accredited)) ||
      (assignments || [])[0] ||
      null;

    if (!assignment) {
      return NextResponse.json({
        accredited: false,
        on_list: false,
        pending_email_click: false,
        election_title: election.title,
        election_is_open: Boolean(election.is_open),
        voter_auth_type: authType,
        message: "You have not been accredited to participate in this election.",
      });
    }

    const voter = matchedVoters.find((v) => v.id === assignment.voter_id) || matchedVoters[0];
    const requiresClick = Boolean(election.require_accreditation);
    const pendingEmailClick = requiresClick && !assignment.is_accredited;

    return NextResponse.json({
      accredited: !pendingEmailClick,
      on_list: true,
      pending_email_click: pendingEmailClick,
      election_title: election.title,
      election_is_open: Boolean(election.is_open),
      voter_auth_type: authType,
      voter: {
        name: voter.name || "Voter",
        email: voter.email || null,
        level: voter.level || null,
        department: voter.department || null,
        constituency: voter.constituency || null,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unable to check accreditation status.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
