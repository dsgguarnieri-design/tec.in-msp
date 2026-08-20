export default function SkipLink() {
  return (
    <a
      href="#main-content"
      className="fixed left-3 top-3 z-[10001] -translate-y-24 rounded-md bg-foreground px-4 py-2 font-semibold text-background shadow-lg transition-transform focus:translate-y-0 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
    >
      Pular para o conteúdo principal
    </a>
  );
}
