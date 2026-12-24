import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 縮小したスクショを送れる大きさにする（既定は 1MB）
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
};

export default nextConfig;
