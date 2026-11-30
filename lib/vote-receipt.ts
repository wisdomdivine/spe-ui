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

export async function dispatchVoteReceiptEmail({
  supabase,
  isGuest,
  to,
  electionTitle,
  serialNumber,
  selections,
}: {
  supabase: SupabaseClient;
  isGuest: boolean;
  to: string;
  electionTitle: string;
  serialNumber: string;
  selections: VoteReceiptSelection[];
}): Promise<{ receipt_sent: boolean; receipt_serial: string }> {
  try {
    if (isGuest) {
      const { data: guestBranding } = await supabase
        .from("guest_branding")
        .select("email_sender_name, organization_name, organization_full_name, cobranding_title, faculty_name, pdf_primary_color, logo_url")
        .eq("id", "default")
        .maybeSingle();

      const senderName = guestBranding?.email_sender_name?.trim() || "SEMS";
      const orgName =
        guestBranding?.cobranding_title?.trim() ||
        guestBranding?.organization_full_name?.trim() ||
        guestBranding?.organization_name?.trim() ||
        senderName;
      const rawOrgName = guestBranding?.organization_name?.trim() || "";
      const isGenericOrgName =
        !rawOrgName || rawOrgName.toLowerCase() === "guest electoral session";
      const signOff =
        guestBranding?.faculty_name?.trim() ||
        (!isGenericOrgName ? rawOrgName : "") ||
        senderName;

      await sendVoteReceiptEmail({
        to,
        electionTitle,
        serialNumber,
        selections,
        accentColor: guestBranding?.pdf_primary_color || "#1E40AF",
        bannerTitle: orgName,
        logoUrl: resolveAbsoluteRasterLogo(guestBranding?.logo_url),
        senderName,
        teamSignature: signOff,
        poweredByText: "Powered by SEMS",
      });
    } else {
      await sendVoteReceiptEmail({
        to,
        electionTitle,
        serialNumber,
        selections,
        accentColor: "#1D4ED8",
        bannerTitle: "SPE-UI ELECTORAL PORTAL",
        logoUrl: resolveAbsoluteRasterLogo("/speui.png"),
        senderName: "SPE-UI",
        teamSignature: "SPE-UI",
        poweredByText: "Powered by SEMS",
      });
    }
    return { receipt_sent: true, receipt_serial: serialNumber };
  } catch (err) {
    console.error("Failed to send vote confirmation receipt:", err);
    return { receipt_sent: false, receipt_serial: serialNumber };
  }
}
