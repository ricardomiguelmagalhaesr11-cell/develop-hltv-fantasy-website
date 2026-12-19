"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LogOut,
  Menu,
  ShieldCheck,
  SlidersHorizontal,
  Swords,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { getFlag } from "@/lib/constants";
import type { UserDTO } from "@/lib/types";

interface TopNavProps {
  user: UserDTO | null;
  onOpenAuth: (mode?: "login" | "register") => void;
  onLogout: () => void;
}

export function TopNav({ user, onOpenAuth, onLogout }: TopNavProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isAdmin = user?.role === "admin";
  const baseNavItems = [
    {
      href: "/events/9481/roman-imperium-cup-x",
      label: "Evento",
      match: (p: string) => p === "/" || p.startsWith("/events"),
      icon: Trophy,
    },
    {
      href: "/matches",
      label: "Jogos",
      match: (p: string) => p.startsWith("/matches"),
      icon: Swords,
    },
    {
      href: "/leagues",
      label: "Ligas",
      match: (p: string) => p.startsWith("/leagues"),
      icon: Users,
    },
    {
      href: "/pricing",
      label: isAdmin ? "Preços & API" : "Preços",
      match: (p: string) => p.startsWith("/pricing"),
      icon: SlidersHorizontal,
    },
  ];
  const navItems = isAdmin
    ? [
        ...baseNavItems,
        {
          href: "/admin",
          label: "Admin",
          match: (p: string) => p.startsWith("/admin"),
          icon: ShieldCheck,
        },
      ]
    : baseNavItems;

  return (
    <header className="sticky top-0 z-40 h-12 border-b border-[#161a1f] bg-[#202933]">
      <div className="mx-auto flex h-full max-w-[1180px] items-center justify-between px-3">
        <div className="flex min-w-0 items-center gap-4">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 whitespace-nowrap pr-2"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 32 32"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <rect
                x="1"
                y="1"
                width="30"
                height="30"
                rx="2"
                fill="#2d6da3"
                stroke="#4b8bc7"
                strokeWidth="1.5"
              />
              <path
                d="M9 8H23V12H18V24H14V12H9V8Z"
                fill="#f0f3f5"
                opacity="0.18"
              />
              <path
                d="M8.5 8.5L23.5 23.5M23.5 8.5L8.5 23.5"
                stroke="#f0f3f5"
                strokeWidth="3.2"
                strokeLinecap="square"
              />
              <path
                d="M16 4L18.2 7.5H13.8L16 4Z"
                fill="#e5a93c"
              />
            </svg>
            <span className="text-[14px] font-extrabold tracking-tight text-white">
              IMPERIUM<span className="text-[#4b8bc7]">TV</span>
            </span>
            <span className="hidden rounded-[2px] border border-[#3a4654] bg-[#1b1f23] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest text-[#e5a93c] sm:inline-block">
              FANTASY
            </span>
          </Link>

          <nav className="hidden h-12 items-center lg:flex">
            {navItems.map((item) => {
              const active = item.match(pathname);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex h-full shrink-0 items-center gap-1.5 whitespace-nowrap border-r border-[#161a1f]/70 px-3.5 text-[12px] font-bold transition-colors first:border-l ${
                    active
                      ? "border-b-2 border-b-[#4b8bc7] bg-[#2d3844] text-white"
                      : "text-[#d5d9dc] hover:bg-[#2a3542] hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 text-[#4b8bc7]" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {user ? (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-[2px] border border-[#3a4654] bg-[#1a222b] px-2.5 py-1 text-xs">
                <span>{getFlag(user.country)}</span>
                <span className="max-w-[110px] truncate font-bold text-white">
                  {user.username}
                </span>
                {user.role === "admin" && (
                  <span className="rounded-[2px] bg-[#e5a93c]/20 px-1 py-0.2 text-[9px] font-extrabold uppercase text-[#e5a93c]">
                    ADM
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onLogout}
                title="Terminar sessão"
                className="hltv-btn-secondary flex items-center gap-1 whitespace-nowrap px-2 py-1.5 text-[11px]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sair</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenAuth("login")}
                className="hltv-btn-secondary whitespace-nowrap px-3 py-1.5 text-[11px]"
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth("register")}
                className="hltv-btn-primary whitespace-nowrap px-3 py-1.5 text-[11px]"
              >
                Registar
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="hltv-btn-secondary p-1.5 lg:hidden"
            aria-label="Menu"
          >
            {mobileOpen ? (
              <X className="h-4 w-4" />
            ) : (
              <Menu className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-b border-[#161a1f] bg-[#202933] px-3 py-2 lg:hidden">
          <div className="flex flex-col gap-1">
            {navItems.map((item) => {
              const active = item.match(pathname);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2 rounded-[2px] px-3 py-2 text-xs font-bold ${
                    active
                      ? "bg-[#2d6da3] text-white"
                      : "text-[#d5d9dc] hover:bg-[#2d3844]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
}
