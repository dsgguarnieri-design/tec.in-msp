import React from "react";
import { Sparkles } from "lucide-react";

export default function PoweredByBadge({ className = "" }) {
  return (
    <div
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FDF1F0] ${className}`}
    >
      <Sparkles className="w-3 h-3 text-[#E05A4D]" />
      <span className="text-[10px] font-bold uppercase tracking-wider text-[#E05A4D] font-mono">
        Powered by TEC.IN MSP
      </span>
    </div>
  );
}