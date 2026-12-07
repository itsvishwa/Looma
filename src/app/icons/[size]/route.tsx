import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";

export async function GET(request: NextRequest, { params }: RouteContext<"/icons/[size]">) {
  const { size: raw } = await params;
  const size = raw === "512" ? 512 : raw === "180" ? 180 : 192;
  const maskable = request.nextUrl.searchParams.has("maskable");
  const s = size / 64;
  const inner = maskable ? 0.7 : 1;
  return new ImageResponse(
    (
      <div
        style={{
          width: size,
          height: size,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#e3eeea",
          borderRadius: maskable || size === 180 ? 0 : 16 * s,
        }}
      >
        <svg width={size * inner} height={size * inner} viewBox="0 0 64 64">
          <circle cx="32" cy="34" r="14" fill="none" stroke="#5e8c7e" strokeWidth="5" />
          <path d="M17 34c6-9 24-9 30 0" fill="none" stroke="#5e8c7e" strokeWidth="5" strokeLinecap="round" />
        </svg>
      </div>
    ),
    { width: size, height: size, headers: { "Cache-Control": "public, max-age=604800, immutable" } },
  );
}
