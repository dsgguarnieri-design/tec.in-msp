import React from "react";
import Navbar from "@/components/tecin/Navbar";
import HeroClean from "@/components/tecin/HeroClean";
import PillarsSection from "@/components/tecin/PillarsSection";
import ConsultantProfile from "@/components/tecin/ConsultantProfile";
import ComplianceFooter from "@/components/tecin/ComplianceFooter";
import FloatingWhatsApp from "@/components/tecin/FloatingWhatsApp";
import CookieConsent from "@/components/tecin/CookieConsent";

export default function LandingV2() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Na página inicial o cabeçalho ocupa espaço próprio: não cobre a prévia dos pilares. */}
      <Navbar overlay={false} />
      <main id="main-content" tabIndex={-1}>
        <HeroClean />
        <PillarsSection />
        <ConsultantProfile />
        <ComplianceFooter />
      </main>
      <FloatingWhatsApp />
      <CookieConsent />
    </div>
  );
}