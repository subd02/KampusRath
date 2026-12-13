export default {
  devIndicators: false,
  poweredByHeader: false,
  outputFileTracingRoot: process.cwd(),
  ...(process.env.NEXT_PUBLIC_KR_HOSTED === '1' && { output: 'export', distDir: '.next-hosted' }),
};
