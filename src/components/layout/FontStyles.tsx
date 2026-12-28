"use client";

import { useEffect, useState } from "react";

const stylesheets = [
  "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css",
  "https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@500;600;700&family=JetBrains+Mono:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap",
];

export function FontStyles() {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  // Start fetching both stylesheets immediately without blocking the first paint.
  return (
    <>
      {stylesheets.map((href) => (
        <link key={href} rel="stylesheet" href={href} media={ready ? "all" : "print"} />
      ))}
      <noscript>
        {stylesheets.map((href) => <link key={href} rel="stylesheet" href={href} />)}
      </noscript>
    </>
  );
}
