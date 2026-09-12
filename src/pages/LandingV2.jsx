import React from "react";
import Navbar from "@/components/tecin/Navbar";
import SentixIntro from "@/components/tecin/SentixIntro";
import HeroClean from "@/components/tecin/HeroClean";
import TrustBand from "@/components/tecin/TrustBand";
import PillarsSection from "@/components/tecin/PillarsSection";
import FeatureMatrix from "@/components/tecin/FeatureMatrix";
import RecoverySimulator from "@/components/tecin/RecoverySimulator";
import HowItWorks from "@/components/tecin/HowItWorks";
import FAQ from "@/components/tecin/FAQ";
import ComplianceFooter from "@/components/tecin/ComplianceFooter";
import FloatingWhatsApp from "@/components/tecin/FloatingWhatsApp";
import CookieConsent from "@/components/tecin/CookieConsent";

export default function LandingV2() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Na página inicial o cabeçalho ocupa espaço próprio: não cobre a prévia do SENTIX. */}
      <Navbar overlay={false} />
      <main id="main-content" tabIndex={-1}>
        <SentixIntro />
        <HeroClean />
        <TrustBand />
        <PillarsSection />
        <FeatureMatrix />
        <RecoverySimulator />
        <HowItWorks />
        <FAQ />
        <ComplianceFooter />
      </main>
      <FloatingWhatsApp />
      <CookieConsent />
    </div>
  );
}