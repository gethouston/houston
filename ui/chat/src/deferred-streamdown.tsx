"use client";

import { lazy, Suspense } from "react";
import { Streamdown, type StreamdownProps } from "streamdown";

const RichStreamdown = lazy(() => import("./rich-streamdown"));

export function DeferredStreamdown(props: StreamdownProps) {
  return (
    <Suspense fallback={<Streamdown {...props} />}>
      <RichStreamdown {...props} />
    </Suspense>
  );
}
