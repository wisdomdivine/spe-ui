import crypto from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sendVoteReceiptEmail, type VoteReceiptSelection } from "@/lib/mailer";

function resolveAbsoluteRasterLogo(logoUrl?: string | null): string | null {
  if (!logoUrl) return null;
  const trimmed = logoUrl.trim();
  if (!trimmed || /\.svg(\?.*)?$/i.test(trimmed)) return null;
  if (/^https:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/")) {
    const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://speui.org").replace(/\/+$/, "");
    return `${baseUrl}${trimmed}`;
  }
  return null;
}

async function allocateVoteReceiptSerial(supabase: SupabaseClient): Promise<string> {
  try {
    const { data, error } = await supabase.rpc("next_vote_receipt_serial");
    if (!error && data !== null && data !== undefined) {
      return String(data);
    }
  } catch {
    // Fall back to random 5-digit serial if sequence RPC is temporarily unavailable.
  }
  return String(crypto.randomInt(10000, 100000));
}

export async function dispatchVoteReceiptEmail({
  supabase,
  isGuest,
  to,
  electionTitle,
  selections,
}: {
  supabase: SupabaseClient;
  isGuest: boolean;
  to: string;
  electionTitle: string;
  selections: VoteReceiptSelection[];
}): Promise<{ receipt_sent: boolean; receipt_serial: string }> {
  const serialNumber = await allocateVoteReceiptSerial(supabase);

  try {
    if (isGuest) {
      const { data: guestBranding } = await supabase
        .from("guest_branding")
        .select("email_sender_name, organization_name, organization_full_name, pdf_primary_color, logo_url")
        .eq("id", "default")
        .maybeSingle();

      const senderName = guestBranding?.email_sender_name?.trim() || "SEMS";
      const orgName =
        guestBranding?.organization_full_name?.trim() ||
        guestBranding?.organization_name?.trim() ||
        senderName;
      const shortOrg = guestBranding?.organization_name?.trim() || senderName;

      await sendVoteReceiptEmail({
        to,
        electionTitle,
        serialNumber,
        selections,
        accentColor: guestBranding?.pdf_primary_color || "#0B4F6C",
        bannerTitle: orgName,
        logoUrl: resolveAbsoluteRasterLogo(guestBranding?.logo_url),
        senderName,
        teamSignature: `${shortOrg} E-voting team.`,
        poweredByText: `Powered by ${senderName} E-voting team`,
      });
    } else {
      await sendVoteReceiptEmail({
        to,
        electionTitle,
        serialNumber,
        selections,
        accentColor: "#0F4C81",
        bannerTitle: "SPE-UI ELECTORAL PORTAL",
        logoUrl: resolveAbsoluteRasterLogo("/speui.png"),
        senderName: "SPE-UI",
        teamSignature: "SPE UI E-voting team.",
        poweredByText: "Powered by SPE UI E-voting team",
      });
    }
    return { receipt_sent: true, receipt_serial: serialNumber };
  } catch (err) {
    console.error("Failed to send vote confirmation receipt:", err);
    return { receipt_sent: false, receipt_serial: serialNumber };
  }
}
