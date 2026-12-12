// Play/App Store reviewer bypass
// Emails listed in REVIEWER_EMAILS (comma-separated, case-insensitive) always get
// full premium access and are never downgraded to FREE.

export const REVIEWER_PREMIUM = {
  isSubscribe: true,
  planType: "YEARLY",
  expireTime: "2099-12-31T23:59:59.000Z",
  messageLimit: 0,
  imageLimit: 0,
};

const getReviewerEmails = (): string[] =>
  (process.env.REVIEWER_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

export const isReviewerEmail = (email?: string): boolean => {
  if (!email) return false;
  return getReviewerEmails().includes(email.trim().toLowerCase());
};

// True when the user record is missing any of the REVIEWER_PREMIUM values.
export const needsReviewerPremium = (user: any): boolean =>
  !!user &&
  Object.entries(REVIEWER_PREMIUM).some(([k, v]) => user[k] !== v);
