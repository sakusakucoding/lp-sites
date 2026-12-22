import type { NextConfig } from "next";

// サーバーを使わない静的サイト。回答は端末の外に出ない
const nextConfig: NextConfig = { output: "export" };

export default nextConfig;
