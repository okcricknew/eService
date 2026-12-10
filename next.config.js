/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/:pdfName([a-zA-Z0-9._-]+\\.pdf)",
          destination: "/api/pdf/:pdfName",
        },
      ],
    };
  },
};

module.exports = nextConfig;
