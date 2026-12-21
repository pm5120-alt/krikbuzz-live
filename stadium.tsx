import React from "react";
export function Stadium() {
  return (
    <svg
      aria-hidden="true"
      className="art"
      viewBox="0 0 1100 300"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <radialGradient id="sky">
          <stop stopColor="#247668" />
          <stop offset="1" stopColor="#093832" />
        </radialGradient>
        <radialGradient id="glow">
          <stop stopColor="#eeffcd" stopOpacity=".65" />
          <stop offset="1" stopColor="#cefff0" stopOpacity="0" />
        </radialGradient>
        <pattern id="fans" width="25" height="12" patternUnits="userSpaceOnUse">
          <path
            d="M2 2h2m6 6h3m8-6h1"
            stroke="#eaffcf"
            strokeWidth="2"
            opacity=".38"
          />
        </pattern>
        <pattern id="lights" width="8" height="8" patternUnits="userSpaceOnUse">
          <circle cx="4" cy="4" r="3" fill="#f8ffcf" />
        </pattern>
      </defs>
      <rect width="1100" height="300" fill="url(#sky)" />
      {[false, true].map((r) => (
        <g key={String(r)} transform={r ? "translate(1100) scale(-1 1)" : ""}>
          <path
            fill="#052d2a"
            d="M0 128l30 12v-9h34v20h10v-37h18v51h8v-16h14v20h52v13h31v-25h13v37h4v-17h30v17l192 45H0Z"
          />
          <g transform="translate(43 60) rotate(-17)">
            <path
              d="M-5 16v150h10V16M-5 25l10 15-10 15 10 15-10 15 10 15"
              stroke="#6e9991"
              fill="none"
              strokeWidth="2"
            />
            <circle r="98" fill="url(#glow)" />
            <rect x="-32" y="-16" width="64" height="32" fill="url(#lights)" />
          </g>
          <path d="M0 142Q200 232 550 223V300H0" fill="#072622" />
          <path
            d="M0 144Q200 232 550 223M0 183Q220 249 550 245"
            stroke="#538b80"
            strokeWidth="4"
            fill="none"
          />
          <path d="M0 146Q200 232 550 223V300H0" fill="url(#fans)" />
          <path d="M0 251Q190 205 550 235V300H0" fill="#07332e" opacity=".78" />
        </g>
      ))}
      <ellipse
        cx="550"
        cy="324"
        rx="580"
        ry="67"
        fill="#347e59"
        stroke="#8db68a"
        strokeWidth="2"
      />
      <ellipse
        cx="550"
        cy="330"
        rx="475"
        ry="63"
        fill="#1b654c"
        stroke="#669e75"
      />
    </svg>
  );
}
export function Crest({ team }: { team: number }) {
  return (
    <svg className="crest" viewBox="0 0 72 80" aria-hidden="true">
      <path
        d="M36 3L68 14V36Q68 60 36 77Q4 60 4 36V14Z"
        fill={team ? "#ffad57" : "#8ae4f7"}
        stroke="#fff"
        strokeWidth="3"
      />
      <path
        d="M36 9L62 18V36Q62 56 36 70Q10 56 10 36V18Z"
        fill={team ? "#94392e" : "#035a85"}
      />
      {team ? (
        <path
          d="M13 30L56 17 43 58 34 39 22 52 25 37 46 25 31 39Z"
          fill="#ffdb99"
        />
      ) : (
        <>
          <circle cx="36" cy="30" r="12" fill="#ffe278" />
          <path
            d="M11 38Q21 30 32 38T61 36M15 48Q24 40 33 48T57 46"
            fill="none"
            stroke="#95eaff"
            strokeWidth="5"
          />
        </>
      )}
    </svg>
  );
}
