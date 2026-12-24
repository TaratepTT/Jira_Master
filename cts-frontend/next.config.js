/** @type {import('next').NextConfig} */
const nextConfig = {
  // the old "report history" page was the same list as the first page
  async redirects() { return [{ source: '/history', destination: '/', permanent: false }] },
}
module.exports = nextConfig
