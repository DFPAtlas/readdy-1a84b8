/**
 * The From line used when a wedding has no verified address of its own:
 * the couple's names, sent from Vowora's own sending domain.
 */
export function voworaInvitationSender(
  partnerOne: string | null | undefined,
  partnerTwo: string | null | undefined,
  domain: string,
): string {
  const names = [partnerOne, partnerTwo]
    // deno-lint-ignore no-control-regex
    // eslint-disable-next-line no-control-regex
    .map((name) => (name || "").replace(/[<>"\\\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" & ");
  // Quoted so commas, dots and brackets in a name cannot break the header.
  return `"${names || "Wedding invitation"}" <noreply@${domain}>`;
}
