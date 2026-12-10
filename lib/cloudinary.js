
import crypto from "crypto";

function getCloudinaryConfig() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      "Cloudinary configuration missing. Check CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in Vercel."
    );
  }

  return {
    cloudName,
    apiKey,
    apiSecret,
  };
}

export function getCloudinaryUploadSignature({
  folder,
  publicId,
  timestamp,
}) {
  const { cloudName, apiKey, apiSecret } =
    getCloudinaryConfig();

  const parameters = {
    folder,
    public_id: publicId,
    timestamp: String(timestamp),
  };

  const signatureString = Object.keys(parameters)
    .sort()
    .map(
      (key) => `${key}=${parameters[key]}`
    )
    .join("&");

  const signature = crypto
    .createHash("sha1")
    .update(signatureString + apiSecret)
    .digest("hex");

  return {
    cloudName,
    apiKey,
    timestamp,
    folder,
    publicId,
    signature,
  };
}
