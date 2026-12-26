"use client";

import { cjk } from "@streamdown/cjk";
import { code } from "@streamdown/code";
import { math } from "@streamdown/math";
import { mermaid } from "@streamdown/mermaid";
import { Streamdown, type StreamdownProps } from "streamdown";

const plugins = { cjk, code, math, mermaid };

export default function RichStreamdown(props: StreamdownProps) {
  return <Streamdown plugins={plugins} {...props} />;
}
