import type { CSSProperties } from "react";
import type { Ball } from "./cricket";
import "./broadcast.css";

export function headline(ball: Ball) {
  return ball.wicket ? "Wicket" : ball.runs === 6 ? "Six" : "Four";
}

function Stumps() {
  return (
    <span className="timber">
      <i />
      <i />
      <i />
      <b />
      <b />
    </span>
  );
}

export function Broadcast({ ball, score }: { ball: Ball; score: string }) {
  const title = headline(ball);
  const label = ball.wicket || (ball.runs === 6 ? "Maximum" : "Boundary");
  return (
    <div className={"broadcast call-" + title.toLowerCase()} aria-hidden="true">
      <div className="burst">
        {Array.from({ length: 28 }, (_, i) => (
          <i
            key={i}
            style={
              {
                "--angle": (i * 360) / 28 + "deg",
                "--lag": (i % 5) * 35 + "ms",
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div className="call-plate">
        <div className="call-title">
          {ball.wicket ? (
            <Stumps />
          ) : (
            <span className="call-digit">{ball.runs}</span>
          )}
          {title}!
        </div>
        <div className="call-caption">
          {ball.striker} · {label}
          {ball.extra ? " · " + ball.extra : ""}
        </div>
      </div>
      <div className="call-score">{score}</div>
      <div className="tracer">
        <i />
      </div>
    </div>
  );
}
