// The prototype's sample NDA terms: shown when signing (components/property/nda-dialog.tsx)
// and printed on the signature record (lib/nda-pdf.ts), so the two can't drift apart.

export const ndaIntro = (organisation: string) =>
  `${organisation} (“the Recipient”) will receive confidential information about this opportunity from Knight Frank LLP, acting for the vendor.`;

export const NDA_TERMS = [
  "1. The Recipient will keep all information confidential and use it only to evaluate a possible purchase.",
  "2. Information may be shared only with the Recipient's directors, employees and professional advisers who need it, and who are bound by the same obligations.",
  "3. The Recipient will not contact the vendor, tenants or property staff except through Knight Frank.",
  "4. On request, all information will be returned or destroyed. These obligations last for two years.",
];
