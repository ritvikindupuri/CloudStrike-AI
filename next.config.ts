import type {NextConfig} from 'next';

/**
 * Baseline security headers.
 *
 * Deliberately does not set a Content-Security-Policy yet: the app ships inline
 * Next.js bootstrap scripts and inline styles, so a CSP needs a nonce/hash setup
 * first. See docs/SECURITY_FIXES.md ("Follow-up" section).
 */
const securityHeaders = [
  // Stop browsers from MIME-sniffing responses away from the declared type.
  {key: 'X-Content-Type-Options', value: 'nosniff'},
  // Do not allow the app to be framed by other origins (clickjacking).
  {key: 'X-Frame-Options', value: 'SAMEORIGIN'},
  // Keep full URLs (which can contain tokens) out of cross-origin Referer headers.
  {key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin'},
  // The live feed needs camera + microphone on this origin; deny everything else.
  {
    key: 'Permissions-Policy',
    value: 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=()',
  },
  // Firebase App Hosting serves over HTTPS; ask browsers to stay on it.
  {key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains'},
];

const nextConfig: NextConfig = {
  // Do not advertise the framework via the X-Powered-By response header.
  poweredByHeader: false,
  // TODO(security): the codebase currently has unresolved type errors (see
  // docs/SECURITY_FIXES.md). Remove this once `npm run typecheck` is clean so
  // type mistakes fail the build instead of shipping.
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'placehold.co',
        port: '',
        pathname: '/**',
      },
    ],
  },
};

export default nextConfig;
