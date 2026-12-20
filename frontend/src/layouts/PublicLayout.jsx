// src/layouts/PublicLayout.jsx
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Button } from '../components/ui';
import { Logo } from '../components/Logo';
import { useAuth } from '../contexts/AuthContext';

export function PublicLayout() {
  const [open, setOpen] = useState(false);
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const hideFooter = location.pathname === '/signin' || location.pathname === '/signup';

  const links = [
    { label: 'Product', href: '/#product', hash: 'product' },
    { label: 'How it works', href: '/#how', hash: 'how' },
    { label: 'FAQ', href: '/#faq', hash: 'faq' },
  ];

  // Scroll to the hash section after navigation, if present
  useEffect(() => {
    if (!location.hash) return;
    const id = location.hash.replace('#', '');
    // Give the landing page a tick to mount before looking for the element
    const t = setTimeout(() => {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 80);
    return () => clearTimeout(t);
  }, [location.hash, location.pathname]);

  // Close the mobile menu on route change
  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  const handleNavClick = () => setOpen(false);

  return (
    <div className="min-h-screen flex flex-col bg-paper">
      <header className="sticky top-0 z-40 bg-paper/90 backdrop-blur border-b border-line">
        <div className="mx-auto max-w-page px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center" aria-label="LManage home">
            <Logo variant="full" className="h-7 w-auto" />
          </Link>

          <nav className="hidden md:flex items-center gap-8" aria-label="Primary">
            {links.map((l) => (
              <Link
                key={l.href}
                to={l.href}
                className="text-sm text-muted hover:text-ink transition-colors"
              >
                {l.label}
              </Link>
            ))}
          </nav>

          <div className="hidden md:flex items-center gap-2">
            {isAuthenticated ? (
              <Link to="/app">
                <Button size="sm">Open dashboard</Button>
              </Link>
            ) : (
              <>
                <Link to="/signin">
                  <Button variant="ghost" size="sm">Sign in</Button>
                </Link>
                <Link to="/signup">
                  <Button size="sm">Get started</Button>
                </Link>
              </>
            )}
          </div>

          <button
            className="md:hidden p-2 -mr-2 text-ink"
            onClick={() => setOpen(!open)}
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        {open && (
          <div className="md:hidden border-t border-line px-4 py-4 space-y-2">
            {links.map((l) => (
              <Link
                key={l.href}
                to={l.href}
                onClick={handleNavClick}
                className="block py-2 text-ink"
              >
                {l.label}
              </Link>
            ))}
            <div className="pt-2 flex gap-2">
              {isAuthenticated ? (
                <Link to="/app" className="flex-1" onClick={handleNavClick}>
                  <Button className="w-full">Open dashboard</Button>
                </Link>
              ) : (
                <>
                  <Link to="/signin" className="flex-1" onClick={handleNavClick}>
                    <Button variant="outline" className="w-full">Sign in</Button>
                  </Link>
                  <Link to="/signup" className="flex-1" onClick={handleNavClick}>
                    <Button className="w-full">Get started</Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      {!hideFooter && <Footer />}
    </div>
  );
}

function Footer() {
  const links = [
    { label: 'Features', href: '/#product' },
    { label: 'How it works', href: '/#how' },
    { label: 'FAQ', href: '/#faq' },
  ];

  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto max-w-page px-4 sm:px-6 py-12 grid gap-8 md:grid-cols-4">
        <div className="md:col-span-2">
          <Logo variant="full" className="h-7 w-auto" />
          <p className="mt-3 text-sm text-muted max-w-xs">
            A simple record-keeping tool for traders who sell on credit and
            buy on credit.
          </p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted">Product</p>
          <ul className="mt-3 space-y-2 text-sm">
            {links.map((l) => (
              <li key={l.href}>
                <Link to={l.href} className="text-ink hover:text-accent">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted">Legal</p>
          <ul className="mt-3 space-y-2 text-sm">
            <li><span className="text-muted">Privacy policy (placeholder)</span></li>
            <li><span className="text-muted">Terms of service (placeholder)</span></li>
            <li><span className="text-muted">Contact (placeholder)</span></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="mx-auto max-w-page px-4 sm:px-6 py-4 text-xs text-muted flex justify-between">
          <span>© {new Date().getFullYear()} LManage</span>
          <span>Made for traders.</span>
        </div>
      </div>
    </footer>
  );
}