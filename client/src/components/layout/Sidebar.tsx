import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";

export default function Sidebar() {
  const [location] = useLocation();

  const navigationItems = [
    { href: "/co-owners", icon: "fas fa-users", label: "Delägare" },
    { href: "/sie-import", icon: "fas fa-file-upload", label: "Import SIE-fil" },
    { href: "/adjustments", icon: "fas fa-edit", label: "Bokslutsverifikat" },
    { href: "/processing", icon: "fas fa-calculator", label: "Bearbetning" },
    { href: "/review", icon: "fas fa-chart-line", label: "Granskning" },
    { href: "/sru-export", icon: "fas fa-download", label: "SRU Export" },
  ];

  const settingsItems = [
    { href: "/sru-mapping", icon: "fas fa-sitemap", label: "SRU-mappning" },
    { href: "/tax-rates", icon: "fas fa-percentage", label: "Skattesatser" },
  ];

  return (
    <aside className="w-64 bg-card border-r border-border">
      <div className="p-4 border-b border-border">
        <h1 className="text-lg font-bold text-foreground">IbE Deklaration</h1>
        <p className="text-xs text-muted-foreground">Enskild Näringsidkare</p>
      </div>
      <nav className="p-4 space-y-2">
        <div className="mb-6">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">
            Moduler
          </h2>
        </div>
        
        {navigationItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            data-testid={`link-${item.label.toLowerCase().replace(/\s+/g, '-')}`}
            className={cn(
              "flex items-center space-x-3 px-3 py-2 rounded-md text-sm font-medium transition-colors",
              location === item.href || (location === "/" && item.href === "/co-owners")
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <i className={`${item.icon} w-4`}></i>
            <span>{item.label}</span>
          </Link>
        ))}
        
        <div className="pt-4 mt-4 border-t border-border">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
            Inställningar
          </h3>
          
          {settingsItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              data-testid={`link-${item.label.toLowerCase().replace(/\s+/g, '-')}`}
              className={cn(
                "flex items-center space-x-3 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                location === item.href
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <i className={`${item.icon} w-4`}></i>
              <span>{item.label}</span>
            </Link>
          ))}
        </div>
      </nav>
    </aside>
  );
}
