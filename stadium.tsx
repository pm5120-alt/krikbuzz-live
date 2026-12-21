import React from "react";

// Mirror the stands and floodlights. Keep the middle dark behind the score.
export const Stadium = React.memo(function Stadium() {
  return (
    <svg
      aria-hidden="true"
      className="art"
      viewBox="0 0 1120 260"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#0a1436" />
          <stop offset=".6" stopColor="#294683" />
          <stop offset="1" stopColor="#9674cf" />
        </linearGradient>
        <linearGradient id="shade">
          <stop stopColor="#080f29" stopOpacity="0" />
          <stop offset=".33" stopColor="#080f29" stopOpacity=".65" />
          <stop offset=".5" stopColor="#091332" stopOpacity=".91" />
          <stop offset=".67" stopColor="#080f29" stopOpacity=".65" />
          <stop offset="1" stopColor="#080f29" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="flood">
          <stop stopColor="#fff" />
          <stop offset=".17" stopColor="#c2ebff" stopOpacity=".88" />
          <stop offset=".43" stopColor="#70afff" stopOpacity=".4" />
          <stop offset="1" stopColor="#6490ff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="beam" x2="0.75" y2="1">
          <stop stopColor="#dbfaff" stopOpacity=".4" />
          <stop offset="1" stopColor="#6897f5" stopOpacity="0" />
        </linearGradient>
        <pattern
          id="crowd"
          width="51"
          height="18"
          patternUnits="userSpaceOnUse"
        >
          <rect width="51" height="18" fill="#101f48" />
          {Array.from({ length: 44 }, (_, i) => (
            <circle
              key={i}
              cx={(i * 31) % 51}
              cy={(i * i * 7 + i * 3) % 17}
              r={i % 3 === 0 ? 1.1 : 0.72}
              fill={
                ["#ffd795", "#91a5ff", "#e5faff", "#708bea", "#6ac1ff"][i % 5]
              }
              opacity={i % 6 === 0 ? 1 : 0.5}
            />
          ))}
        </pattern>
      </defs>
      <rect width="1120" height="260" fill="url(#sky)" />
      {Array.from({ length: 90 }, (_, i) => (
        <circle
          key={i}
          cx={(i * 137) % 1120}
          cy={(i * i * 29) % 140}
          r={i % 6 === 0 ? 1 : 0.55}
          fill="white"
          opacity=".44"
        />
      ))}
      {[0, 1].map((side) => (
        <g
          key={side}
          transform={side ? "translate(1120) scale(-1 1)" : undefined}
        >
          <path
            d="M0 91L100 116 362 146 31 130ZM505 72L185 95 321 91Z"
            fill="#b1c1ff"
            opacity=".12"
          />
          <path
            d="M0 130 H35 V113 H47 V132 H61 V107 H83 V134 H110 V121 H122 V152 H157 V131 H178 V149 H189 V116 H212 V169 H560 V260 H0Z"
            fill="#192958"
          />
          <g transform="translate(82 58) rotate(-19)">
            <path
              d="M-6 12V145H6V12M-6 18L6 36 -6 54 6 72 -6 90 6 108"
              fill="none"
              stroke="#7a91c0"
              strokeWidth="3"
            />
            <path d="M-36 9L35 -10 229 242 83 227Z" fill="url(#beam)" />
            <ellipse rx="136" ry="105" fill="url(#flood)" />
            <rect
              x="-38"
              y="-17"
              width="76"
              height="34"
              rx="3"
              fill="#425f92"
              opacity=".6"
            />
            {Array.from({ length: 36 }, (_, i) => (
              <rect
                key={i}
                x={(i % 9) * 8 - 35}
                y={Math.floor(i / 9) * 8 - 15}
                rx="2"
                width="6"
                height="6"
                fill="#fff"
              />
            ))}
          </g>
          <path d="M0 124 Q210 211 560 198V260H0Z" fill="url(#crowd)" />
          <path
            d="M0 124 Q210 211 560 198M0 167 Q210 227 560 218M0 210 Q210 244 560 239"
            stroke="#080f2a"
            strokeWidth="10"
            fill="none"
          />
          <path
            d="M0 120 Q210 207 560 194M0 164 Q210 224 560 215"
            stroke="#739aff"
            strokeWidth="2"
            fill="none"
          />
          <path
            d="M0 125 Q210 212 560 199"
            stroke="#c4eaff"
            strokeDasharray="3 5"
            strokeWidth="2"
            fill="none"
          />
          <path
            d="M0 207 Q210 241 560 236"
            stroke="#65a9ff"
            strokeWidth="3"
            fill="none"
          />
        </g>
      ))}
      <ellipse
        cx="560"
        cy="302"
        rx="650"
        ry="65"
        fill="#223b61"
        stroke="#67bcb5"
        strokeWidth="2"
      />
      <rect width="1120" height="260" fill="url(#shade)" />
    </svg>
  );
});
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
