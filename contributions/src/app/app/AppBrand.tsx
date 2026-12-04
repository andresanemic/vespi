export default function AppBrand() {
  // A full navigation lets the app initialize its shadow stylesheet before revealing its controls.
  return <a href="/app" className="mobile-brand" aria-label="Vespi Contributions">
    <span className="contributions-wordmark" aria-hidden="true"></span>
  </a>;
}
