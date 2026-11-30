import nodemailer from "nodemailer";
import { Resend } from "resend";

const resendClient = process.env.RESEND_API_KEY
  ? new Resend(process.env.RESEND_API_KEY)
  : null;

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "smtp.hostinger.com",
  port: parseInt(process.env.SMTP_PORT || "465", 10),
  secure: true, // SSL/TLS on port 465
  pool: true,
  maxConnections: 5,
  maxMessages: 100,
  auth: {
    user: process.env.SMTP_USER || "info@speui.org",
    pass: process.env.SMTP_PASS || "",
  },
});

const SMTP_EMAIL = process.env.SMTP_USER || "info@speui.org";
function formatFromAddress(senderName?: string | null): string {
  const clean = (senderName || "SPE-UI").replace(/["\r\n<>]/g, "").trim() || "SPE-UI";
  return `"${clean}" <${SMTP_EMAIL}>`;
}
const FROM_ADDRESS = formatFromAddress("SPE-UI");

/**
 * Send an OTP verification email for election voting.
 */
export async function sendOtpEmail({
  to,
  voterName,
  otp,
  electionTitle,
  senderName,
  footerText,
}: {
  to: string;
  voterName: string;
  otp: string;
  electionTitle: string;
  senderName?: string;
  footerText?: string;
}) {
  const displaySender = (senderName || "SPE-UI").replace(/["\r\n<>]/g, "").trim() || "SPE-UI";
  const fromAddress = formatFromAddress(displaySender);
  const headingLabel = `${displaySender} Election`;
  const footerLabel =
    footerText?.trim() ||
    (senderName
      ? displaySender
      : "Society of Petroleum Engineers, University of Ibadan Student Chapter");

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0; padding:0; background:#ffffff; font-family:Arial,Helvetica,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff; padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="480" cellpadding="0" cellspacing="0" style="background:#ffffff;">
          <tr>
            <td style="padding:0 0 24px;">
              <p style="margin:0; font-size:18px; font-weight:700; color:#111827;">${headingLabel}</p>
              <p style="margin:4px 0 0; font-size:13px; color:#6B7280;">${electionTitle}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:0 0 16px;">
              <p style="margin:0; font-size:14px; color:#111827;">Hi ${voterName},</p>
            </td>
          </tr>
          <tr>
            <td style="padding:0 0 24px;">
              <p style="margin:0; font-size:14px; color:#374151; line-height:1.6;">
                Use the code below to verify your identity and access the voting booth. This code is valid for 10 minutes.
              </p>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:0 0 24px;">
              <table cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background:#F3F4F6; border-radius:8px; padding:16px 32px; text-align:center;">
                    <span style="font-size:32px; font-weight:700; letter-spacing:8px; color:#111827; font-family:monospace;">${otp}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:0 0 24px;">
              <p style="margin:0; font-size:13px; color:#6B7280; line-height:1.5;">
                If you did not request this code, please ignore this email. Your vote is anonymous and no one can see who you voted for.
              </p>
            </td>
          </tr>
          <tr>
            <td style="border-top:1px solid #E5E7EB; padding:16px 0 0;">
              <p style="margin:0; font-size:12px; color:#9CA3AF;">
                ${footerLabel}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

  const text = [
    `${headingLabel}: ${electionTitle}`,
    ``,
    `Hi ${voterName},`,
    ``,
    `Your verification code is: ${otp}`,
    ``,
    `This code is valid for 10 minutes. Enter it on the voting page to continue.`,
    ``,
    `If you did not request this code, please ignore this email.`,
    ``,
    footerLabel,
  ].join("\n");

  if (resendClient) {
    try {
      const { error } = await resendClient.emails.send({
        from: fromAddress,
        to: [to],
        subject: `Your voting verification code: ${otp}`,
        text,
        html,
      });
      if (!error) return;
      console.error("Resend sendOtpEmail error, falling back to SMTP:", error);
    } catch (resendErr) {
      console.error("Resend threw in sendOtpEmail, falling back to SMTP:", resendErr);
    }
  }

  await transporter.sendMail({
    from: fromAddress,
    to,
    subject: `Your voting verification code: ${otp}`,
    text,
    html,
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeHexColor(color?: string | null, fallback = "#0B4F6C"): string {
  return color && /^#[0-9a-fA-F]{3,8}$/.test(color.trim()) ? color.trim() : fallback;
}

export interface VoteReceiptSelection {
  positionTitle: string;
  selectionsText: string;
}

/**
 * Send an optional post-vote confirmation receipt email summarizing the serial number
 * and the selections the voter just submitted.
 */
export async function sendVoteReceiptEmail({
  to,
  electionTitle,
  serialNumber,
  selections,
  accentColor = "#1E40AF",
  bannerTitle,
  logoUrl,
  senderName,
  teamSignature,
  poweredByText = "Powered by SEMS",
}: {
  to: string;
  electionTitle: string;
  serialNumber: string;
  selections: VoteReceiptSelection[];
  accentColor?: string;
  bannerTitle?: string;
  logoUrl?: string | null;
  senderName?: string;
  teamSignature?: string;
  poweredByText?: string;
}) {
  const displaySender = (senderName || "SPE-UI").replace(/["\r\n<>]/g, "").trim() || "SPE-UI";
  const fromAddress = formatFromAddress(displaySender);
  const safeAccent = sanitizeHexColor(accentColor, "#1E40AF");
  const safeTitle = escapeHtml(electionTitle || "Election");
  const safeSerial = escapeHtml(serialNumber);
  const safeBannerTitle = escapeHtml(bannerTitle?.trim() || displaySender);
  const safeTeamSignature = escapeHtml(teamSignature?.trim() || displaySender);
  const safePoweredBy = escapeHtml(poweredByText?.trim() || "Powered by SEMS");

  const cleanLogo =
    logoUrl &&
    /^https:\/\//i.test(logoUrl.trim()) &&
    !/\.svg(\?.*)?$/i.test(logoUrl.trim())
      ? logoUrl.trim()
      : null;

  const selectionsHtml = selections
    .map(
      (item, index) => `
      <tr>
        <td style="padding:12px 16px; background:#FFFFFF; ${index > 0 ? "border-top:1px solid #E2E8F0;" : ""}">
          <p style="margin:0; font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.6px; color:#64748B;">${escapeHtml(item.positionTitle)}</p>
          <p style="margin:4px 0 0; font-size:14px; font-weight:700; color:#0F172A; line-height:1.45;">${escapeHtml(item.selectionsText)}</p>
        </td>
      </tr>`
    )
    .join("");

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Ballot Receipt: ${safeTitle}</title>
</head>
<body style="margin:0; padding:0; background:#F1F5F9; font-family:Arial,Helvetica,sans-serif; color:#0F172A;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F1F5F9; padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px; background:#FFFFFF; border-radius:14px; overflow:hidden; border:1px solid #E2E8F0; border-top:4px solid ${safeAccent};">
          <tr>
            <td style="padding:22px 24px 18px; background:#FFFFFF; border-bottom:1px solid #E2E8F0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  ${
                    cleanLogo
                      ? `<td width="44" style="vertical-align:middle; padding-right:12px;">
                          <img src="${escapeHtml(cleanLogo)}" alt="${safeBannerTitle}" width="38" height="38" style="display:block; width:38px; height:38px; object-fit:contain; border-radius:8px; border:1px solid #E2E8F0; background:#FFFFFF; padding:2px;" />
                        </td>`
                      : ""
                  }
                  <td style="vertical-align:middle;">
                    <p style="margin:0; font-size:10px; font-weight:700; letter-spacing:1.1px; text-transform:uppercase; color:#64748B;">${safeBannerTitle}</p>
                    <h1 style="margin:3px 0 0; font-size:17px; font-weight:800; line-height:1.3; color:#0F172A;">Ballot Confirmation Receipt</h1>
                  </td>
                  <td align="right" style="vertical-align:middle; padding-left:8px;">
                    <span style="display:inline-block; padding:4px 10px; border-radius:999px; background:#ECFDF5; border:1px solid #A7F3D0; font-size:10px; font-weight:800; letter-spacing:0.8px; text-transform:uppercase; color:#047857;">Recorded</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 24px 20px; background:#FFFFFF;">
              <p style="margin:0 0 8px; font-size:15px; font-weight:700; line-height:1.5; color:#0F172A;">
                Thanks for participating in the election.
              </p>
              <p style="margin:0 0 20px; font-size:13px; line-height:1.55; color:#475569;">
                Your ballot has been recorded anonymously. Keep this receipt for your records.
              </p>

              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px; background:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px;">
                <tr>
                  <td style="padding:14px 16px; vertical-align:top;">
                    <p style="margin:0; font-size:10px; font-weight:700; letter-spacing:0.9px; text-transform:uppercase; color:#64748B;">Election</p>
                    <p style="margin:4px 0 0; font-size:14px; font-weight:700; color:#0F172A; line-height:1.35;">${safeTitle}</p>
                  </td>
                  <td align="right" style="padding:14px 16px; vertical-align:top; border-left:1px solid #E2E8F0; width:125px;">
                    <p style="margin:0; font-size:10px; font-weight:700; letter-spacing:0.9px; text-transform:uppercase; color:#64748B;">Serial Number</p>
                    <p style="margin:4px 0 0; font-size:18px; font-weight:800; color:${safeAccent}; font-family:monospace; line-height:1.2;">${safeSerial}</p>
                  </td>
                </tr>
              </table>

              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px; border:1px solid #E2E8F0; border-radius:10px; overflow:hidden;">
                <tr>
                  <td style="padding:10px 16px; background:#F1F5F9; border-bottom:1px solid #E2E8F0;">
                    <p style="margin:0; font-size:10px; font-weight:800; letter-spacing:1px; text-transform:uppercase; color:#475569;">Recorded Selections</p>
                  </td>
                </tr>
                ${
                  selectionsHtml ||
                  `<tr><td style="padding:12px 16px; background:#FFFFFF;"><p style="margin:0; font-size:13px; color:#64748B;">No candidate selections recorded.</p></td></tr>`
                }
              </table>

              <p style="margin:0 0 4px; font-size:13px; line-height:1.55; color:#475569;">
                Thank you,
              </p>
              <p style="margin:0; font-size:14px; font-weight:700; line-height:1.5; color:#0F172A;">
                ${safeTeamSignature}
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#F8FAFC; border-top:1px solid #E2E8F0; padding:14px 24px; text-align:center;">
              <p style="margin:0; font-size:11px; font-weight:700; letter-spacing:0.6px; color:#64748B;">
                ${safePoweredBy}
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

  const textSelections = selections
    .map((item) => `${item.positionTitle}: ${item.selectionsText}`)
    .join("\n");

  const text = [
    `Ballot Confirmation Receipt: ${electionTitle}`,
    ``,
    `Thanks for participating in the election.`,
    `Serial Number: ${serialNumber}`,
    ``,
    `Recorded Selections:`,
    textSelections,
    ``,
    `Thank you,`,
    teamSignature?.trim() || displaySender,
    ``,
    poweredByText?.trim() || `Powered by SEMS`,
  ].join("\n");

  const subject = `Ballot Confirmation Receipt: ${electionTitle}`;

  if (resendClient) {
    try {
      const { error } = await resendClient.emails.send({
        from: fromAddress,
        to: [to],
        subject,
        text,
        html,
      });
      if (!error) return;
      console.error("Resend sendVoteReceiptEmail error, falling back to SMTP:", error);
    } catch (resendErr) {
      console.error("Resend threw in sendVoteReceiptEmail, falling back to SMTP:", resendErr);
    }
  }

  await transporter.sendMail({
    from: fromAddress,
    to,
    subject,
    text,
    html,
  });
}

/**
 * Generic email sender for other use cases.
 */
export async function sendEmail({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}) {
  if (resendClient) {
    try {
      const { error } = await resendClient.emails.send({
        from: FROM_ADDRESS,
        to: [to],
        subject,
        html,
      });
      if (!error) return;
      console.error("Resend sendEmail error, falling back to SMTP:", error);
    } catch (resendErr) {
      console.error("Resend threw in sendEmail, falling back to SMTP:", resendErr);
    }
  }

  await transporter.sendMail({
    from: FROM_ADDRESS,
    to,
    subject,
    html,
  });
}

/**
 * Send ticket invite email for the 3-day event.
 */
export async function sendTicketEmail({
  to,
  name,
  department,
  registrationId,
  accessCode,
  selectedDays,
}: {
  to: string;
  name: string;
  department: string;
  registrationId: string;
  accessCode: string;
  selectedDays: string;
}) {
  const shortId = registrationId.substring(0, 8).toUpperCase();
  const hasDay1 = selectedDays.includes("Day 1");
  const hasDay2 = selectedDays.includes("Day 2");
  const hasDay3 = selectedDays.includes("Day 3");
  const hasDay4 = selectedDays.includes("Day 4");
  const hasDay5 = selectedDays.includes("Day 5");

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0; padding:0; background:#f3f4f6; font-family:Arial,Helvetica,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6; padding:40px 16px;">
    <tr>
      <td align="center">
        <!-- TICKET CONTAINER TABLE -->
        <table width="480" cellpadding="0" cellspacing="0" style="border-collapse:collapse; background:transparent;">
          
          <!-- TOP CARD -->
          <tr>
            <td style="padding:0;">
              <table width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff; border-radius:24px 24px 0 0; border:1px solid #cbd5e1; border-bottom:none; border-collapse:collapse;">
                <!-- Header block -->
                <tr>
                  <td style="padding:28px 32px 20px; background:#0f172a; border-radius:22px 22px 0 0; text-align:center;">
                    <p style="margin:0; font-size:10px; font-weight:800; letter-spacing:3px; color:#38bdf8; text-transform:uppercase;">SPE UI Student Chapter</p>
                    <h2 style="margin:6px 0 0; font-size:20px; font-weight:900; color:#ffffff; letter-spacing:0.5px;">INDUSTRY WEEK 2026</h2>
                    <p style="margin:4px 0 0; font-size:10px; font-weight:700; color:#94a3b8; letter-spacing:1px; text-transform:uppercase;">Official Event Ticket Invite</p>
                  </td>
                </tr>

                <!-- Boarding Pass Transition Header -->
                <tr>
                  <td style="padding:28px 32px 20px;">
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td width="40%">
                          <p style="margin:0; font-size:10px; font-weight:800; color:#94a3b8; text-transform:uppercase; letter-spacing:1px;">FROM</p>
                          <p style="margin:4px 0 0; font-size:20px; font-weight:900; color:#0f172a; line-height:1.2;">SPE UI</p>
                          <p style="margin:2px 0 0; font-size:11px; font-weight:700; color:#475569; white-space:nowrap;">Department of PE</p>
                        </td>
                        <td width="20%" align="center" style="vertical-align:middle;">
                          <div style="background:#f1f5f9; color:#475569; font-size:9px; font-weight:800; padding:6px 12px; border-radius:20px; text-transform:uppercase; letter-spacing:1px; display:inline-block; white-space:nowrap; border:1px solid #e2e8f0;">
                            5 DAYS
                          </div>
                        </td>
                        <td width="40%" align="right">
                          <p style="margin:0; font-size:10px; font-weight:800; color:#94a3b8; text-transform:uppercase; letter-spacing:1px;">TO</p>
                          <p style="margin:4px 0 0; font-size:20px; font-weight:900; color:#0f172a; line-height:1.2;">PLLT ROOM</p>
                          <p style="margin:2px 0 0; font-size:11px; font-weight:700; color:#475569; white-space:nowrap;">University of Ibadan</p>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>

                <!-- Grid Details block (2 rows of dynamic selected day highlight opacity to prevent smushing) -->
                <tr>
                  <td style="padding:0 32px 24px;">
                    <table width="100%" cellpadding="12" cellspacing="0" style="background:#f8fafc; border-radius:16px; border:1px solid #e2e8f0; border-collapse:collapse;">
                      <!-- Row 1: Day 1 - 3 -->
                      <tr style="border-bottom:1px solid #e2e8f0;">
                        <!-- Day 1 Column -->
                        <td width="33%" align="left" style="padding:12px; ${hasDay1 ? '' : 'opacity:0.35;'}">
                          <p style="margin:0; font-size:9px; font-weight:800; color:${hasDay1 ? '#94a3b8' : '#cbd5e1'}; text-transform:uppercase;">Day 1 (Sep 14)</p>
                          <p style="margin:4px 0 0; font-size:12px; font-weight:800; color:${hasDay1 ? '#0f172a' : '#cbd5e1'};">09:00 AM</p>
                        </td>
                        <!-- Day 2 Column -->
                        <td width="33%" align="left" style="border-left:1px solid #e2e8f0; padding:12px 12px 12px 16px; ${hasDay2 ? '' : 'opacity:0.35;'}">
                          <p style="margin:0; font-size:9px; font-weight:800; color:${hasDay2 ? '#94a3b8' : '#cbd5e1'}; text-transform:uppercase;">Day 2 (Sep 15)</p>
                          <p style="margin:4px 0 0; font-size:12px; font-weight:800; color:${hasDay2 ? '#0f172a' : '#cbd5e1'};">09:00 AM</p>
                        </td>
                        <!-- Day 3 Column -->
                        <td width="34%" align="left" style="border-left:1px solid #e2e8f0; padding:12px 12px 12px 16px; ${hasDay3 ? '' : 'opacity:0.35;'}">
                          <p style="margin:0; font-size:9px; font-weight:800; color:${hasDay3 ? '#94a3b8' : '#cbd5e1'}; text-transform:uppercase;">Day 3 (Sep 16)</p>
                          <p style="margin:4px 0 0; font-size:12px; font-weight:800; color:${hasDay3 ? '#0f172a' : '#cbd5e1'};">09:00 AM</p>
                        </td>
                      </tr>
                      <!-- Row 2: Day 4 - 5 -->
                      <tr>
                        <!-- Day 4 Column -->
                        <td width="33%" align="left" style="padding:12px; ${hasDay4 ? '' : 'opacity:0.35;'}">
                          <p style="margin:0; font-size:9px; font-weight:800; color:${hasDay4 ? '#94a3b8' : '#cbd5e1'}; text-transform:uppercase;">Day 4 (Sep 17)</p>
                          <p style="margin:4px 0 0; font-size:12px; font-weight:800; color:${hasDay4 ? '#0f172a' : '#cbd5e1'};">09:00 AM</p>
                        </td>
                        <!-- Day 5 Column -->
                        <td width="33%" align="left" style="border-left:1px solid #e2e8f0; padding:12px 12px 12px 16px; ${hasDay5 ? '' : 'opacity:0.35;'}">
                          <p style="margin:0; font-size:9px; font-weight:800; color:${hasDay5 ? '#94a3b8' : '#cbd5e1'}; text-transform:uppercase;">Day 5 (Sep 18)</p>
                          <p style="margin:4px 0 0; font-size:12px; font-weight:800; color:${hasDay5 ? '#0f172a' : '#cbd5e1'};">09:00 AM</p>
                        </td>
                        <!-- Spacer cell -->
                        <td width="34%" style="border-left:1px solid #e2e8f0; padding:12px;">&nbsp;</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- MIDDLE NOTCH & CONNECTION ROW -->
          <tr>
            <td style="padding:0;">
              <table width="100%" cellpadding="0" cellspacing="0" style="background:transparent; border-collapse:collapse; margin-top:-1px; margin-bottom:-1px;">
                <tr>
                  <!-- Left Notch -->
                  <td width="16" style="background:#f3f4f6; height:24px; border-radius:0 12px 12px 0; border:1px solid #cbd5e1; border-left:none;">&nbsp;</td>
                  <!-- Dashed Connection -->
                  <td style="background:#ffffff; height:24px; vertical-align:middle; padding:0 8px;">
                    <div style="border-top:2px dashed #cbd5e1; height:1px; line-height:1px; font-size:1px;">&nbsp;</div>
                  </td>
                  <!-- Right Notch -->
                  <td width="16" style="background:#f3f4f6; height:24px; border-radius:12px 0 0 12px; border:1px solid #cbd5e1; border-right:none;">&nbsp;</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- BOTTOM CARD -->
          <tr>
            <td style="padding:0;">
              <table width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff; border-radius:0 0 24px 24px; border:1px solid #cbd5e1; border-top:none; border-collapse:collapse;">
                <!-- Passenger Details -->
                <tr>
                  <td style="padding:24px 32px 32px;">
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td width="55%" style="vertical-align:top;">
                          <p style="margin:0; font-size:9px; font-weight:800; color:#94a3b8; text-transform:uppercase; letter-spacing:1px;">PASSENGER / ATTENDEE</p>
                          <p style="margin:4px 0 0; font-size:15px; font-weight:800; color:#0f172a;">${name}</p>
                          <p style="margin:2px 0 0; font-size:11px; font-weight:700; color:#475569;">${to}</p>
                        </td>
                        <td width="45%" style="vertical-align:top; padding-left:16px;">
                          <p style="margin:0; font-size:9px; font-weight:800; color:#94a3b8; text-transform:uppercase; letter-spacing:1px;">DEPARTMENT</p>
                          <p style="margin:4px 0 0; font-size:14px; font-weight:800; color:#0f172a; text-transform:uppercase;">${department}</p>
                        </td>
                      </tr>
                      <tr>
                        <td colspan="2" style="padding-top:20px;">
                          <p style="margin:0; font-size:9px; font-weight:800; color:#94a3b8; text-transform:uppercase; letter-spacing:1px;">ACCESS CODE</p>
                          <p style="margin:4px 0 0; font-size:16px; font-weight:900; color:#1e40af; font-family:monospace; letter-spacing:1.5px;">${accessCode}</p>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  const text = [
    `SPE UI STUDENT CHAPTER - INDUSTRY WEEK 2026`,
    `=========================================`,
    `5 DAY INVITE TICKET`,
    ``,
    `Attendee Name: ${name}`,
    `Email Address: ${to}`,
    `Department: ${department}`,
    `Access Code: ${accessCode}`,
    ``,
    `Access Details:`,
    `- Day 1 (Sept 14): ${hasDay1 ? "Registered" : "Not Registered"}`,
    `- Day 2 (Sept 15): ${hasDay2 ? "Registered" : "Not Registered"}`,
    `- Day 3 (Sept 16): ${hasDay3 ? "Registered" : "Not Registered"}`,
    `- Day 4 (Sept 17): ${hasDay4 ? "Registered" : "Not Registered"}`,
    `- Day 5 (Sept 18): ${hasDay5 ? "Registered" : "Not Registered"}`,
    ``,
    `Society of Petroleum Engineers, University of Ibadan Student Chapter`,
  ].join("\n");

  await transporter.sendMail({
    from: FROM_ADDRESS,
    to,
    subject: `Industry Week 2026 Event Ticket: ${name}`,
    text,
    html,
  });
}

/**
 * Send notification of registration details to ewansihapraise03@gmail.com.
 */
export async function sendAdminNotificationEmail({
  name,
  email,
  department,
  isSpeMember,
  isMembershipActive,
  whatsappNumber,
  accessCode,
  selectedDays,
}: {
  name: string;
  email: string;
  department: string;
  isSpeMember: boolean;
  isMembershipActive: boolean | null;
  whatsappNumber: string | null;
  accessCode: string;
  selectedDays: string;
}) {
  const membershipStatus = isSpeMember
    ? isMembershipActive
      ? "Active SPE Member"
      : "Inactive SPE Member"
    : "Guest (Waitlist)";

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
</head>
<body style="margin:0; padding:24px; background:#f9fafb; font-family:Arial,sans-serif; color:#1f2937;">
  <div style="max-width:600px; margin:0 auto; background:#ffffff; border:1px solid #e5e7eb; border-radius:12px; padding:32px;">
    <h2 style="margin:0 0 16px; font-size:20px; font-weight:bold; color:#111827;">New Event Registration</h2>
    <p style="margin:0 0 24px; font-size:14px; color:#4b5563;">A new attendee has successfully registered for Industry Week '26.</p>
    
    <table width="100%" cellpadding="8" cellspacing="0" style="border-collapse:collapse; font-size:14px;">
      <tr style="border-bottom:1px solid #f3f4f6;">
        <td width="35%" style="font-weight:bold; color:#6b7280; padding:12px 0;">Attendee Name</td>
        <td style="color:#111827; padding:12px 0;">${name}</td>
      </tr>
      <tr style="border-bottom:1px solid #f3f4f6;">
        <td style="font-weight:bold; color:#6b7280; padding:12px 0;">Email Address</td>
        <td style="color:#111827; padding:12px 0;">${email}</td>
      </tr>
      <tr style="border-bottom:1px solid #f3f4f6;">
        <td style="font-weight:bold; color:#6b7280; padding:12px 0;">Department</td>
        <td style="color:#111827; padding:12px 0;">${department}</td>
      </tr>
      <tr style="border-bottom:1px solid #f3f4f6;">
        <td style="font-weight:bold; color:#6b7280; padding:12px 0;">Membership</td>
        <td style="color:#111827; padding:12px 0;">${membershipStatus}</td>
      </tr>
      <tr style="border-bottom:1px solid #f3f4f6;">
        <td style="font-weight:bold; color:#6b7280; padding:12px 0;">WhatsApp Number</td>
        <td style="color:#111827; padding:12px 0;">${whatsappNumber || "Not provided"}</td>
      </tr>
      <tr style="border-bottom:1px solid #f3f4f6;">
        <td style="font-weight:bold; color:#6b7280; padding:12px 0;">Access Code</td>
        <td style="font-weight:bold; color:#1e40af; padding:12px 0; font-family:monospace; letter-spacing:1px;">${accessCode}</td>
      </tr>
      <tr style="border-bottom:1px solid #f3f4f6;">
        <td style="font-weight:bold; color:#6b7280; padding:12px 0;">Selected Days</td>
        <td style="color:#111827; padding:12px 0;">${selectedDays}</td>
      </tr>
    </table>
  </div>
</body>
</html>
  `.trim();

  const text = [
    `New Event Registration`,
    `Attendee Name: ${name}`,
    `Email Address: ${email}`,
    `Department: ${department}`,
    `Membership: ${membershipStatus}`,
    `WhatsApp Number: ${whatsappNumber || "Not provided"}`,
    `Access Code: ${accessCode}`,
    `Selected Days: ${selectedDays}`,
  ].join("\n");

  await transporter.sendMail({
    from: FROM_ADDRESS,
    to: "ewansihapraise03@gmail.com",
    subject: `New Event Registration: ${name}`,
    text,
    html,
  });
}
