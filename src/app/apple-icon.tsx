import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: 180, height: 180, display: "flex", alignItems: "center", justifyContent: "center", background: "#e3eeea" }}>
        <svg width="150" height="150" viewBox="0 0 64 64">
          <circle cx="32" cy="34" r="14" fill="none" stroke="#5e8c7e" strokeWidth="5" />
          <path d="M17 34c6-9 24-9 30 0" fill="none" stroke="#5e8c7e" strokeWidth="5" strokeLinecap="round" />
        </svg>
      </div>
    ),
    size,
  );
}
