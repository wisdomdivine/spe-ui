import { getSupabaseServer } from "./supabase-server";

export interface GuestBranding {
  id: string;
  organization_name: string;
  organization_acronym: string;
  organization_full_name: string;
  logo_url: string;
  cobranding_title: string;
  hero_title: string;
  hero_description: string;
  portal_badge: string;
  auth_badge: string;
  faculty_name: string;
  electoral_commission_name?: string;
  email_sender_name?: string;
  hide_completed_elections?: boolean;
  pdf_header_title?: string;
  pdf_commission_title?: string;
  pdf_institution_title?: string;
  pdf_primary_color?: string;
  pdf_watermark_url?: string;
  created_at?: string;
  updated_at?: string;
}

export const DEFAULT_GUEST_BRANDING: GuestBranding = {
  id: "default",
  organization_name: "Guest Electoral Session",
  organization_acronym: "Guest",
  organization_full_name: "Guest Electoral Session, University of Ibadan",
  logo_url: "/guest-logo.svg",
  cobranding_title: "SPE UI x Guest",
  hero_title: "Guest Voting,\nSecure & Direct.",
  hero_description: "Official guest electoral portal provided in collaboration with partner organizations and student associations, University of Ibadan.",
  portal_badge: "Official Guest Electoral Portal",
  auth_badge: "Guest Voter Verification",
  faculty_name: "Guest Session",
  electoral_commission_name: "",
  email_sender_name: "SEMS",
  hide_completed_elections: false,
  pdf_header_title: "",
  pdf_commission_title: "INDEPENDENT ELECTORAL COMMISSION",
  pdf_institution_title: "UNIVERSITY OF IBADAN",
  pdf_primary_color: "#B40F69",
  pdf_watermark_url: "",
};

export async function fetchGuestBrandingServer(): Promise<GuestBranding> {
  try {
    const supabase = getSupabaseServer();
    const { data, error } = await supabase
      .from("guest_branding")
      .select("*")
      .eq("id", "default")
      .maybeSingle();

    if (error || !data) {
      return DEFAULT_GUEST_BRANDING;
    }

    return {
      ...DEFAULT_GUEST_BRANDING,
      ...data,
    };
  } catch {
    return DEFAULT_GUEST_BRANDING;
  }
}

/** Resolve guest electoral commission name for inside email bodies and sign-offs. */
export function resolveGuestCommissionName(profile?: {
  electoral_commission_name?: string | null;
  email_sender_name?: string | null;
  organization_name?: string | null;
  faculty_name?: string | null;
} | null): string {
  const commission = profile?.electoral_commission_name?.trim() || "";
  if (commission) return commission;

  const sender = profile?.email_sender_name?.trim() || "";
  if (sender && sender.toLowerCase() !== "sems") return sender;

  const org = profile?.organization_name?.trim() || "";
  if (org && org.toLowerCase() !== "guest electoral session") return org;

  const faculty = profile?.faculty_name?.trim() || "";
  if (faculty && faculty.toLowerCase() !== "guest session") return faculty;

  return sender || "SEMS";
}
