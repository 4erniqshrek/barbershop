import type { NextConfig } from "next";

const config: NextConfig = {
  redirects: async () => [{ source: "/", destination: "/bg", permanent: false }],
};

export default config;
