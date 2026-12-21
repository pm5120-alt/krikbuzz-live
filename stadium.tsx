import React from "react";

export function Stadium({ innings }: { innings: number }) {
  return (
    <img
      className="art"
      src={innings === 1 ? "/rivalry.webp" : "/chase.webp"}
      fetchPriority="high"
      alt=""
    />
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
