
/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/:pdfName.pdf",
          destination: "/api/pdf/:pdfName",
        },
      ],
    };
  },
};

module.exports = nextConfig;
