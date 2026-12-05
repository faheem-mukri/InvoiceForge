const WISE_API = "https://api.wise.com/v1";

/**
 * Verifies a Wise API token by listing the user's Wise profiles.
 */
async function verifyWiseCredentials(apiToken) {
  if (!apiToken) throw new Error("WISE_CREDENTIALS_REQUIRED");

  let res;
  try {
    res = await fetch(`${WISE_API}/profiles`, {
      method: "GET",
      headers: { Authorization: `Bearer ${apiToken}` },
      signal: AbortSignal.timeout(12000),
    });
  } catch (err) {
    console.error("Wise verification request failed:", err.message);
    throw new Error("WISE_UNREACHABLE");
  }

  if (res.status === 401 || res.status === 403) {
    throw new Error("WISE_INVALID_CREDENTIALS");
  }
  if (!res.ok) {
    throw new Error(`WISE_API_ERROR: ${res.status}`);
  }

  const profiles = await res.json().catch(() => []);
  const primary = Array.isArray(profiles)
    ? profiles.find((p) => p.type === "business") || profiles[0]
    : null;

  if (!primary?.id) {
    throw new Error("WISE_NO_PROFILES");
  }

  return {
    profileId: String(primary.id),
    type: primary.type,
    name: primary.details?.name || primary.details?.firstName || null,
  };
}

module.exports = { verifyWiseCredentials };
