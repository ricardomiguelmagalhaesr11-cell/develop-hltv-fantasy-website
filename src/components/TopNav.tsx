"use client";
import { usePathname } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import {
  ChartNoAxesColumn,
  Trophy,
  Swords,
  Users,
  Tags,
  Menu,
  X,
  LogOut,
  UserRound,
  ShieldCheck,
} from "lucide-react";
import type { UserDTO } from "@/lib/types";

export function TopNav({
  user,
  onOpenAuth,
  onLogout,
}: {
  user: UserDTO | null;
  onOpenAuth: (mode?: "login" | "register") => void;
  onLogout: () => void;
}) {
  const path = usePathname();
  const [open, set] = useState(false);
  const links = [
    ["/events/9481/roman-imperium-cup-x", "Fantasy", Trophy],
    ["/matches", "Jogos", Swords],
    ["/leagues", "Ligas", Users],
    ["/", "Power View", ChartNoAxesColumn],
    ["/pricing", "Preços", Tags],
    ...(user?.role === "admin"
      ? [["/admin", "Admin", ShieldCheck] as const]
      : []),
  ] as const;
  return (
    <header className="imperium">
      <div className="pv-wrap">
        <Link className="pv-brand" href="/">
          <svg
            width="36"
            height="40"
            viewBox="0 0 40 44"
            fill="currentColor"
            aria-hidden
          >
            <path d="M1 16Q3 3 20 0Q37 3 39 16L34 18Q31 8 20 7Q9 8 6 18Z" />
            <path d="M8 19Q10 10 20 9Q30 10 32 19L23 23L20 34L17 23Z M8 21L14 25L16 43L6 35L9 30Z M32 21L26 25L24 43L34 35L31 30Z" />
          </svg>
          <span>
            Imperium<b>TV</b>
          </span>
        </Link>
        <nav className={open ? "open" : ""}>
          {links.map(([url, label, Icon]) => (
            <Link
              key={url}
              href={url}
              className={path === url ? "selected" : ""}
              onClick={() => set(false)}
            >
              <Icon size={18} />
              {label}
            </Link>
          ))}
        </nav>
        {user ? (
          <button
            className="pv-button"
            onClick={onLogout}
            title="Terminar sessão"
          >
            {user.username}
            <LogOut size={16} />
          </button>
        ) : (
          <button
            className="pv-button primary"
            onClick={() => onOpenAuth("login")}
          >
            <UserRound size={16} /> Entrar
          </button>
        )}
        <button
          className="pv-menu"
          aria-label="Menu"
          onClick={() => set(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}
