import React from "react";
import { Link } from "react-router-dom";
import PoweredByBadge from "@/components/tecin/PoweredByBadge";

const LOGO_URL = "https://media.base44.com/images/public/6a4bce411a4d574894ff6f46/a8a429621_generated_image.png";

export default function AuthLayout({ icon: Icon, title, subtitle, footer, children }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-10">
          <Link to="/">
            <img
              src={LOGO_URL}
              alt="Sentix AI"
              className="h-44 w-auto"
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