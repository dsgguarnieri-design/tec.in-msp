import React from "react";
import { Link } from "react-router-dom";
import PoweredByBadge from "@/components/tecin/PoweredByBadge";
import sentixLogo from "@/assets/sentixLogo";
import sentixLogoDark from "@/assets/sentixLogoDark";
import { useSiteTheme } from "@/hooks/useSiteTheme";

const LOGO_URL = sentixLogo;

export default function AuthLayout({ icon: Icon, title, subtitle, footer, children }) {
  const { theme } = useSiteTheme();

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-10">
          <Link to="/">
            <img
              src={theme === "dark" ? sentixLogoDark : LOGO_URL}
              alt="Sentix AI"
              className="h-24 sm:h-28 w-auto object-contain"
            />
          </Link>
          <PoweredByBadge className="mt-1" />
          <h1 className="text-3xl font-bold tracking-tight text-foreground mt-6 text-center">{title}</h1>
          {subtitle && <p className="text-muted-foreground mt-2 text-center">{subtitle}</p>}
        </div>
        <div className="bg-card rounded-2xl shadow-sm border border-border p-8">
          {children}
        </div>
        {footer && (
          <p className="text-center text-sm text-muted-foreground mt-6">{footer}</p>
        )}
      </div>
    </div>
  );
}