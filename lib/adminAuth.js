import { adminAuth } from "./firebaseAdmin";

const SESSION_COOKIE_NAME = "__session";

function getConfiguredAdminUid() {
  return (
    process.env.ADMIN_UID ||
    process.env.NEXT_PUBLIC_ADMIN_UID ||
    ""
  );
}

export async function verifyAdminRequest(req) {
  const sessionCookie =
    req.cookies?.[SESSION_COOKIE_NAME] ||
    "";

  const adminUid = getConfiguredAdminUid();

  if (!sessionCookie || !adminUid) {
    return null;
  }

  try {
    const decoded = await adminAuth.verifySessionCookie(
      sessionCookie,
      true
    );

    if (decoded.uid !== adminUid) {
      return null;
    }

    return decoded;
  } catch {
    return null;
  }
}

export async function requireAdmin(req, res) {
  const user = await verifyAdminRequest(req);

  if (!user) {
    res.status(401).json({
      success: false,
      message: "Admin login required.",
    });
    return false;
  }

  return true;
}
