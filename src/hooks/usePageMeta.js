import { useEffect } from "react";

const setMetaContent = (selector, value) => {
  const el = document.querySelector(selector);
  if (el) el.setAttribute("content", value);
};

/**
 * Atualiza title e meta tags de SEO (description, Open Graph e Twitter)
 * conforme a página pública exibida — melhora o ranqueamento por página.
 */
export default function usePageMeta({ title, description }) {
  useEffect(() => {
    if (title) {
      document.title = title;
      setMetaContent('meta[name="title"]', title);
      setMetaContent('meta[property="og:title"]', title);
      setMetaContent('meta[name="twitter:title"]', title);
    }
    if (description) {
      setMetaContent('meta[name="description"]', description);
      setMetaContent('meta[property="og:description"]', description);
      setMetaContent('meta[name="twitter:description"]', description);
    }
  }, [title, description]);
}