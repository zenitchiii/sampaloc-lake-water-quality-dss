"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { nav } from "../../lib/landing-content";
import BrandLogo from "../brand-logo";

export default function Nav() {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const root = document.querySelector<HTMLElement>(".landing-page");
    root?.classList.add("menu-open");
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const background = document.querySelectorAll<HTMLElement>(".landing-page main, .landing-page footer");
    const wasInert = Array.from(background, (element) => element.inert);
    background.forEach((element) => {
      element.inert = true;
    });
    drawer.current?.querySelector<HTMLButtonElement>("button")?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const controls = drawer.current?.querySelectorAll<HTMLElement>("button, a[href]");
      if (!controls?.length) return;
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    const media = matchMedia("(min-width: 861px)");
    const closeOnDesktop = () => {
      if (media.matches) setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    media.addEventListener("change", closeOnDesktop);
    return () => {
      root?.classList.remove("menu-open");
      document.documentElement.style.overflow = previousOverflow;
      background.forEach((element, index) => {
        element.inert = wasInert[index];
      });
      document.removeEventListener("keydown", onKey);
      media.removeEventListener("change", closeOnDesktop);
      menuButton.current?.focus({ preventScroll: true });
    };
  }, [menuOpen]);

  return (
    <>
      <div className="wrap" inert={menuOpen}>
        <header className="top">
          <Link className="logo" href="#top" aria-label={`${nav.brand}, back to top`}>
            <i aria-hidden="true"><BrandLogo /></i>
            <span className="lt">{nav.brand}</span>
          </Link>
          <nav aria-label="Sections">
            {nav.links.map(({ label, href }) => (
              <a href={href} key={href}>{label}</a>
            ))}
          </nav>
          <Link className="btn tb" href={nav.dashboardHref}>{nav.dashboard}</Link>
          <Link className="btn mdb" href={nav.dashboardHref}>{nav.dashboard}</Link>
          <button
            className="mb"
            id="mb"
            ref={menuButton}
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            aria-expanded={menuOpen}
            aria-controls="sb"
          >
            <span /><span /><span />
          </button>
        </header>
      </div>
      <div className="bd" id="bd" onClick={() => setMenuOpen(false)} aria-hidden="true" />
      <aside
        className="sb"
        id="sb"
        ref={drawer}
        role="dialog"
        aria-modal={menuOpen || undefined}
        aria-label="Site menu"
        onClick={(event) => {
          if ((event.target as HTMLElement).closest("a[href]")) setMenuOpen(false);
        }}
      >
        <div className="sh">
          <span className="logo"><i aria-hidden="true"><BrandLogo /></i><span>{nav.brand}</span></span>
          <button className="cl" id="cl" onClick={() => setMenuOpen(false)} aria-label="Close menu">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M5 5l14 14M19 5L5 19" />
            </svg>
          </button>
        </div>
        <nav aria-label="Menu">
          {nav.links.map(({ label, href }, index) => (
            <a href={href} key={href} style={{ "--i": String(index) } as CSSProperties}>{label}</a>
          ))}
        </nav>
      </aside>
    </>
  );
}
