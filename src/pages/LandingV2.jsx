import React from "react";
import Navbar from "@/components/tecin/Navbar";
import HeroClean from "@/components/tecin/HeroClean";
import PillarsSection from "@/components/tecin/PillarsSection";
import ComplianceFooter from "@/components/tecin/ComplianceFooter";
import FloatingWhatsApp from "@/components/tecin/FloatingWhatsApp";
import CookieConsent from "@/components/tecin/CookieConsent";

export default function LandingV2() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Cabeçalho fixo (overlay) como nas demais páginas; o hero compensa a altura dele com padding-top. */}
      <Navbar />
      <main id="main-content" tabIndex={-1}>
        <HeroClean />
        <PillarsSection />
        <ComplianceFooter />
      </main>
      <FloatingWhatsApp />
      <CookieConsent />
    </div>
  );
}