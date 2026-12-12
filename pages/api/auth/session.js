import { adminAuth } from "../../../lib/firebaseAdmin";

const COOKIE_NAME = "__session";
const EXPIRES_IN = 5 * 24 * 60 * 60 * 1000;

function getAdminUid() {
  return (
    process.env.ADMIN_UID ||
    process.env.NEXT_PUBLIC_ADMIN_UID ||
    ""
  );
}

function setSessionCookie(res, value, maxAge) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";

  res.setHeader(
    "Set-Cookie",
    `${COOKIE_NAME}=${value}; Max-Age=${maxAge}; Path=/; HttpOnly; SameSite=Lax${secure}`
  );
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "DELETE") {
    setSessionCookie(res, "", 0);

    return res.status(200).json({
      success: true,
      message: "Logged out.",
    });
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, DELETE");

    return res.status(405).json({
      success: false,
      message: "Method not allowed.",
    });
  }

  try {
    const { idToken } = req.body || {};

    if (typeof idToken !== "string" || !idToken) {
      return res.status(400).json({
        success: false,
        message: "Firebase ID token is required.",
      });
    }

    const adminUid = getAdminUid();

    if (!adminUid) {
      return res.status(500).json({
        success: false,
        message: "Admin UID is not configured on the server.",
      });
    }

    const decoded = await adminAuth.verifyIdToken(idToken, true);

    if (decoded.uid !== adminUid) {
      return res.status(403).json({
        success: false,
        message: "Is account ko admin access nahi hai.",
      });
    }

    const sessionCookie = await adminAuth.createSessionCookie(
      idToken,
      { expiresIn: EXPIRES_IN }
    );

    setSessionCookie(
      res,
      sessionCookie,
      Math.floor(EXPIRES_IN / 1000)
    );

    return res.status(200).json({
      success: true,
      message: "Admin session created.",
    });
  } catch (error) {
    console.error("Admin session error:", error);

    return res.status(401).json({
      success: false,
      message: "Login session verify nahi ho paaya.",
    });
  }
}
