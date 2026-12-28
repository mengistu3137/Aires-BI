const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export const buildPasswordResetEmail = ({ name, email, resetUrl, loginUrl, expiresInMinutes }) => {
  const steps = [
    'Click the "Reset my password" button in this email. If the button does not work, copy the link below and paste it into your browser.',
    "On the page that opens, type a new password in the New password field. Use at least 8 characters. A mix of letters, numbers, and symbols is safest.",
    "Type the same password again in the Confirm new password field.",
    'Click "Reset password".',
    `Go to the Aires BI sign-in page (${loginUrl}) and sign in with your email or phone number and your new password.`,
  ];

  const subject = "Reset your Aires BI password";

  const text = [
    `Hello ${name},`,
    "",
    `We received a request to reset the password for your Aires BI account (${email}).`,
    "",
    "How to reset your password:",
    ...steps.map((step, index) => `${index + 1}. ${step}`),
    "",
    "Your password reset link:",
    resetUrl,
    "",
    `This link expires in ${expiresInMinutes} minutes and can be used only once. If it expires, open the sign-in page and choose "Forgot password?" again.`,
    "After you reset your password, any devices that were signed in to your account will be signed out.",
    "",
    "If you did not ask to reset your password, you can ignore this email. Your current password will stay the same.",
    "",
    "This is an automated message. Please do not reply to this email.",
    "Aires Communication PLC",
  ].join("\n");

  const safeUrl = escapeHtml(resetUrl);
  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#1e293b;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;">
            <tr>
              <td style="padding:24px 28px 8px;font-size:24px;font-weight:900;">
                <span style="color:#A41821;">AIRES</span><span style="color:#017C4D;">BI</span>
              </td>
            </tr>
            <tr>
              <td style="padding:8px 28px 24px;font-size:14px;line-height:1.6;">
                <h1 style="margin:0 0 12px;font-size:18px;color:#0f172a;">Reset your password</h1>
                <p style="margin:0 0 12px;">Hello ${escapeHtml(name)},</p>
                <p style="margin:0 0 16px;">We received a request to reset the password for your Aires BI account (<strong>${escapeHtml(email)}</strong>).</p>
                <p style="margin:0 0 20px;">
                  <a href="${safeUrl}" style="display:inline-block;background:#A41821;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:8px;">Reset my password</a>
                </p>
                <p style="margin:0 0 6px;font-weight:bold;color:#0f172a;">How to reset your password</p>
                <ol style="margin:0 0 16px;padding-left:20px;">
                  ${steps.map((step) => `<li style="margin-bottom:6px;">${escapeHtml(step)}</li>`).join("\n                  ")}
                </ol>
                <p style="margin:0 0 4px;color:#475569;">Your password reset link:</p>
                <p style="margin:0 0 16px;word-break:break-all;"><a href="${safeUrl}" style="color:#A41821;">${safeUrl}</a></p>
                <p style="margin:0 0 12px;">This link expires in <strong>${expiresInMinutes} minutes</strong> and can be used only once. If it expires, open the sign-in page and choose "Forgot password?" again.</p>
                <p style="margin:0 0 12px;">After you reset your password, any devices that were signed in to your account will be signed out.</p>
                <p style="margin:0;color:#475569;">If you did not ask to reset your password, you can ignore this email. Your current password will stay the same.</p>
              </td>
            </tr>
            <tr>
              <td style="padding:14px 28px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
                This is an automated message. Please do not reply to this email.<br />Aires Communication PLC
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
};
